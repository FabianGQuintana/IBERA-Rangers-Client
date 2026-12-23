import { taskAlertsStore } from "@/lib/storage/tasks-store";
import { fetchMyTasks } from "@/services/tasks";
import type { RangerTask } from "@/types/task";

// There is no push server yet: while the app is open (or in the background on Android), it asks the API
// for new tasks every few minutes and when the ranger comes back to it, and alerts once per new task.

const pendingIds = (tasks: RangerTask[]) => tasks.filter((t) => t.status === "Pending").map((t) => t.id);

/** Pending tasks the ranger has not seen yet. Empty the first time (we do not announce what already existed). */
export function unseenTaskIds(userId: string, tasks: RangerTask[] | null): string[] {
  const state = taskAlertsStore.read();
  if (!tasks || state?.userId !== userId) return [];
  const seen = new Set(state.seen);
  return pendingIds(tasks).filter((id) => !seen.has(id));
}

/** Called when "Mis tareas" opens: everything on the list counts as seen. */
export function markTasksSeen(userId: string, tasks: RangerTask[]) {
  const ids = tasks.map((t) => t.id);
  const state = taskAlertsStore.read();
  const notified = state?.userId === userId ? state.notified.filter((id) => ids.includes(id)) : ids;
  taskAlertsStore.write({ userId, seen: ids, notified: [...new Set([...notified, ...ids])] });
}

/** Downloads the tasks and alerts about the new ones. Errors (no signal, etc.) are silent: we try again later. */
export async function checkForNewTasks(userId: string) {
  let tasks: RangerTask[];
  try {
    tasks = await fetchMyTasks(userId);
  } catch {
    return;
  }

  const state = taskAlertsStore.read();
  if (state?.userId !== userId) {
    // First run for this user: what is already assigned is not "new"
    const ids = tasks.map((t) => t.id);
    taskAlertsStore.write({ userId, seen: ids, notified: ids });
    return;
  }

  const notified = new Set(state.notified);
  const fresh = tasks.filter((t) => t.status === "Pending" && !notified.has(t.id) && !state.seen.includes(t.id));
  if (fresh.length === 0) return;

  taskAlertsStore.write({ ...state, notified: [...notified, ...fresh.map((t) => t.id)] });
  await alertNewTasks(fresh);
}

async function alertNewTasks(tasks: RangerTask[]) {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {}

  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const title = tasks.length === 1 ? "Tenés una tarea nueva" : `Tenés ${tasks.length} tareas nuevas`;
  const body = tasks.map((t) => `• ${t.name}`).join("\n");
  const options: NotificationOptions = { body, icon: "/icon.svg", badge: "/icon.svg", tag: "new-tasks" };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch {}
}

/** "default" means we can still ask. Android Chrome only allows asking after a tap. */
export function notificationPermission(): NotificationPermission | "unsupported" {
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";
}

export async function askNotificationPermission() {
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied" as const;
  }
}

import { ApiError, apiFetch, OfflineError } from "@/lib/api/client";
import { pendingTaskChangesStore, tasksCacheStore } from "@/lib/storage/tasks-store";
import type { PendingTaskChange, RangerTask, TaskStatus } from "@/types/task";

/** Downloads the tasks assigned to the logged-in user (GET /api/tasks/mine) and keeps them on the phone. */
export async function fetchMyTasks(userId: string): Promise<RangerTask[]> {
  const items = await apiFetch<RangerTask[]>("/api/tasks/mine");
  tasksCacheStore.write({ userId, items, fetchedAt: new Date().toISOString() });
  return items;
}

/**
 * Changes the status of a task. The change is applied on the phone right away and queued,
 * so it works the same with or without signal; then we try to send it.
 * Returns true when the server already has it, false when it stays waiting for signal.
 */
export async function changeTaskStatus(userId: string, taskId: string, status: TaskStatus): Promise<boolean> {
  const queue = { ...pendingTaskChangesStore.read() };
  queue[taskId] = { taskId, userId, status, changedAt: new Date().toISOString() };
  pendingTaskChangesStore.write(queue);
  patchCachedTask(taskId, { status });

  const { failed } = await sendPendingTaskChanges(userId);
  return !failed.includes(taskId) && !(taskId in pendingTaskChangesStore.read());
}

let sending: Promise<{ sent: number; failed: string[] }> | null = null;

/**
 * Sends every queued status change of this user (PATCH /api/tasks/{id}/status), one by one.
 * - No signal or session expired: stops and keeps the rest for later.
 * - The task no longer exists or was reassigned (403/404): the change is dropped, the next download fixes the list.
 * Only one run at a time: a second call waits for the first one.
 */
export function sendPendingTaskChanges(userId: string) {
  sending ??= run(userId).finally(() => (sending = null));
  return sending;
}

async function run(userId: string) {
  let sent = 0;
  const failed: string[] = [];
  const changes = Object.values(pendingTaskChangesStore.read()).filter((c) => c.userId === userId);

  for (const change of changes) {
    try {
      const updated = await apiFetch<RangerTask>(`/api/tasks/${change.taskId}/status`, {
        method: "PATCH",
        json: { status: change.status },
      });
      removeChange(change);
      // Keep what the ranger chose if they changed it again while this request was travelling
      if (!(change.taskId in pendingTaskChangesStore.read())) patchCachedTask(change.taskId, updated);
      sent++;
    } catch (err) {
      if (err instanceof OfflineError) break;
      if (err instanceof ApiError && (err.status === 401 || err.status === 429 || err.status >= 500)) break;
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        removeChange(change);
        continue;
      }
      failed.push(change.taskId); // e.g. 400: keep it, the ranger sees it as "sin enviar"
    }
  }

  return { sent, failed };
}

/** Removes a change from the queue only if it was not replaced by a newer one meanwhile. */
function removeChange(change: PendingTaskChange) {
  const queue = { ...pendingTaskChangesStore.read() };
  if (queue[change.taskId]?.changedAt !== change.changedAt) return;
  delete queue[change.taskId];
  pendingTaskChangesStore.write(queue);
}

function patchCachedTask(taskId: string, patch: Partial<RangerTask>) {
  const cache = tasksCacheStore.read();
  if (!cache) return;
  tasksCacheStore.write({ ...cache, items: cache.items.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) });
}

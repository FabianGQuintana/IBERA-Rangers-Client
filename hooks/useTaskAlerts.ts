"use client";

import { useEffect, useSyncExternalStore } from "react";
import { taskAlertsStore } from "@/lib/storage/tasks-store";
import { checkForNewTasks, unseenTaskIds } from "@/services/task-alerts";
import type { RangerTask } from "@/types/task";

/** How often the app asks for new tasks while it is open. */
const POLL_MS = 5 * 60_000;

/** Looks for new tasks every few minutes and each time the ranger comes back to the app (with signal). */
export function useNewTaskPolling(userId: string | undefined, enabled: boolean) {
  useEffect(() => {
    if (!userId || !enabled) return;
    const check = () => checkForNewTasks(userId);
    check();
    const timer = window.setInterval(check, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && checkForNewTasks(userId);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, enabled]);
}

/** Ids of the pending tasks the ranger has not opened yet (re-renders when that changes). */
export function useUnseenTasks(userId: string, tasks: RangerTask[] | null) {
  useSyncExternalStore(taskAlertsStore.subscribe, taskAlertsStore.read, taskAlertsStore.serverSnapshot);
  return unseenTaskIds(userId, tasks);
}

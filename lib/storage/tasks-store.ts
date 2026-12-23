import { createLocalStore } from "@/lib/storage/local-store";
import type { ServerReport } from "@/types/report";
import type { PendingTaskChange, TasksCache } from "@/types/task";

// Tasks are small text records, so localStorage is enough (photos are the reason reports use IndexedDB).

/** Last list of assigned tasks downloaded from the server. */
export const tasksCacheStore = createLocalStore<TasksCache | null>("ranger:tasks", null);

/** Status changes made on the phone that the server does not have yet, keyed by task id. */
export const pendingTaskChangesStore = createLocalStore<Record<string, PendingTaskChange>>("ranger:task-changes", {});

/** Reports that originated an assigned task, downloaded with the tasks so they can be read in the field. */
export const taskReportsStore = createLocalStore<Record<string, ServerReport>>("ranger:task-reports", {});

/**
 * Which tasks the ranger already saw (opened "Mis tareas") and which ones we already alerted about,
 * so a new task is announced once and marked "Nueva" until the list is opened.
 */
export const taskAlertsStore = createLocalStore<{ userId: string; seen: string[]; notified: string[] } | null>(
  "ranger:task-alerts",
  null,
);

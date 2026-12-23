import { createLocalStore } from "@/lib/storage/local-store";
import type { PendingTaskChange, TasksCache } from "@/types/task";

// Tasks are small text records, so localStorage is enough (photos are the reason reports use IndexedDB).

/** Last list of assigned tasks downloaded from the server. */
export const tasksCacheStore = createLocalStore<TasksCache | null>("ranger:tasks", null);

/** Status changes made on the phone that the server does not have yet, keyed by task id. */
export const pendingTaskChangesStore = createLocalStore<Record<string, PendingTaskChange>>("ranger:task-changes", {});

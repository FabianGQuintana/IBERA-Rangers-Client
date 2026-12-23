"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { ApiError, OfflineError } from "@/lib/api/client";
import { pendingTaskChangesStore, tasksCacheStore } from "@/lib/storage/tasks-store";
import { changeTaskStatus, fetchMyTasks, sendPendingTaskChanges } from "@/services/tasks";
import type { RangerTask, TaskStatus } from "@/types/task";

/**
 * Tasks assigned to the user, read from the phone (works without signal) and refreshed from the server on demand.
 * The local queue of status changes is applied on top, so what the ranger sees is always what they last chose.
 */
export function useTasks(userId: string) {
  const cache = useSyncExternalStore(tasksCacheStore.subscribe, tasksCacheStore.read, tasksCacheStore.serverSnapshot);
  const queue = useSyncExternalStore(
    pendingTaskChangesStore.subscribe,
    pendingTaskChangesStore.read,
    pendingTaskChangesStore.serverSnapshot,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ownCache = cache?.userId === userId ? cache : null;

  const tasks = useMemo<RangerTask[] | null>(() => {
    if (!ownCache) return null;
    return ownCache.items.map((t) => {
      const change = queue[t.id];
      return change && change.userId === userId ? { ...t, status: change.status } : t;
    });
  }, [ownCache, queue, userId]);

  const unsent = useMemo(
    () => new Set(Object.values(queue).filter((c) => c.userId === userId).map((c) => c.taskId)),
    [queue, userId],
  );

  /** Sends what is queued and downloads the list again. */
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await sendPendingTaskChanges(userId);
      await fetchMyTasks(userId);
    } catch (err) {
      setError(describe(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const setStatus = useCallback(
    async (taskId: string, status: TaskStatus) => {
      setError(null);
      try {
        await changeTaskStatus(userId, taskId, status);
      } catch (err) {
        setError(describe(err));
      }
    },
    [userId],
  );

  return { tasks, fetchedAt: ownCache?.fetchedAt ?? null, unsent, loading, error, refresh, setStatus };
}

function describe(err: unknown) {
  if (err instanceof OfflineError) return "No hay señal. Te mostramos las tareas que bajaste la última vez.";
  if (err instanceof ApiError && err.status === 401) return "Tu sesión venció. Volvé a entrar para actualizar las tareas.";
  if (err instanceof ApiError) return err.message;
  return "No pudimos actualizar las tareas. Probá de nuevo en un rato.";
}

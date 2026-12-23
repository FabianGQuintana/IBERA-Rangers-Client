"use client";

import { useCallback, useEffect, useState } from "react";
import { BigButton } from "@/components/ui/BigButton";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Screen } from "@/components/ui/Screen";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, OfflineError } from "@/lib/api/client";
import { fetchAllTasks, setAnyTaskStatus } from "@/services/admin-tasks";
import type { RangerTask } from "@/types/task";

type Props = { onAssign: () => void; onDone: () => void };

type Filter = "Pending" | "Done" | "Canceled";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "Pending", label: "Pendientes" },
  { id: "Done", label: "Hechas" },
  { id: "Canceled", label: "Canceladas" },
];

/** Vista Admin — Tareas del equipo: qué tiene cada ranger, qué está vencido y la opción de cancelar. */
export function TeamTasksView({ onAssign, onDone }: Props) {
  const [tasks, setTasks] = useState<RangerTask[] | null>(null);
  const [filter, setFilter] = useState<Filter>("Pending");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setTasks(await fetchAllTasks());
    } catch (err) {
      setError(describe(err));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial download when the screen opens
    load();
  }, [load]);

  const update = async (task: RangerTask, status: Filter) => {
    setError(null);
    try {
      const updated = await setAnyTaskStatus(task.id, status);
      setTasks((list) => list?.map((t) => (t.id === updated.id ? updated : t)) ?? null);
    } catch (err) {
      setError(describe(err));
    }
  };

  const visible = (tasks ?? [])
    .filter((t) => t.status === filter)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || b.createAt.localeCompare(a.createAt));
  const count = (s: Filter) => tasks?.filter((t) => t.status === s).length ?? 0;

  return (
    <Screen
      title="Tareas del equipo"
      onBack={onDone}
      footer={
        <BigButton icon="➕" variant="task" onClick={onAssign}>
          Asignar tarea
        </BigButton>
      }
    >
      <div role="tablist" className="grid grid-cols-3 gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-16 rounded-2xl border-[3px] px-2 text-lg font-bold ${
              filter === f.id ? "border-task bg-task text-white" : "border-line bg-surface active:bg-page"
            }`}
          >
            {f.label} ({count(f.id)})
          </button>
        ))}
      </div>

      <ErrorBox message={error} />

      {tasks === null ? (
        error ? (
          <BigButton variant="neutral" icon="🔄" onClick={load}>
            Probar de nuevo
          </BigButton>
        ) : (
          <Spinner label="Buscando las tareas…" />
        )
      ) : visible.length === 0 ? (
        <p className="py-8 text-center text-2xl font-bold">No hay tareas {FILTERS.find((f) => f.id === filter)!.label.toLowerCase()}.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {visible.map((t) => (
            <TeamTaskCard key={t.id} task={t} onUpdate={update} />
          ))}
        </ul>
      )}
    </Screen>
  );
}

function TeamTaskCard({ task, onUpdate }: { task: RangerTask; onUpdate: (t: RangerTask, s: Filter) => void }) {
  const [confirm, setConfirm] = useState(false);
  const overdue = isOverdue(task);

  return (
    <li className={`flex flex-col gap-2 rounded-2xl border-[3px] bg-surface p-4 ${overdue ? "border-danger" : "border-line"}`}>
      <p className="text-[1.3rem] font-extrabold leading-snug">{task.name}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-lg text-mute">
        <span>👤 {task.assignedTo}</span>
        <span className={overdue ? "font-bold text-danger" : ""}>
          📅 {task.dueDate ? `${overdue ? "Vencida: " : ""}${new Date(task.dueDate).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })}` : "Sin fecha"}
        </span>
        {task.reportId ? <span>📍 Con reporte</span> : null}
      </p>

      {task.status === "Pending" ? (
        confirm ? (
          <div className="flex flex-col gap-2">
            <BigButton variant="danger" icon="🚫" onClick={() => onUpdate(task, "Canceled")}>
              Sí, cancelar tarea
            </BigButton>
            <BigButton variant="neutral" onClick={() => setConfirm(false)}>
              No cancelar
            </BigButton>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="min-h-14 self-start rounded-xl border-[3px] border-danger px-4 text-lg font-bold text-danger active:bg-red-50"
          >
            Cancelar tarea
          </button>
        )
      ) : (
        <button
          type="button"
          onClick={() => onUpdate(task, "Pending")}
          className="min-h-14 self-start rounded-xl border-[3px] border-fg px-4 text-lg font-bold active:bg-page"
        >
          Volver a pendiente
        </button>
      )}
    </li>
  );
}

function isOverdue(task: RangerTask) {
  return task.status === "Pending" && task.dueDate !== null && new Date(task.dueDate).getTime() < Date.now();
}

function describe(err: unknown) {
  if (err instanceof OfflineError) return "No hay señal. Para ver las tareas del equipo necesitás conexión.";
  if (err instanceof ApiError) return err.message;
  return "No pudimos cargar las tareas. Probá de nuevo.";
}

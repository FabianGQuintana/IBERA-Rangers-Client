"use client";

import { useEffect, useRef, useState } from "react";
import { BigButton } from "@/components/ui/BigButton";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Screen } from "@/components/ui/Screen";
import { Spinner } from "@/components/ui/Spinner";
import { LoginView } from "@/components/views/LoginView";
import { TaskReportView } from "@/components/views/TaskReportView";
import { useOnline } from "@/hooks/useOnline";
import { useSession } from "@/hooks/useSession";
import { useTasks } from "@/hooks/useTasks";
import { useUnseenTasks } from "@/hooks/useTaskAlerts";
import { askNotificationPermission, markTasksSeen, notificationPermission } from "@/services/task-alerts";
import type { RangerTask, TaskStatus } from "@/types/task";

type Props = { userId: string; onDone: () => void };

/**
 * Vista 4 — Mis tareas: lo que el administrador le asignó al ranger.
 * Se lee desde el teléfono (funciona sin señal) y se actualiza sola al abrirla si hay señal.
 * Marcar una tarea como hecha también funciona sin señal: el cambio se envía cuando vuelve.
 */
export function TasksView({ userId, onDone }: Props) {
  const { session, tokenValid } = useSession();
  const online = useOnline();
  const { tasks, fetchedAt, unsent, loading, error, refresh, setStatus } = useTasks(userId);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [showFinished, setShowFinished] = useState(false);
  const [openReport, setOpenReport] = useState<RangerTask | null>(null);
  const autoRefreshed = useRef(false);
  const unseen = useUnseenTasks(userId, tasks);
  // "Nueva" stays on the cards while the screen is open; they count as seen when the ranger leaves
  const [newIds] = useState(() => new Set(unseen));
  const tasksRef = useRef(tasks);
  const [permission, setPermission] = useState(notificationPermission);

  useEffect(() => {
    tasksRef.current = tasks;
    unseen.forEach((id) => newIds.add(id));
  }, [tasks, unseen, newIds]);

  useEffect(
    () => () => {
      if (tasksRef.current) markTasksSeen(userId, tasksRef.current);
    },
    [userId],
  );

  // Fresh list every time the screen opens with signal and a valid session
  useEffect(() => {
    if (autoRefreshed.current || !online || !tokenValid) return;
    autoRefreshed.current = true;
    refresh();
  }, [online, tokenValid, refresh]);

  const onRefresh = () => {
    if (!tokenValid) setNeedsLogin(true);
    else refresh();
  };

  if (needsLogin && !tokenValid && session) {
    return (
      <LoginView
        reason="Tu sesión venció. Entrá de nuevo para ver tus tareas nuevas. Lo que marcaste sigue guardado en el teléfono."
        defaultEmail={session.user.email}
        onCancel={() => setNeedsLogin(false)}
      />
    );
  }

  if (openReport?.reportId) {
    return <TaskReportView reportId={openReport.reportId} taskName={openReport.name} onBack={() => setOpenReport(null)} />;
  }

  const pending = sortPending(tasks?.filter((t) => t.status === "Pending") ?? []);
  const finished = tasks?.filter((t) => t.status !== "Pending") ?? [];

  return (
    <Screen
      title="Mis tareas"
      onBack={onDone}
      footer={
        <BigButton icon="🔄" variant="sync" onClick={onRefresh} disabled={loading || !online}>
          {loading ? "Actualizando…" : online ? "Actualizar tareas" : "Sin señal para actualizar"}
        </BigButton>
      }
    >
      {fetchedAt ? <p className="text-lg text-mute">Actualizadas: {formatDateTime(fetchedAt)}</p> : null}

      {unsent.size > 0 ? (
        <p role="status" className="rounded-2xl border-[3px] border-warn bg-surface p-4 text-lg font-bold text-warn">
          <span aria-hidden="true">📤 </span>
          {unsent.size === 1
            ? "1 cambio guardado en el teléfono. Se envía solo cuando haya señal."
            : `${unsent.size} cambios guardados en el teléfono. Se envían solos cuando haya señal.`}
        </p>
      ) : null}

      <ErrorBox message={error} />

      {permission === "default" ? (
        <button
          type="button"
          onClick={async () => setPermission(await askNotificationPermission())}
          className="min-h-16 w-full rounded-2xl border-[3px] border-task bg-surface px-4 text-left text-lg font-bold text-task active:bg-page"
        >
          <span aria-hidden="true">🔔 </span>Avisarme cuando me asignen una tarea
        </button>
      ) : null}

      {tasks === null ? (
        loading ? (
          <Spinner label="Buscando tus tareas…" />
        ) : (
          <EmptyState icon="📋" title="Todavía no bajaste tus tareas." text="Tocá “Actualizar tareas” cuando tengas señal." />
        )
      ) : pending.length === 0 ? (
        <EmptyState icon="✅" title="No tenés tareas pendientes." text="Cuando el administrador te asigne una, aparece acá." />
      ) : (
        <>
          <p className="text-xl font-bold">
            {pending.length === 1 ? "1 tarea pendiente:" : `${pending.length} tareas pendientes:`}
          </p>
          <ul className="flex flex-col gap-4">
            {pending.map((t) => (
              <TaskCard key={t.id} task={t} unsent={unsent.has(t.id)} isNew={newIds.has(t.id)} onChange={setStatus} onOpenReport={setOpenReport} />
            ))}
          </ul>
        </>
      )}

      {finished.length > 0 ? (
        <section className="flex flex-col gap-3">
          <button
            type="button"
            aria-expanded={showFinished}
            onClick={() => setShowFinished((v) => !v)}
            className="min-h-16 w-full rounded-2xl border-[3px] border-line px-4 text-left text-lg font-bold active:bg-surface"
          >
            <span aria-hidden="true">{showFinished ? "▾ " : "▸ "}</span>
            Terminadas ({finished.length})
          </button>
          {showFinished ? (
            <ul className="flex flex-col gap-4">
              {finished.map((t) => (
                <TaskCard key={t.id} task={t} unsent={unsent.has(t.id)} isNew={newIds.has(t.id)} onChange={setStatus} onOpenReport={setOpenReport} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </Screen>
  );
}

function TaskCard({
  task,
  unsent,
  isNew,
  onChange,
  onOpenReport,
}: {
  task: RangerTask;
  unsent: boolean;
  isNew: boolean;
  onChange: (id: string, status: TaskStatus) => void;
  onOpenReport: (task: RangerTask) => void;
}) {
  const [confirmUndo, setConfirmUndo] = useState(false);
  const due = dueInfo(task.dueDate);
  const isPending = task.status === "Pending";

  return (
    <li
      className={`flex flex-col gap-3 rounded-2xl border-[3px] bg-surface p-4 ${
        isPending && due?.overdue ? "border-danger" : "border-line"
      }`}
    >
      <div className="flex flex-col gap-1">
        {isNew && isPending ? (
          <span className="self-start rounded-lg bg-task px-2 py-0.5 text-base font-bold uppercase text-white">🔔 Nueva</span>
        ) : null}
        <p className="text-[1.35rem] font-extrabold leading-snug">
          {task.status === "Done" ? <span aria-hidden="true">✅ </span> : null}
          {task.status === "Canceled" ? <span aria-hidden="true">🚫 </span> : null}
          {task.name}
        </p>
        {task.description ? <p className="whitespace-pre-line text-lg">{task.description}</p> : null}
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-lg text-mute">
        {due ? (
          <span className={isPending && (due.overdue || due.today) ? "font-bold text-danger" : ""}>📅 {due.label}</span>
        ) : (
          <span>Sin fecha límite</span>
        )}
        {task.assignedBy ? <span>👤 La asignó {task.assignedBy}</span> : null}
      </p>

      {task.reportId ? (
        <button
          type="button"
          onClick={() => onOpenReport(task)}
          className="min-h-14 self-start rounded-xl border-[3px] border-sync px-4 text-lg font-bold text-sync active:bg-page"
        >
          <span aria-hidden="true">📍 </span>Ver el reporte: foto y ubicación
        </button>
      ) : null}

      {task.status === "Canceled" ? <p className="text-lg font-bold text-mute">El administrador canceló esta tarea.</p> : null}
      {unsent ? <p className="text-lg font-bold text-warn">📤 Cambio sin enviar (se envía solo con señal)</p> : null}

      {isPending ? (
        <BigButton icon="✅" onClick={() => onChange(task.id, "Done")}>
          Marcar como hecha
        </BigButton>
      ) : task.status === "Done" ? (
        confirmUndo ? (
          <div className="flex flex-col gap-2">
            <BigButton
              variant="neutral"
              icon="↩️"
              onClick={() => {
                setConfirmUndo(false);
                onChange(task.id, "Pending");
              }}
            >
              Sí, volver a pendiente
            </BigButton>
            <BigButton variant="neutral" onClick={() => setConfirmUndo(false)}>
              No, dejarla hecha
            </BigButton>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmUndo(true)}
            className="min-h-14 self-start rounded-xl border-[3px] border-fg px-4 text-lg font-bold active:bg-page"
          >
            No estaba hecha: volver a pendiente
          </button>
        )
      ) : null}
    </li>
  );
}

function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <span aria-hidden="true" className="text-[5rem] leading-none">
        {icon}
      </span>
      <p className="text-2xl font-bold">{title}</p>
      <p className="text-xl text-mute">{text}</p>
    </div>
  );
}

/** Overdue first, then by deadline (closest first), tasks without deadline last. */
function sortPending(tasks: RangerTask[]) {
  return [...tasks].sort((a, b) => {
    const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
    const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
    return da - db || a.createAt.localeCompare(b.createAt);
  });
}

function dueInfo(iso: string | null) {
  if (!iso) return null;
  const due = new Date(iso);
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / 86_400_000);
  const date = due.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });

  if (days < 0) return { label: `Vencida (era para el ${date})`, overdue: true, today: false };
  if (days === 0) return { label: "Vence hoy", overdue: false, today: true };
  if (days === 1) return { label: "Vence mañana", overdue: false, today: false };
  return { label: `Vence el ${date}`, overdue: false, today: false };
}

/** "hoy 15:30 hs" or "14/10 15:30 hs" */
function formatDateTime(iso: string) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday ? `hoy ${time} hs` : `${date.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })} ${time} hs`;
}

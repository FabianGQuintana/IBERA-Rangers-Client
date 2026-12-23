"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BigButton } from "@/components/ui/BigButton";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Screen } from "@/components/ui/Screen";
import { Spinner } from "@/components/ui/Spinner";
import { SuccessOverlay } from "@/components/ui/SuccessOverlay";
import { TextField } from "@/components/ui/TextField";
import { ApiError, OfflineError } from "@/lib/api/client";
import { getCategory } from "@/lib/data/categories";
import { createTask, fetchAssignableStaff, fetchPendingReports } from "@/services/admin-tasks";
import type { ServerReport } from "@/types/report";
import type { StaffMember } from "@/types/task";

type Props = { onDone: () => void };

type Due = "none" | "today" | "tomorrow" | "week" | "custom";

const DUE_OPTIONS: { id: Exclude<Due, "custom">; label: string }[] = [
  { id: "none", label: "Sin fecha" },
  { id: "today", label: "Hoy" },
  { id: "tomorrow", label: "Mañana" },
  { id: "week", label: "En 7 días" },
];

/**
 * Vista Admin — Asignar tarea: qué hay que hacer, a quién, para cuándo y (opcional) de qué reporte sale.
 * Pensada para hacerse en pocos toques: rangers y reportes se eligen con botones grandes.
 */
export function AssignTaskView({ onDone }: Props) {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [reports, setReports] = useState<ServerReport[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [due, setDue] = useState<Due>("none");
  const [customDate, setCustomDate] = useState("");
  const [reportId, setReportId] = useState<string | null>(null);
  const [showReports, setShowReports] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAssignableStaff()
      .then((s) => alive && setStaff(s))
      .catch((err) => alive && setError(describe(err)));
    fetchPendingReports()
      .then((r) => alive && setReports(r))
      .catch(() => alive && setReports([]));
    return () => {
      alive = false;
    };
  }, []);

  const pickReport = (report: ServerReport | null) => {
    setReportId(report?.id ?? null);
    if (report && !name.trim()) {
      const label = getCategory(report.reportCategoryId)?.label ?? report.category;
      setName(`Atender reporte de ${label.toLowerCase()}`);
      if (!description.trim() && report.notes) setDescription(report.notes);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Escribí qué hay que hacer.");
    if (!assigneeId) return setError("Elegí a quién se la asignás.");
    const dueDate = dueToIso(due, customDate);
    if (due === "custom" && !dueDate) return setError("Elegí una fecha de hoy en adelante.");

    setSaving(true);
    setError(null);
    try {
      const task = await createTask({
        name: name.trim(),
        description: description.trim() || undefined,
        assignedToId: assigneeId,
        reportId: reportId ?? undefined,
        dueDate: dueDate ?? undefined,
      });
      setCreated(task.assignedTo);
    } catch (err) {
      setError(describe(err));
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    return (
      <SuccessOverlay
        title="¡Tarea asignada!"
        message={`${created} la va a ver en "Mis tareas" la próxima vez que tenga señal.`}
        buttonLabel="Volver al inicio"
        onClose={onDone}
      />
    );
  }

  const selectedReport = reports?.find((r) => r.id === reportId) ?? null;

  return (
    <Screen
      title="Asignar tarea"
      onBack={saving ? undefined : onDone}
      footer={
        saving ? (
          <Spinner label="Asignando…" />
        ) : (
          <BigButton icon="📋" variant="task" type="submit" form="assign-task">
            Asignar tarea
          </BigButton>
        )
      }
    >
      <form id="assign-task" onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <TextField label="¿Qué hay que hacer?" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />

        <label className="flex flex-col gap-2">
          <span className="text-xl font-bold">Detalles (opcional)</span>
          <textarea
            value={description}
            maxLength={1000}
            rows={3}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-2xl border-[3px] border-fg bg-surface p-4 text-xl"
          />
        </label>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-bold">¿A quién?</legend>
          {staff === null ? (
            error ? null : <Spinner label="Buscando rangers…" />
          ) : staff.length === 0 ? (
            <p className="text-lg text-mute">No hay rangers activos.</p>
          ) : (
            staff.map((s) => (
              <Choice key={s.id} selected={assigneeId === s.id} onClick={() => setAssigneeId(s.id)}>
                <span className="font-bold">
                  {s.name} {s.lastName}
                </span>
                <span className="text-lg text-mute">
                  {s.role === "Helper" ? "Apoyo" : "Ranger"}
                  {s.portal ? ` · Portal ${s.portal.replace(/([a-z])([A-Z])/g, "$1 $2")}` : ""}
                </span>
              </Choice>
            ))
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-xl font-bold">¿Para cuándo?</legend>
          <div className="grid grid-cols-2 gap-3">
            {DUE_OPTIONS.map((o) => (
              <Choice key={o.id} selected={due === o.id} onClick={() => setDue(o.id)}>
                <span className="font-bold">{o.label}</span>
              </Choice>
            ))}
          </div>
          <Choice selected={due === "custom"} onClick={() => setDue("custom")}>
            <span className="font-bold">Otra fecha</span>
          </Choice>
          {due === "custom" ? (
            <TextField label="Fecha límite" type="date" min={todayInput()} value={customDate} onChange={(e) => setCustomDate(e.target.value)} />
          ) : null}
        </fieldset>

        <section className="flex flex-col gap-3">
          <p className="text-xl font-bold">¿Sale de un reporte? (opcional)</p>
          {selectedReport ? (
            <Choice selected onClick={() => pickReport(null)}>
              <ReportLine report={selectedReport} />
              <span className="text-lg font-bold text-sync">Tocá para quitarlo</span>
            </Choice>
          ) : (
            <button
              type="button"
              aria-expanded={showReports}
              onClick={() => setShowReports((v) => !v)}
              className="min-h-16 w-full rounded-2xl border-[3px] border-line px-4 text-left text-lg font-bold active:bg-surface"
            >
              <span aria-hidden="true">{showReports ? "▾ " : "▸ "}</span>
              Elegir un reporte pendiente{reports ? ` (${reports.length})` : ""}
            </button>
          )}
          {showReports && !selectedReport ? (
            reports === null ? (
              <Spinner label="Buscando reportes…" />
            ) : reports.length === 0 ? (
              <p className="text-lg text-mute">No hay reportes pendientes.</p>
            ) : (
              reports.slice(0, 20).map((r) => (
                <Choice
                  key={r.id}
                  selected={false}
                  onClick={() => {
                    pickReport(r);
                    setShowReports(false);
                  }}
                >
                  <ReportLine report={r} />
                </Choice>
              ))
            )
          ) : null}
        </section>

        <ErrorBox message={error} />
      </form>
    </Screen>
  );
}

function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-16 w-full flex-col items-start justify-center gap-1 rounded-2xl border-[3px] px-4 py-3 text-left text-xl ${
        selected ? "border-task bg-violet-50 outline outline-[3px] outline-task" : "border-line bg-surface active:bg-page"
      }`}
    >
      {children}
    </button>
  );
}

function ReportLine({ report }: { report: ServerReport }) {
  const category = getCategory(report.reportCategoryId);
  const date = new Date(report.captureDate).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
  return (
    <>
      <span className="font-bold">
        <span aria-hidden="true">{category?.icon ?? "📍"} </span>
        {category?.label ?? report.category} · {date}
      </span>
      <span className="text-lg text-mute">
        {report.reportedBy}
        {report.notes ? ` · ${report.notes.slice(0, 60)}${report.notes.length > 60 ? "…" : ""}` : ""}
      </span>
    </>
  );
}

/** End of the chosen day in the phone's time zone, as UTC ISO (the API wants a future date). */
function dueToIso(due: Due, custom: string): string | null {
  const endOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0);
  const now = new Date();
  if (due === "none") return null;
  if (due === "today") return endOf(now).toISOString();
  if (due === "tomorrow") return endOf(new Date(now.getTime() + 86_400_000)).toISOString();
  if (due === "week") return endOf(new Date(now.getTime() + 7 * 86_400_000)).toISOString();
  if (!custom) return null;
  const [y, m, d] = custom.split("-").map(Number);
  const date = new Date(y, m - 1, d, 23, 59, 0);
  return date.getTime() > now.getTime() ? date.toISOString() : null;
}

function todayInput() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function describe(err: unknown) {
  if (err instanceof OfflineError) return "No hay señal. Para asignar tareas necesitás conexión.";
  if (err instanceof ApiError && err.status === 401) return "Tu sesión venció. Salí y volvé a entrar.";
  if (err instanceof ApiError && err.status === 403) return "Solo un administrador puede asignar tareas.";
  if (err instanceof ApiError) return err.message;
  return "No pudimos asignar la tarea. Probá de nuevo.";
}

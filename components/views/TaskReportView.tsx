"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ErrorBox } from "@/components/ui/ErrorBox";
import { Screen } from "@/components/ui/Screen";
import { Spinner } from "@/components/ui/Spinner";
import { useOnline } from "@/hooks/useOnline";
import { useSilentLocation, type Fix } from "@/hooks/useSilentLocation";
import { ApiError, OfflineError } from "@/lib/api/client";
import { getCategory } from "@/lib/data/categories";
import { taskReportsStore } from "@/lib/storage/tasks-store";
import { fetchTaskReport } from "@/services/tasks";

type Props = { reportId: string; taskName: string; onBack: () => void };

const SEVERITY: Record<string, string> = {
  Low: "Baja",
  Moderate: "Moderada",
  High: "Alta",
  Critical: "Crítica",
  Emergency: "Emergencia",
};

/**
 * Detalle del reporte que originó una tarea: qué se encontró, dónde y la foto.
 * Se lee desde el teléfono si se bajó con las tareas; si no, se pide al servidor.
 * Muestra a qué distancia está el ranger y un botón para abrirlo en el mapa.
 */
export function TaskReportView({ reportId, taskName, onBack }: Props) {
  const cached = useSyncExternalStore(taskReportsStore.subscribe, taskReportsStore.read, taskReportsStore.serverSnapshot);
  const report = cached[reportId] ?? null;
  const online = useOnline();
  const { fix } = useSilentLocation();
  const [error, setError] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    if (!online) return;
    let alive = true;
    fetchTaskReport(reportId)
      .then(() => alive && setError(null))
      .catch((err) => {
        if (!alive) return;
        if (err instanceof OfflineError) return; // keep showing what is on the phone
        if (err instanceof ApiError && err.status === 403) setError("No tenés permiso para ver este reporte. Pedile los datos al administrador.");
        else if (err instanceof ApiError && err.status === 404) setError("Este reporte ya no existe.");
        else if (err instanceof ApiError) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, [reportId, online]);

  const category = report ? getCategory(report.reportCategoryId) : undefined;
  const mapUrl = report ? `https://www.google.com/maps/search/?api=1&query=${report.latitude},${report.longitude}` : null;

  return (
    <Screen title="Reporte de la tarea" onBack={onBack}>
      <p className="text-lg text-mute">Tarea: {taskName}</p>

      <ErrorBox message={error} />

      {!report ? (
        error ? null : online ? (
          <Spinner label="Buscando el reporte…" />
        ) : (
          <p className="rounded-2xl border-[3px] border-warn bg-surface p-4 text-xl font-bold text-warn">
            📵 Este reporte no está guardado en el teléfono. Abrilo cuando tengas señal.
          </p>
        )
      ) : (
        <>
          <p className="flex items-center gap-3 text-[1.5rem] font-extrabold">
            <span aria-hidden="true" className="text-[2.6rem] leading-none">
              {category?.icon ?? "📍"}
            </span>
            {category?.label ?? report.category}
          </p>

          <p className="flex flex-wrap gap-x-4 gap-y-1 text-lg text-mute">
            <span>🗓️ {formatDate(report.captureDate)}</span>
            {report.reportedBy ? <span>👤 Lo reportó {report.reportedBy}</span> : null}
            {SEVERITY[report.severityLevel] ? <span>⚠️ Gravedad {SEVERITY[report.severityLevel].toLowerCase()}</span> : null}
          </p>

          {report.notes ? (
            <p className="whitespace-pre-line rounded-2xl border-[3px] border-line bg-surface p-4 text-xl">{report.notes}</p>
          ) : null}

          {report.photoUrl && !photoFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- the photo comes from the API or R2, not from /public
            <img
              src={report.photoUrl}
              alt={`Foto del reporte: ${category?.label ?? report.category}`}
              onError={() => setPhotoFailed(true)}
              className="w-full rounded-2xl border-[3px] border-line bg-surface object-cover"
            />
          ) : (
            <p className="text-lg text-mute">{report.photoUrl ? "📷 La foto se ve cuando hay señal." : "📷 Sin foto."}</p>
          )}

          <section className="flex flex-col gap-3 rounded-2xl border-[3px] border-line bg-surface p-4">
            <p className="text-xl font-bold">📍 Dónde está</p>
            <p className="text-lg">{distanceLabel(fix, report.latitude, report.longitude)}</p>
            <p className="text-lg text-mute">
              {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
            </p>
            <a
              href={mapUrl!}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-20 items-center justify-center gap-3 rounded-2xl bg-sync px-5 py-4 text-center font-display text-[1.35rem] font-extrabold uppercase text-white shadow-[0_4px_0_rgba(0,0,0,0.25)] active:translate-y-1 active:bg-sync-press active:shadow-none"
            >
              <span aria-hidden="true" className="text-[2rem] leading-none">
                🗺️
              </span>
              Abrir en el mapa
            </a>
          </section>
        </>
      )}
    </Screen>
  );
}

/** "Estás a 1,2 km, hacia el noreste" (the GPS works without signal). */
function distanceLabel(fix: Fix | null, lat: number, lng: number) {
  if (!fix) return "Buscando tu posición para calcular la distancia…";
  const R = 6371e3;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat - fix.latitude);
  const dLng = toRad(lng - fix.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(fix.latitude)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
  const meters = 2 * R * Math.asin(Math.sqrt(a));
  if (meters < 50) return "Estás en el lugar del reporte.";

  const y = Math.sin(dLng) * Math.cos(toRad(lat));
  const x = Math.cos(toRad(fix.latitude)) * Math.sin(toRad(lat)) - Math.sin(toRad(fix.latitude)) * Math.cos(toRad(lat)) * Math.cos(dLng);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"];
  const dir = dirs[Math.round(bearing / 45) % 8];
  const dist = meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} km`;
  return `Estás a ${dist}, hacia el ${dir}.`;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" })} ${d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })} hs`;
}

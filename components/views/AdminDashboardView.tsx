"use client";

import { useState } from "react";
import { BigButton } from "@/components/ui/BigButton";
import { OfflineBanner } from "@/components/ui/OfflineBanner";
import type { UserProfile } from "@/types/auth";

type Props = {
  user: UserProfile;
  onAssign: () => void;
  onTeamTasks: () => void;
  onLogout: () => void;
};

/** Pantalla principal del administrador: asignar tareas y ver cómo van. */
export function AdminDashboardView({ user, onAssign, onTeamTasks, onLogout }: Props) {
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col">
      <header className="border-b-2 border-line bg-surface px-4 py-4">
        <h1 className="font-display text-[2.2rem] font-extrabold leading-tight">Hola, {user.name}</h1>
        <p className="text-lg text-mute">Administración</p>
      </header>

      <OfflineBanner />

      <main className="safe-bottom flex flex-1 flex-col gap-5 px-4 py-5">
        <BigButton size="hero" variant="task" icon="➕" onClick={onAssign}>
          Asignar tarea
        </BigButton>

        <BigButton size="hero" variant="sync" icon="📋" onClick={onTeamTasks}>
          Tareas del equipo
        </BigButton>

        <div className="mt-auto pt-4">
          {confirmLogout ? (
            <div role="alertdialog" aria-labelledby="logout-question" className="flex flex-col gap-3 rounded-2xl border-[3px] border-danger p-4">
              <p id="logout-question" className="text-xl font-bold">
                ¿Seguro que querés salir?
              </p>
              <BigButton variant="danger" icon="🚪" onClick={onLogout}>
                Sí, salir
              </BigButton>
              <BigButton variant="neutral" onClick={() => setConfirmLogout(false)}>
                No, quedarme
              </BigButton>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="min-h-16 w-full rounded-2xl border-[3px] border-line px-4 text-lg font-bold text-mute active:bg-surface"
            >
              <span aria-hidden="true">🚪 </span>Salir de mi usuario
            </button>
          )}
        </div>
      </main>
    </div>
  );
}

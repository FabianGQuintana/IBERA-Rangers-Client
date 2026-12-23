"use client";

import { useEffect } from "react";
import { DashboardView } from "@/components/views/DashboardView";
import { LoginView } from "@/components/views/LoginView";
import { NewReportView } from "@/components/views/NewReportView";
import { SyncView } from "@/components/views/SyncView";
import { TasksView } from "@/components/views/TasksView";
import { AdminDashboardView } from "@/components/views/AdminDashboardView";
import { AssignTaskView } from "@/components/views/AssignTaskView";
import { TeamTasksView } from "@/components/views/TeamTasksView";
import { useHydrated } from "@/hooks/useHydrated";
import { useOnline } from "@/hooks/useOnline";
import { usePendingReports } from "@/hooks/usePendingReports";
import { useSession } from "@/hooks/useSession";
import { useNewTaskPolling, useUnseenTasks } from "@/hooks/useTaskAlerts";
import { useTasks } from "@/hooks/useTasks";
import { useView } from "@/hooks/useView";
import { clearSession } from "@/lib/session";
import { requestPersistentStorage } from "@/lib/storage/reports-db";
import { sendPendingTaskChanges } from "@/services/tasks";

/**
 * The whole app is one page that switches views in memory. That way it opens and works without signal:
 * the service worker only has to keep "/" and the JS bundle.
 */
export function RangerApp() {
  const hydrated = useHydrated();
  const { session, tokenValid } = useSession();
  const online = useOnline();
  const { view, go } = useView();
  const { reports } = usePendingReports();

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  // Task changes made without signal leave on their own as soon as the phone gets signal back
  const userId = session?.user.id;
  useEffect(() => {
    if (userId && online && tokenValid) sendPendingTaskChanges(userId).catch(() => {});
  }, [userId, online, tokenValid]);

  // New tasks are announced (vibration + notification if allowed) while the app is open
  useNewTaskPolling(userId, online && tokenValid && session?.user.role !== "Admin");

  // Until we read the phone's storage we do not know if there is a session: show a neutral splash.
  if (!hydrated) return <Splash />;

  if (!session) return <LoginView />;

  if (view === "new-report") return <NewReportView onDone={() => go("home")} />;

  // Admins do not get tasks nor send field reports (the API only accepts those from rangers and helpers):
  // their app is for assigning and following up the team's tasks.
  if (session.user.role === "Admin") {
    if (view === "assign-task") return <AssignTaskView onDone={() => go("home")} />;
    if (view === "team-tasks") return <TeamTasksView onAssign={() => go("assign-task")} onDone={() => go("home")} />;
    return <AdminDashboardView user={session.user} onAssign={() => go("assign-task")} onTeamTasks={() => go("team-tasks")} onLogout={clearSession} />;
  }

  if (view === "tasks") return <TasksView userId={session.user.id} onDone={() => go("home")} />;

  if (view === "sync") return <SyncView onDone={() => go("home")} />;

  return (
    <Dashboard
      user={session.user}
      pendingCount={reports?.length ?? null}
      onNewReport={() => go("new-report")}
      onTasks={() => go("tasks")}
      onSync={() => go("sync")}
      onLogout={clearSession}
    />
  );
}

/** The dashboard plus the task counters, which are per user. */
function Dashboard(props: Omit<Parameters<typeof DashboardView>[0], "pendingTasks" | "unsentTaskChanges" | "newTasks">) {
  const { tasks, unsent } = useTasks(props.user.id);
  const unseen = useUnseenTasks(props.user.id, tasks);
  const pendingTasks = tasks ? tasks.filter((t) => t.status === "Pending").length : null;
  return <DashboardView {...props} pendingTasks={pendingTasks} unsentTaskChanges={unsent.size} newTasks={unseen.length} />;
}

function Splash() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-primary">
      <p className="font-display text-3xl font-extrabold text-white">Iberá · Guardaparques</p>
    </div>
  );
}

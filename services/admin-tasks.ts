import { apiFetch } from "@/lib/api/client";
import type { ServerReport } from "@/types/report";
import type { CreateTaskRequest, RangerTask, StaffMember, TaskStatus } from "@/types/task";

// Admin screens. They need signal (the admin assigns from the office), so nothing here is kept offline.

/** Active rangers and helpers: the people a task can be assigned to (the API rejects admins). */
export async function fetchAssignableStaff(): Promise<StaffMember[]> {
  const users = await apiFetch<StaffMember[]>("/api/users");
  return users
    .filter((u) => u.isActive && u.role !== "Admin")
    .sort((a, b) => `${a.name} ${a.lastName}`.localeCompare(`${b.name} ${b.lastName}`, "es"));
}

/** Pending reports, newest first, to link the task to what a ranger found in the field. */
export async function fetchPendingReports(): Promise<ServerReport[]> {
  const reports = await apiFetch<ServerReport[]>("/api/reports?status=Pending");
  return [...reports].sort((a, b) => b.captureDate.localeCompare(a.captureDate));
}

export const createTask = (body: CreateTaskRequest) => apiFetch<RangerTask>("/api/tasks", { method: "POST", json: body });

export const fetchAllTasks = () => apiFetch<RangerTask[]>("/api/tasks");

export const setAnyTaskStatus = (id: string, status: TaskStatus) =>
  apiFetch<RangerTask>(`/api/tasks/${id}/status`, { method: "PATCH", json: { status } });

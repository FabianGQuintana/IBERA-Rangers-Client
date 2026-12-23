// Shapes returned by the backend (IberaReclamos.Application.DTOs.Task).

/** Same values as the backend enum TypeStatusReportAndTasks (sent and received as text). */
export type TaskStatus = "Pending" | "Done" | "Canceled";

export type RangerTask = {
  id: string;
  name: string;
  description: string | null;
  status: TaskStatus;
  /** ISO date (UTC) or null when the task has no deadline */
  dueDate: string | null;
  assignedById: string;
  /** Full name of who assigned it */
  assignedBy: string;
  assignedToId: string;
  assignedTo: string;
  /** Report that originated the task, if any */
  reportId: string | null;
  createAt: string;
};

/** The last list downloaded from the server, kept on the phone so it can be read without signal. */
export type TasksCache = {
  userId: string;
  items: RangerTask[];
  /** ISO date of the last successful download */
  fetchedAt: string;
};

/** A status change the ranger made without signal, waiting to be sent. One per task (the last one wins). */
export type PendingTaskChange = {
  taskId: string;
  userId: string;
  status: TaskStatus;
  changedAt: string;
};

/** Body of POST /api/tasks (IberaReclamos.Application.DTOs.Task.CreateTaskDTO). Admin only. */
export type CreateTaskRequest = {
  name: string;
  description?: string;
  assignedToId: string;
  reportId?: string;
  /** ISO date (UTC), must be in the future */
  dueDate?: string;
};

/** A staff member as GET /api/users returns it (only the fields the app uses). */
export type StaffMember = {
  id: string;
  name: string;
  lastName: string;
  portal: string;
  role: "Admin" | "Ranger" | "Helper" | string;
  isActive: boolean;
};

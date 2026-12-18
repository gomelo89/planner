"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type TaskActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

type TaskWorkspaceContext =
  | {
      status: "success";
      supabase: Awaited<ReturnType<typeof createClient>>;
      workspaceId: string;
      membershipId: string;
    }
  | { status: "error"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const taskStatuses = ["todo", "in_progress", "done", "cancelled"] as const;
type TaskStatus = (typeof taskStatuses)[number];

async function getTaskWorkspaceContext(workspaceId: string): Promise<TaskWorkspaceContext> {
  if (!uuidPattern.test(workspaceId)) {
    return { status: "error", message: "El identificador del hogar no es válido." };
  }

  const user = await requireUser();
  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("kind")
    .eq("id", workspaceId)
    .maybeSingle();

  if (workspaceError) {
    return { status: "error", message: workspaceError.message };
  }
  if (!workspace || workspace.kind !== "household") {
    return { status: "error", message: "No se encontró el hogar." };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_memberships")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError) {
    return { status: "error", message: membershipError.message };
  }
  if (!membership) {
    return { status: "error", message: "No tienes una membresía activa en este hogar." };
  }

  return {
    status: "success",
    supabase,
    workspaceId,
    membershipId: membership.id,
  };
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function createHouseholdTask(
  workspaceId: string,
  _previousState: TaskActionState,
  formData: FormData,
): Promise<TaskActionState> {
  const context = await getTaskWorkspaceContext(workspaceId);
  if (context.status === "error") {
    return context;
  }

  const { data: canCreate, error: permissionError } = await context.supabase.rpc(
    "has_workspace_permission",
    { p_workspace_id: workspaceId, p_permission_code: "tasks:create" },
  );

  if (permissionError) {
    return { status: "error", message: permissionError.message };
  }
  if (!canCreate) {
    return { status: "error", message: "No tienes permiso para crear tareas en este hogar." };
  }

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const legacyAssigneeId = String(formData.get("assigneeMembershipId") ?? "");
  const assigneeMembershipIds = [
    ...new Set([
      ...formData.getAll("assigneeMembershipIds").map((value) => String(value)),
      ...(legacyAssigneeId ? [legacyAssigneeId] : []),
    ].filter(Boolean)),
  ];
  const dueOn = String(formData.get("dueOn") ?? "");
  const priority = String(formData.get("priority") ?? "normal");

  if (!title || title.length > 160) {
    return { status: "error", message: "El título debe tener entre 1 y 160 caracteres." };
  }
  if (description.length > 1500) {
    return { status: "error", message: "La descripción no puede superar 1500 caracteres." };
  }
  if (assigneeMembershipIds.some((membershipId) => !uuidPattern.test(membershipId))) {
    return { status: "error", message: "Selecciona una o más personas válidas." };
  }
  if (dueOn && !isValidDate(dueOn)) {
    return { status: "error", message: "Selecciona una fecha límite válida." };
  }
  if (!["low", "normal", "high"].includes(priority)) {
    return { status: "error", message: "Selecciona una prioridad válida." };
  }

  if (assigneeMembershipIds.length > 0) {
    const { data: assignees, error: assigneeError } = await context.supabase
      .from("workspace_memberships")
      .select("id")
      .in("id", assigneeMembershipIds)
      .eq("workspace_id", workspaceId)
      .eq("status", "active");

    if (assigneeError) {
      return { status: "error", message: assigneeError.message };
    }
    if (assignees?.length !== assigneeMembershipIds.length) {
      return { status: "error", message: "Todas las personas asignadas deben ser miembros activos de este hogar." };
    }
  }

  const { error } = await context.supabase.rpc("create_household_task", {
    p_workspace_id: workspaceId,
    p_title: title,
    p_description: description || null,
    p_assignee_membership_ids: assigneeMembershipIds,
    p_due_at: dueOn ? `${dueOn}T23:59:59.999Z` : null,
    p_priority: priority,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath(`/workspaces/${workspaceId}/tasks`);
  revalidatePath(`/workspaces/${workspaceId}`);
  return { status: "success", message: "Tarea creada." };
}

export async function updateHouseholdTaskStatus(
  workspaceId: string,
  _previousState: TaskActionState,
  formData: FormData,
): Promise<TaskActionState> {
  const context = await getTaskWorkspaceContext(workspaceId);
  if (context.status === "error") {
    return context;
  }

  const taskId = String(formData.get("taskId") ?? "");
  const status = String(formData.get("status") ?? "");
  const priority = String(formData.get("priority") ?? "normal");

  if (!uuidPattern.test(taskId)) {
    return { status: "error", message: "La tarea seleccionada no es válida." };
  }
  if (!taskStatuses.includes(status as TaskStatus)) {
    return { status: "error", message: "Selecciona un estado válido." };
  }
  if (!["low", "normal", "high"].includes(priority)) {
    return { status: "error", message: "Selecciona una prioridad válida." };
  }

  const [manageResult, updateOwnResult] = await Promise.all([
    context.supabase.rpc("has_workspace_permission", {
      p_workspace_id: workspaceId,
      p_permission_code: "tasks:manage",
    }),
    context.supabase.rpc("has_workspace_permission", {
      p_workspace_id: workspaceId,
      p_permission_code: "tasks:update:own",
    }),
  ]);

  if (manageResult.error) {
    return { status: "error", message: manageResult.error.message };
  }
  if (updateOwnResult.error) {
    return { status: "error", message: updateOwnResult.error.message };
  }
  if (!manageResult.data && !updateOwnResult.data) {
    return { status: "error", message: "No tienes permiso para actualizar tareas en este hogar." };
  }

  const { data: task, error: taskError } = await context.supabase
    .from("tasks")
    .select("id, created_by_membership_id, assignee_membership_id")
    .eq("id", taskId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (taskError) {
    return { status: "error", message: taskError.message };
  }
  if (!task) {
    return { status: "error", message: "No se encontró la tarea en este hogar." };
  }

  const { data: assignees, error: assigneesError } = await context.supabase
    .from("task_assignees")
    .select("membership_id")
    .eq("task_id", taskId)
    .eq("workspace_id", workspaceId);
  if (assigneesError) return { status: "error", message: assigneesError.message };

  const canUpdateTask =
    manageResult.data ||
    (updateOwnResult.data &&
      (task.created_by_membership_id === context.membershipId ||
        task.assignee_membership_id === context.membershipId ||
        assignees?.some((assignee) => assignee.membership_id === context.membershipId)));

  if (!canUpdateTask) {
    return { status: "error", message: "Solo puedes actualizar tareas tuyas o asignadas a ti." };
  }

  const nextStatus = status as TaskStatus;
  const { data: updatedTask, error } = await context.supabase
    .from("tasks")
    .update({
      status: nextStatus,
      priority,
      completed_at: nextStatus === "done" ? new Date().toISOString() : null,
    })
    .eq("id", taskId)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }
  if (!updatedTask) {
    return { status: "error", message: "No tienes permiso para actualizar esta tarea." };
  }

  revalidatePath(`/workspaces/${workspaceId}/tasks`);
  revalidatePath(`/workspaces/${workspaceId}`);
  return { status: "success", message: "Estado actualizado." };
}

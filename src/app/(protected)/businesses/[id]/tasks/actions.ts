"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type BusinessTaskActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const taskStatuses = ["todo", "in_progress", "done", "cancelled"] as const;

async function getBusinessContext(businessId: string) {
  if (!uuidPattern.test(businessId)) {
    return { status: "error" as const, message: "El identificador no es válido." };
  }

  const user = await requireUser();
  const supabase = await createClient();
  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("kind")
    .eq("id", businessId)
    .maybeSingle();

  if (businessError) {
    return { status: "error" as const, message: businessError.message };
  }
  if (!business || business.kind !== "business") {
    return { status: "error" as const, message: "No se encontró el emprendimiento." };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_memberships")
    .select("id")
    .eq("workspace_id", businessId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError) {
    return { status: "error" as const, message: membershipError.message };
  }
  if (!membership) {
    return {
      status: "error" as const,
      message: "No tienes una membresía activa en este emprendimiento.",
    };
  }

  return {
    status: "success" as const,
    supabase,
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

export async function createBusinessTask(
  businessId: string,
  _previousState: BusinessTaskActionState,
  formData: FormData,
): Promise<BusinessTaskActionState> {
  const context = await getBusinessContext(businessId);
  if (context.status === "error") {
    return context;
  }

  const permission = await context.supabase.rpc("has_workspace_permission", {
    p_workspace_id: businessId,
    p_permission_code: "tasks:create",
  });
  if (permission.error) {
    return { status: "error", message: permission.error.message };
  }
  if (!permission.data) {
    return { status: "error", message: "No tienes permiso para crear tareas." };
  }

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const assigneeMembershipId = String(formData.get("assigneeMembershipId") ?? "");
  const dueOn = String(formData.get("dueOn") ?? "");
  const priority = String(formData.get("priority") ?? "normal");

  if (!title || title.length > 160) {
    return { status: "error", message: "El título debe tener entre 1 y 160 caracteres." };
  }
  if (description.length > 1500) {
    return { status: "error", message: "La descripción no puede superar 1500 caracteres." };
  }
  if (assigneeMembershipId && !uuidPattern.test(assigneeMembershipId)) {
    return { status: "error", message: "Selecciona una persona válida." };
  }
  if (dueOn && !isValidDate(dueOn)) {
    return { status: "error", message: "Selecciona una fecha límite válida." };
  }
  if (!["low", "normal", "high"].includes(priority)) {
    return { status: "error", message: "Selecciona una prioridad válida." };
  }

  const { error } = await context.supabase.from("tasks").insert({
    workspace_id: businessId,
    personal_account_id: null,
    created_by_membership_id: context.membershipId,
    assignee_membership_id: assigneeMembershipId || null,
    title,
    description: description || null,
    due_at: dueOn ? `${dueOn}T23:59:59.999Z` : null,
    priority,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath(`/businesses/${businessId}/tasks`);
  revalidatePath(`/businesses/${businessId}`);
  return { status: "success", message: "Tarea creada." };
}

export async function updateBusinessTaskStatus(
  businessId: string,
  taskId: string,
  _previousState: BusinessTaskActionState,
  formData: FormData,
): Promise<BusinessTaskActionState> {
  const context = await getBusinessContext(businessId);
  if (context.status === "error") {
    return context;
  }
  if (!uuidPattern.test(taskId)) {
    return { status: "error", message: "La tarea no es válida." };
  }

  const status = String(formData.get("status") ?? "");
  const priority = String(formData.get("priority") ?? "normal");
  if (!taskStatuses.includes(status as (typeof taskStatuses)[number])) {
    return { status: "error", message: "Selecciona un estado válido." };
  }
  if (!["low", "normal", "high"].includes(priority)) {
    return { status: "error", message: "Selecciona una prioridad válida." };
  }

  const [manageResult, ownResult] = await Promise.all([
    context.supabase.rpc("has_workspace_permission", {
      p_workspace_id: businessId,
      p_permission_code: "tasks:manage",
    }),
    context.supabase.rpc("has_workspace_permission", {
      p_workspace_id: businessId,
      p_permission_code: "tasks:update:own",
    }),
  ]);
  if (manageResult.error) {
    return { status: "error", message: manageResult.error.message };
  }
  if (ownResult.error) {
    return { status: "error", message: ownResult.error.message };
  }

  const { data: task, error: taskError } = await context.supabase
    .from("tasks")
    .select("created_by_membership_id, assignee_membership_id")
    .eq("id", taskId)
    .eq("workspace_id", businessId)
    .maybeSingle();

  if (taskError) {
    return { status: "error", message: taskError.message };
  }
  if (!task) {
    return { status: "error", message: "No se encontró la tarea." };
  }

  const canUpdate =
    manageResult.data ||
    (ownResult.data &&
      (task.created_by_membership_id === context.membershipId ||
        task.assignee_membership_id === context.membershipId));
  if (!canUpdate) {
    return { status: "error", message: "Solo puedes actualizar tus tareas o las asignadas." };
  }

  const nextStatus = status as (typeof taskStatuses)[number];
  const { data: updated, error } = await context.supabase
    .from("tasks")
    .update({
      status: nextStatus,
      priority,
      completed_at: nextStatus === "done" ? new Date().toISOString() : null,
    })
    .eq("id", taskId)
    .eq("workspace_id", businessId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }
  if (!updated) {
    return { status: "error", message: "No tienes permiso para actualizar esta tarea." };
  }

  revalidatePath(`/businesses/${businessId}/tasks`);
  return { status: "success", message: "Estado actualizado." };
}

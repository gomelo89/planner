"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { syncPersonalTaskToGoogleCalendar } from "@/lib/google-calendar";

export type PersonalTaskActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const taskStatuses = ["todo", "in_progress", "done", "cancelled"] as const;
type PersonalTaskStatus = (typeof taskStatuses)[number];
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getPersonalAccount() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: account, error } = await supabase
    .from("personal_accounts")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return { status: "error" as const, message: error.message };
  }
  if (!account) {
    return {
      status: "error" as const,
      message: "No se encontró la cuenta personal de tu perfil.",
    };
  }

  return {
    status: "success" as const,
    supabase,
    userId: user.id,
    accountId: account.id,
  };
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function createPersonalTask(
  _previousState: PersonalTaskActionState,
  formData: FormData,
): Promise<PersonalTaskActionState> {
  const context = await getPersonalAccount();
  if (context.status === "error") {
    return context;
  }

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const dueOn = String(formData.get("dueOn") ?? "");
  const priority = String(formData.get("priority") ?? "normal");

  if (!title || title.length > 160) {
    return { status: "error", message: "El título debe tener entre 1 y 160 caracteres." };
  }
  if (description.length > 1500) {
    return { status: "error", message: "La descripción no puede superar 1500 caracteres." };
  }
  if (dueOn && !isValidDate(dueOn)) {
    return { status: "error", message: "Selecciona una fecha límite válida." };
  }
  if (!["low", "normal", "high"].includes(priority)) {
    return { status: "error", message: "Selecciona una prioridad válida." };
  }

  const { data: task, error } = await context.supabase.from("tasks").insert({
    personal_account_id: context.accountId,
    workspace_id: null,
    assignee_membership_id: null,
    created_by_membership_id: null,
    title,
    description: description || null,
    due_at: dueOn ? `${dueOn}T23:59:59.999Z` : null,
    priority,
  }).select("id").single();

  if (error) {
    return { status: "error", message: error.message };
  }

  await syncPersonalTaskToGoogleCalendar(task.id, context.userId);

  revalidatePath("/personal/tasks");
  revalidatePath("/");
  return { status: "success", message: "Tarea personal creada." };
}

export async function updatePersonalTask(
  taskId: string,
  _previousState: PersonalTaskActionState,
  formData: FormData,
): Promise<PersonalTaskActionState> {
  const context = await getPersonalAccount();
  if (context.status === "error") {
    return context;
  }
  if (!uuidPattern.test(taskId)) {
    return { status: "error", message: "La tarea seleccionada no es válida." };
  }

  let status = String(formData.get("status") ?? "");
  let dueOn = String(formData.get("dueOn") ?? "");
  const quickAction = String(formData.get("quickAction") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const priority = String(formData.get("priority") ?? "normal");

  if (quickAction === "complete") status = "done";
  if (quickAction === "cancel") status = "cancelled";
  if (quickAction === "postpone") {
    if (!isValidDate(dueOn)) {
      return { status: "error", message: "Esta tarea no tiene una fecha límite para aplazar." };
    }
    const today = new Date().toISOString().slice(0, 10);
    const baseDate = dueOn < today ? today : dueOn;
    const nextDate = new Date(`${baseDate}T00:00:00.000Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    dueOn = nextDate.toISOString().slice(0, 10);
  }

  if (quickAction && !["complete", "cancel", "postpone"].includes(quickAction)) {
    return { status: "error", message: "La acción de tarea no es válida." };
  }
  if (!title || title.length > 160) {
    return { status: "error", message: "El título debe tener entre 1 y 160 caracteres." };
  }
  if (description.length > 1500) {
    return { status: "error", message: "La descripción no puede superar 1500 caracteres." };
  }
  if (!taskStatuses.includes(status as PersonalTaskStatus)) {
    return { status: "error", message: "Selecciona un estado válido." };
  }
  if (dueOn && !isValidDate(dueOn)) {
    return { status: "error", message: "Selecciona una fecha límite válida." };
  }
  if (!["low", "normal", "high"].includes(priority)) {
    return { status: "error", message: "Selecciona una prioridad válida." };
  }

  const nextStatus = status as PersonalTaskStatus;
  const { data: task, error } = await context.supabase
    .from("tasks")
    .update({
      title,
      description: description || null,
      status: nextStatus,
      priority,
      due_at: dueOn ? `${dueOn}T23:59:59.999Z` : null,
      completed_at: nextStatus === "done" ? new Date().toISOString() : null,
    })
    .eq("id", taskId)
    .eq("personal_account_id", context.accountId)
    .is("workspace_id", null)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }
  if (!task) {
    return { status: "error", message: "No se encontró la tarea personal." };
  }

  revalidatePath("/personal/tasks");
  revalidatePath("/");
  await syncPersonalTaskToGoogleCalendar(task.id, context.userId);

  const successMessage =
    quickAction === "complete"
      ? "Tarea completada."
      : quickAction === "cancel"
        ? "Tarea cancelada."
        : quickAction === "postpone"
          ? "Tarea aplazada un día."
          : "Tarea actualizada.";
  return { status: "success", message: successMessage };
}

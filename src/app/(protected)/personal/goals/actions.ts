"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type GoalActionState = { status: "idle" | "success" | "error"; message: string };

const initialError = (message: string): GoalActionState => ({ status: "error", message });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getContext() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: account, error } = await supabase
    .from("personal_accounts")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return { status: "error" as const, message: error.message };
  if (!account) return { status: "error" as const, message: "No se encontró tu cuenta personal." };
  return { status: "success" as const, supabase, accountId: account.id, userId: user.id };
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function amount(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function createPersonalGoal(
  _previous: GoalActionState,
  formData: FormData,
): Promise<GoalActionState> {
  const context = await getContext();
  if (context.status === "error") return context;

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const goalType = String(formData.get("goalType") ?? "");
  const targetDate = String(formData.get("targetDate") ?? "");
  const targetAmount = amount(String(formData.get("targetAmount") ?? ""));
  const checklistItems = String(formData.get("checklistItems") ?? "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);

  if (!title || title.length > 160) return initialError("El nombre debe tener entre 1 y 160 caracteres.");
  if (description.length > 1200) return initialError("La descripción no puede superar 1200 caracteres.");
  if (goalType !== "checklist" && goalType !== "financial") return initialError("Selecciona un tipo de meta válido.");
  if (targetDate && !validDate(targetDate)) return initialError("La fecha objetivo no es válida.");
  if (goalType === "financial" && targetAmount === null) return initialError("Indica un monto objetivo mayor que cero.");
  if (goalType === "checklist" && checklistItems.length > 50) return initialError("Puedes agregar hasta 50 pasos.");
  if (checklistItems.some((item) => item.length > 160)) return initialError("Cada paso puede tener hasta 160 caracteres.");

  const { data: goal, error } = await context.supabase
    .from("goals")
    .insert({
      personal_account_id: context.accountId,
      workspace_id: null,
      title,
      description: description || null,
      goal_type: goalType,
      target_date: targetDate || null,
      target_amount: goalType === "financial" ? targetAmount : null,
      created_by_user_id: context.userId,
    })
    .select("id")
    .single();
  if (error || !goal) return initialError(error?.message ?? "No se pudo crear la meta.");

  if (checklistItems.length > 0) {
    const { error: itemError } = await context.supabase.from("goal_checklist_items").insert(
      checklistItems.map((item, index) => ({ goal_id: goal.id, title: item, position: index })),
    );
    if (itemError) return initialError(itemError.message);
  }

  revalidatePath("/personal/goals");
  return { status: "success", message: "Meta creada." };
}

export async function toggleGoalChecklistItem(
  itemId: string,
  _previous: GoalActionState,
  formData: FormData,
): Promise<GoalActionState> {
  const context = await getContext();
  if (context.status === "error") return context;
  if (!uuidPattern.test(itemId)) return initialError("El paso seleccionado no es válido.");

  const { data: item, error: itemError } = await context.supabase
    .from("goal_checklist_items")
    .select("id, goal_id, goals!inner(personal_account_id)")
    .eq("id", itemId)
    .eq("goals.personal_account_id", context.accountId)
    .maybeSingle();
  if (itemError || !item) return initialError(itemError?.message ?? "No se encontró el paso.");

  const completed = String(formData.get("completed") ?? "false") === "true";
  const { error } = await context.supabase
    .from("goal_checklist_items")
    .update({ is_completed: completed, completed_at: completed ? new Date().toISOString() : null })
    .eq("id", item.id);
  if (error) return initialError(error.message);

  revalidatePath("/personal/goals");
  return { status: "success", message: completed ? "Paso completado." : "Paso reabierto." };
}

export async function addGoalSaving(
  goalId: string,
  _previous: GoalActionState,
  formData: FormData,
): Promise<GoalActionState> {
  const context = await getContext();
  if (context.status === "error") return context;
  if (!uuidPattern.test(goalId)) return initialError("La meta seleccionada no es válida.");

  const accountId = String(formData.get("financialAccountId") ?? "");
  const value = amount(String(formData.get("amount") ?? ""));
  const occurredOn = String(formData.get("occurredOn") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!uuidPattern.test(accountId)) return initialError("Selecciona una billetera válida.");
  if (value === null) return initialError("El aporte debe ser mayor que cero.");
  if (!validDate(occurredOn)) return initialError("Selecciona una fecha válida.");
  if (note.length > 500) return initialError("La nota no puede superar 500 caracteres.");

  const { error } = await context.supabase.rpc("add_goal_saving", {
    p_goal_id: goalId,
    p_financial_account_id: accountId,
    p_amount: value,
    p_occurred_on: occurredOn,
    p_note: note || null,
  });
  if (error) return initialError(error.message);

  revalidatePath("/personal/goals");
  revalidatePath("/personal/finance");
  revalidatePath("/");
  return { status: "success", message: "Aporte agregado al ahorro." };
}

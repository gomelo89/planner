"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type BudgetActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

type WorkspaceContext =
  | {
      status: "success";
      supabase: Awaited<ReturnType<typeof createClient>>;
      workspaceId: string;
      userId: string;
      membershipId: string;
      currencyCode: string;
    }
  | { status: "error"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getWorkspaceContext(
  workspaceId: string,
  permissionCode: string,
): Promise<WorkspaceContext> {
  if (!uuidPattern.test(workspaceId)) {
    return { status: "error", message: "El identificador del hogar no es válido." };
  }

  const user = await requireUser();
  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("kind, default_currency")
    .eq("id", workspaceId)
    .maybeSingle();

  if (workspaceError) {
    return { status: "error", message: workspaceError.message };
  }
  if (!workspace || workspace.kind !== "household") {
    return { status: "error", message: "No se encontró el hogar." };
  }

  const { data: hasPermission, error: permissionError } = await supabase.rpc(
    "has_workspace_permission",
    { p_workspace_id: workspaceId, p_permission_code: permissionCode },
  );

  if (permissionError) {
    return { status: "error", message: permissionError.message };
  }
  if (!hasPermission) {
    return {
      status: "error",
      message: "No tienes permiso para realizar esta acción en el hogar.",
    };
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
    userId: user.id,
    membershipId: membership.id,
    currencyCode: workspace.default_currency,
  };
}

function parseMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) {
    return null;
  }

  const periodStart = `${match[1]}-${match[2]}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const periodEnd = `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`;
  return { periodStart, periodEnd };
}

function parseAmount(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }

  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function createExpenseCategory(
  workspaceId: string,
  _previousState: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await getWorkspaceContext(workspaceId, "categories:manage");
  if (context.status === "error") {
    return context;
  }

  const name = String(formData.get("name") ?? "").trim();
  const parentCategoryId = String(formData.get("parentCategoryId") ?? "");

  if (!name || name.length > 80) {
    return {
      status: "error",
      message: "El nombre de la categoría debe tener entre 1 y 80 caracteres.",
    };
  }
  if (parentCategoryId && !uuidPattern.test(parentCategoryId)) {
    return { status: "error", message: "La categoría principal no es válida." };
  }

  const { error } = await context.supabase.from("categories").insert({
    workspace_id: workspaceId,
    parent_category_id: parentCategoryId || null,
    name,
    kind: "expense",
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "Ya existe una categoría de gasto con ese nombre y nivel."
          : error.message,
    };
  }

  revalidatePath(`/workspaces/${workspaceId}/budgets`);
  return { status: "success", message: "Categoría creada." };
}

export async function saveMonthlyBudget(
  workspaceId: string,
  _previousState: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await getWorkspaceContext(workspaceId, "budgets:manage");
  if (context.status === "error") {
    return context;
  }

  const categoryId = String(formData.get("categoryId") ?? "");
  const month = String(formData.get("month") ?? "");
  const amountLimit = parseAmount(String(formData.get("amountLimit") ?? ""));
  const period = parseMonth(month);

  if (!uuidPattern.test(categoryId)) {
    return { status: "error", message: "Selecciona una categoría válida." };
  }
  if (!period) {
    return { status: "error", message: "Selecciona un mes válido." };
  }
  if (amountLimit === null) {
    return {
      status: "error",
      message: "El monto del presupuesto debe ser mayor que cero y tener hasta dos decimales.",
    };
  }

  const { data: category, error: categoryError } = await context.supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("workspace_id", workspaceId)
    .eq("kind", "expense")
    .maybeSingle();

  if (categoryError) {
    return { status: "error", message: categoryError.message };
  }
  if (!category) {
    return { status: "error", message: "La categoría no pertenece a este hogar." };
  }

  const { data: existingBudget, error: existingBudgetError } = await context.supabase
    .from("budgets")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("category_id", categoryId)
    .eq("currency_code", context.currencyCode)
    .eq("period_start", period.periodStart)
    .maybeSingle();

  if (existingBudgetError) {
    return { status: "error", message: existingBudgetError.message };
  }

  const result = existingBudget
    ? await context.supabase
        .from("budgets")
        .update({
          amount_limit: amountLimit,
          period_end: period.periodEnd,
        })
        .eq("id", existingBudget.id)
    : await context.supabase.from("budgets").insert({
        workspace_id: workspaceId,
        category_id: categoryId,
        amount_limit: amountLimit,
        currency_code: context.currencyCode,
        period_start: period.periodStart,
        period_end: period.periodEnd,
      });

  if (result.error) {
    return { status: "error", message: result.error.message };
  }

  revalidatePath(`/workspaces/${workspaceId}/budgets`);
  return {
    status: "success",
    message: existingBudget ? "Presupuesto actualizado." : "Presupuesto guardado.",
  };
}

export async function createHouseholdExpense(
  workspaceId: string,
  _previousState: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await getWorkspaceContext(workspaceId, "transactions:create");
  if (context.status === "error") {
    return context;
  }

  const categoryId = String(formData.get("categoryId") ?? "");
  const responsibleMembershipId = String(formData.get("responsibleMembershipId") ?? "");
  const paidByMembershipId = String(formData.get("paidByMembershipId") ?? "");
  const occurredOn = String(formData.get("occurredOn") ?? "");
  const amount = parseAmount(String(formData.get("amount") ?? ""));
  const note = String(formData.get("note") ?? "").trim();

  if (!uuidPattern.test(categoryId)) {
    return { status: "error", message: "Selecciona una categoría de gasto válida." };
  }
  if (!uuidPattern.test(responsibleMembershipId) || !uuidPattern.test(paidByMembershipId)) {
    return { status: "error", message: "Selecciona quién es responsable y quién pagó." };
  }
  if (!isValidDate(occurredOn)) {
    return { status: "error", message: "Selecciona una fecha válida." };
  }
  if (amount === null) {
    return {
      status: "error",
      message: "El gasto debe ser mayor que cero y tener hasta dos decimales.",
    };
  }
  if (note.length > 500) {
    return { status: "error", message: "La descripción no puede superar 500 caracteres." };
  }

  const { error } = await context.supabase.from("transactions").insert({
    workspace_id: workspaceId,
    category_id: categoryId,
    created_by_membership_id: context.membershipId,
    responsible_membership_id: responsibleMembershipId,
    paid_by_membership_id: paidByMembershipId,
    direction: "expense",
    amount,
    currency_code: context.currencyCode,
    occurred_on: occurredOn,
    note: note || null,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath(`/workspaces/${workspaceId}/budgets`);
  revalidatePath(`/workspaces/${workspaceId}`);
  return { status: "success", message: "Gasto registrado." };
}

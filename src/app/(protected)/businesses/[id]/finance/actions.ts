"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type BusinessFinanceActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getBusinessContext(businessId: string, permissionCode: string) {
  if (!uuidPattern.test(businessId)) {
    return { status: "error" as const, message: "El identificador no es válido." };
  }

  const user = await requireUser();
  const supabase = await createClient();
  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("kind, default_currency")
    .eq("id", businessId)
    .maybeSingle();

  if (businessError) {
    return { status: "error" as const, message: businessError.message };
  }
  if (!business || business.kind !== "business") {
    return { status: "error" as const, message: "No se encontró el emprendimiento." };
  }

  const [permissionResult, membershipResult] = await Promise.all([
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: businessId,
      p_permission_code: permissionCode,
    }),
    supabase
      .from("workspace_memberships")
      .select("id")
      .eq("workspace_id", businessId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);
  if (permissionResult.error) {
    return { status: "error" as const, message: permissionResult.error.message };
  }
  if (membershipResult.error) {
    return { status: "error" as const, message: membershipResult.error.message };
  }
  if (!permissionResult.data || !membershipResult.data) {
    return { status: "error" as const, message: "No tienes permiso para esta acción." };
  }

  return {
    status: "success" as const,
    supabase,
    membershipId: membershipResult.data.id,
    currencyCode: business.default_currency,
  };
}

function parseAmount(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function parseMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) return null;
  const periodStart = `${match[1]}-${match[2]}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    periodStart,
    periodEnd: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function createBusinessCategory(
  businessId: string,
  _previousState: BusinessFinanceActionState,
  formData: FormData,
): Promise<BusinessFinanceActionState> {
  const context = await getBusinessContext(businessId, "categories:manage");
  if (context.status === "error") return context;

  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "");
  const parentCategoryId = String(formData.get("parentCategoryId") ?? "");

  if (!name || name.length > 80) {
    return { status: "error", message: "El nombre debe tener entre 1 y 80 caracteres." };
  }
  if (kind !== "income" && kind !== "expense") {
    return { status: "error", message: "Selecciona ingreso o gasto." };
  }
  if (parentCategoryId && !uuidPattern.test(parentCategoryId)) {
    return { status: "error", message: "La categoría principal no es válida." };
  }

  const { error } = await context.supabase.from("categories").insert({
    workspace_id: businessId,
    personal_account_id: null,
    parent_category_id: parentCategoryId || null,
    name,
    kind,
  });
  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath(`/businesses/${businessId}/finance`);
  return { status: "success", message: "Categoría creada." };
}

export async function saveBusinessTransaction(
  businessId: string,
  _previousState: BusinessFinanceActionState,
  formData: FormData,
): Promise<BusinessFinanceActionState> {
  const context = await getBusinessContext(businessId, "transactions:create");
  if (context.status === "error") return context;

  const categoryId = String(formData.get("categoryId") ?? "");
  const direction = String(formData.get("direction") ?? "");
  const occurredOn = String(formData.get("occurredOn") ?? "");
  const amount = parseAmount(String(formData.get("amount") ?? ""));
  const note = String(formData.get("note") ?? "").trim();

  if (!uuidPattern.test(categoryId)) {
    return { status: "error", message: "Selecciona una categoría válida." };
  }
  if (direction !== "income" && direction !== "expense") {
    return { status: "error", message: "Selecciona ingreso o gasto." };
  }
  if (!isValidDate(occurredOn)) {
    return { status: "error", message: "Selecciona una fecha válida." };
  }
  if (amount === null) {
    return { status: "error", message: "El monto debe ser mayor que cero." };
  }
  if (note.length > 500) {
    return { status: "error", message: "La descripción no puede superar 500 caracteres." };
  }

  const { data: category, error: categoryError } = await context.supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("workspace_id", businessId)
    .eq("kind", direction)
    .maybeSingle();
  if (categoryError) return { status: "error", message: categoryError.message };
  if (!category) return { status: "error", message: "La categoría no coincide con el negocio." };

  const { error } = await context.supabase.from("transactions").insert({
    workspace_id: businessId,
    personal_account_id: null,
    financial_account_id: null,
    category_id: categoryId,
    created_by_membership_id: context.membershipId,
    direction,
    amount,
    currency_code: context.currencyCode,
    occurred_on: occurredOn,
    note: note || null,
    status: "active",
  });
  if (error) return { status: "error", message: error.message };

  revalidatePath(`/businesses/${businessId}/finance`);
  revalidatePath(`/businesses/${businessId}`);
  return { status: "success", message: "Movimiento registrado." };
}

export async function saveBusinessBudget(
  businessId: string,
  _previousState: BusinessFinanceActionState,
  formData: FormData,
): Promise<BusinessFinanceActionState> {
  const context = await getBusinessContext(businessId, "budgets:manage");
  if (context.status === "error") return context;

  const categoryId = String(formData.get("categoryId") ?? "");
  const month = String(formData.get("month") ?? "");
  const amountLimit = parseAmount(String(formData.get("amountLimit") ?? ""));
  const period = parseMonth(month);

  if (!uuidPattern.test(categoryId)) {
    return { status: "error", message: "Selecciona una categoría válida." };
  }
  if (!period) return { status: "error", message: "Selecciona un mes válido." };
  if (amountLimit === null) {
    return { status: "error", message: "El límite debe ser mayor que cero." };
  }

  const { data: existing, error: existingError } = await context.supabase
    .from("budgets")
    .select("id")
    .eq("workspace_id", businessId)
    .eq("category_id", categoryId)
    .eq("currency_code", context.currencyCode)
    .eq("period_start", period.periodStart)
    .maybeSingle();
  if (existingError) return { status: "error", message: existingError.message };

  const result = existing
    ? await context.supabase
        .from("budgets")
        .update({ amount_limit: amountLimit, period_end: period.periodEnd })
        .eq("id", existing.id)
    : await context.supabase.from("budgets").insert({
        workspace_id: businessId,
        personal_account_id: null,
        category_id: categoryId,
        amount_limit: amountLimit,
        currency_code: context.currencyCode,
        period_start: period.periodStart,
        period_end: period.periodEnd,
      });
  if (result.error) return { status: "error", message: result.error.message };

  revalidatePath(`/businesses/${businessId}/finance`);
  return { status: "success", message: existing ? "Presupuesto actualizado." : "Presupuesto guardado." };
}

"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { calculateWalletBalance } from "@/lib/finance-validation";

export type PersonalFinanceActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getPersonalContext() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: account, error } = await supabase
    .from("personal_accounts")
    .select("id, default_currency")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return { status: "error" as const, message: error.message };
  }
  if (!account) {
    return {
      status: "error" as const,
      message: "No se encontró tu cuenta personal.",
    };
  }

  return {
    status: "success" as const,
    supabase,
    accountId: account.id,
    defaultCurrency: account.default_currency,
  };
}

function parseAmount(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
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
  return {
    periodStart,
    periodEnd: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function createFinancialAccount(
  _previousState: PersonalFinanceActionState,
  formData: FormData,
): Promise<PersonalFinanceActionState> {
  const context = await getPersonalContext();
  if (context.status === "error") {
    return context;
  }

  const name = String(formData.get("name") ?? "").trim();
  const currencyCode = String(formData.get("currencyCode") ?? "");
  const openingBalance = parseAmount(String(formData.get("openingBalance") ?? "0"));

  if (!name || name.length > 80) {
    return { status: "error", message: "El nombre debe tener entre 1 y 80 caracteres." };
  }
  if (currencyCode !== "COP" && currencyCode !== "USD") {
    return { status: "error", message: "Selecciona COP o USD." };
  }
  if (openingBalance === null) {
    return { status: "error", message: "El saldo inicial no es válido." };
  }

  const { error } = await context.supabase.from("financial_accounts").insert({
    personal_account_id: context.accountId,
    name,
    opening_balance: openingBalance,
    currency_code: currencyCode,
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "Ya existe una billetera con ese nombre."
          : error.message,
    };
  }

  revalidatePath("/personal/finance");
  return { status: "success", message: "Billetera creada." };
}

export async function createPersonalCategory(
  _previousState: PersonalFinanceActionState,
  formData: FormData,
): Promise<PersonalFinanceActionState> {
  const context = await getPersonalContext();
  if (context.status === "error") {
    return context;
  }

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
    personal_account_id: context.accountId,
    workspace_id: null,
    name,
    kind,
    parent_category_id: parentCategoryId || null,
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "Ya existe una categoría personal con ese nombre."
          : error.message,
    };
  }

  revalidatePath("/personal/finance");
  return { status: "success", message: "Categoría creada." };
}

export async function savePersonalTransaction(
  _previousState: PersonalFinanceActionState,
  formData: FormData,
): Promise<PersonalFinanceActionState> {
  const context = await getPersonalContext();
  if (context.status === "error") {
    return context;
  }

  const direction = String(formData.get("direction") ?? "");
  const accountId = String(formData.get("accountId") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "");
  const occurredOn = String(formData.get("occurredOn") ?? "");
  const amount = parseAmount(String(formData.get("amount") ?? ""));
  const note = String(formData.get("note") ?? "").trim();

  if (direction !== "income" && direction !== "expense") {
    return { status: "error", message: "Selecciona ingreso o gasto." };
  }
  if (!uuidPattern.test(accountId) || !uuidPattern.test(categoryId)) {
    return { status: "error", message: "Selecciona una billetera y categoría válidas." };
  }
  if (!isValidDate(occurredOn)) {
    return { status: "error", message: "Selecciona una fecha válida." };
  }
  if (amount === null || amount <= 0) {
    return { status: "error", message: "El monto debe ser mayor que cero." };
  }
  if (note.length > 500) {
    return { status: "error", message: "La descripción no puede superar 500 caracteres." };
  }

  const [{ data: account, error: accountError }, { data: category, error: categoryError }] =
    await Promise.all([
      context.supabase
        .from("financial_accounts")
        .select("id, currency_code")
        .eq("id", accountId)
        .eq("personal_account_id", context.accountId)
        .maybeSingle(),
      context.supabase
        .from("categories")
        .select("id, kind")
        .eq("id", categoryId)
        .eq("personal_account_id", context.accountId)
        .is("workspace_id", null)
        .maybeSingle(),
    ]);

  if (accountError) {
    return { status: "error", message: accountError.message };
  }
  if (categoryError) {
    return { status: "error", message: categoryError.message };
  }
  if (!account) {
    return { status: "error", message: "La billetera no pertenece a tu cuenta personal." };
  }
  if (!category || category.kind !== direction) {
    return { status: "error", message: "La categoría no coincide con el tipo de movimiento." };
  }
  if (direction === "expense") {
    const { data: wallet, error: walletError } = await context.supabase
      .from("financial_accounts")
      .select("opening_balance")
      .eq("id", accountId)
      .eq("personal_account_id", context.accountId)
      .maybeSingle();
    if (walletError) {
      return { status: "error", message: walletError.message };
    }
    const { data: walletTransactions, error: walletTransactionsError } =
      await context.supabase
        .from("transactions")
        .select("direction, amount")
        .eq("personal_account_id", context.accountId)
        .eq("financial_account_id", accountId)
        .eq("status", "active");
    if (walletTransactionsError) {
      return { status: "error", message: walletTransactionsError.message };
    }
    const available = calculateWalletBalance(
      wallet?.opening_balance ?? 0,
      (walletTransactions ?? []).map((transaction) => ({
        direction: transaction.direction as "income" | "expense",
        amount: transaction.amount,
      })),
    );
    if (amount > available) {
      return {
        status: "error",
        message: `Saldo disponible insuficiente. Disponible: ${available.toFixed(2)} ${account.currency_code}.`,
      };
    }
  }

  const { error } = await context.supabase.from("transactions").insert({
    personal_account_id: context.accountId,
    workspace_id: null,
    financial_account_id: accountId,
    category_id: categoryId,
    direction,
    amount,
    currency_code: account.currency_code,
    occurred_on: occurredOn,
    note: note || null,
    status: "active",
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/personal/finance");
  revalidatePath("/");
  return { status: "success", message: "Movimiento registrado." };
}

export async function savePersonalBudget(
  _previousState: PersonalFinanceActionState,
  formData: FormData,
): Promise<PersonalFinanceActionState> {
  const context = await getPersonalContext();
  if (context.status === "error") {
    return context;
  }

  const categoryId = String(formData.get("categoryId") ?? "");
  const currencyCode = String(formData.get("currencyCode") ?? "");
  const month = String(formData.get("month") ?? "");
  const amountLimit = parseAmount(String(formData.get("amountLimit") ?? ""));
  const period = parseMonth(month);

  if (!uuidPattern.test(categoryId)) {
    return { status: "error", message: "Selecciona una categoría válida." };
  }
  if (currencyCode !== "COP" && currencyCode !== "USD") {
    return { status: "error", message: "Selecciona COP o USD." };
  }
  if (!period) {
    return { status: "error", message: "Selecciona un mes válido." };
  }
  if (amountLimit === null || amountLimit <= 0) {
    return { status: "error", message: "El límite debe ser mayor que cero." };
  }

  const { data: category, error: categoryError } = await context.supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("personal_account_id", context.accountId)
    .eq("kind", "expense")
    .is("workspace_id", null)
    .maybeSingle();

  if (categoryError) {
    return { status: "error", message: categoryError.message };
  }
  if (!category) {
    return { status: "error", message: "La categoría no pertenece a tu cuenta personal." };
  }

  const { data: existing, error: existingError } = await context.supabase
    .from("budgets")
    .select("id")
    .eq("personal_account_id", context.accountId)
    .is("workspace_id", null)
    .eq("category_id", categoryId)
    .eq("currency_code", currencyCode)
    .eq("period_start", period.periodStart)
    .maybeSingle();

  if (existingError) {
    return { status: "error", message: existingError.message };
  }

  const result = existing
    ? await context.supabase
        .from("budgets")
        .update({
          amount_limit: amountLimit,
          period_end: period.periodEnd,
        })
        .eq("id", existing.id)
    : await context.supabase.from("budgets").insert({
        personal_account_id: context.accountId,
        workspace_id: null,
        category_id: categoryId,
        amount_limit: amountLimit,
        currency_code: currencyCode,
        period_start: period.periodStart,
        period_end: period.periodEnd,
      });

  if (result.error) {
    return { status: "error", message: result.error.message };
  }

  revalidatePath("/personal/finance");
  return {
    status: "success",
    message: existing ? "Presupuesto actualizado." : "Presupuesto guardado.",
  };
}

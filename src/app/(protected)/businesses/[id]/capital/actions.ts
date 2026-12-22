"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ProfitWithdrawalActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseAmount(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export async function withdrawBusinessProfit(
  businessId: string,
  _previousState: ProfitWithdrawalActionState,
  formData: FormData,
): Promise<ProfitWithdrawalActionState> {
  await requireUser();
  const supabase = await createClient();
  const walletId = String(formData.get("walletId") ?? "");
  const occurredOn = String(formData.get("occurredOn") ?? "");
  const amount = parseAmount(String(formData.get("amount") ?? ""));
  const note = String(formData.get("note") ?? "").trim();

  if (!uuidPattern.test(businessId) || !uuidPattern.test(walletId)) {
    return { status: "error", message: "Selecciona un destino válido." };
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

  const { data, error } = await supabase.rpc("withdraw_business_profit", {
    p_business_id: businessId,
    p_personal_financial_account_id: walletId,
    p_amount: amount,
    p_occurred_on: occurredOn,
    p_note: note || null,
  });
  if (error) return { status: "error", message: error.message };
  if (!data) return { status: "error", message: "No se pudo registrar el retiro." };

  revalidatePath(`/businesses/${businessId}/capital`);
  revalidatePath(`/businesses/${businessId}/finance`);
  revalidatePath("/personal/investments");
  revalidatePath("/personal/finance");
  return { status: "success", message: "Retiro registrado en el negocio y tu billetera." };
}

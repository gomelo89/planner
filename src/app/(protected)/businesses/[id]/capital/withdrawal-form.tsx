"use client";
import { useToastActionState } from "@/components/toast-provider";

import {
  withdrawBusinessProfit,
  type ProfitWithdrawalActionState,
} from "./actions";

const initialState: ProfitWithdrawalActionState = { status: "idle", message: "" };

export function WithdrawalForm({
  businessId,
  wallets,
  today,
  currency,
  availableProfit,
}: {
  businessId: string;
  wallets: { id: string; name: string; currency: string }[];
  today: string;
  currency: string;
  availableProfit: number;
}) {
  const action = withdrawBusinessProfit.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);
  const formattedAvailable = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(availableProfit);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <p className="rounded-xl bg-[#eff4ef] px-4 py-3 text-sm text-[#405247]">
        Utilidades disponibles calculadas: <strong>{formattedAvailable}</strong>
      </p>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Billetera personal destino</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
          name="walletId"
          required
        >
          <option value="">Selecciona una billetera</option>
          {wallets.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name} · {wallet.currency}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Monto ({currency})</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            max={availableProfit > 0 ? availableProfit : undefined}
            min="0.01"
            name="amount"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Fecha</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            defaultValue={today}
            name="occurredOn"
            required
            type="date"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Descripción (opcional)</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
          maxLength={500}
          name="note"
          placeholder="Retiro mensual..."
        />
      </label>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
        >
          {state.message}
        </p>
      )}
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
        disabled={isPending || wallets.length === 0 || availableProfit <= 0}
        type="submit"
      >
        {isPending ? "Registrando..." : "Retirar utilidades"}
      </button>
    </form>
  );
}

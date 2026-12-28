"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { withdrawBusinessProfit, type ProfitWithdrawalActionState } from "./actions";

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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Retiro registrado",
  });
  const formattedAvailable = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(availableProfit);

  return (
    <form action={formAction} className="p-form">
      <p className="p-note">
        Utilidades disponibles: <strong>{formattedAvailable}</strong>
      </p>
      <label className="p-field">
        <span>Billetera personal destino</span>
        <select name="walletId" required disabled={wallets.length === 0}>
          <option value="">Selecciona billetera</option>
          {wallets.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.name} · {wallet.currency}
            </option>
          ))}
        </select>
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Monto ({currency})</span>
          <input
            max={availableProfit > 0 ? availableProfit : undefined}
            min="0.01"
            name="amount"
            placeholder="0.00"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label className="p-field">
          <span>Fecha</span>
          <input defaultValue={today} name="occurredOn" required type="date" />
        </label>
      </div>
      <label className="p-field">
        <span>Nota (opcional)</span>
        <input maxLength={500} name="note" placeholder="Retiro mensual..." />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Retirar utilidades"
        pendingLabel="Registrando..."
        disabled={wallets.length === 0 || availableProfit <= 0}
      />
    </form>
  );
}

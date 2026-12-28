"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { investInBusiness, type CapitalActionState } from "./actions";

const initialState: CapitalActionState = { status: "idle", message: "" };

export function InvestmentForm({
  wallets,
  businesses,
  today,
}: {
  wallets: { id: string; name: string; currency: string }[];
  businesses: { id: string; name: string; currency: string }[];
  today: string;
}) {
  const [state, formAction, isPending] = useToastActionState(investInBusiness, initialState, {
    successTitle: "Aporte registrado",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Emprendimiento</span>
          <select name="businessId" required disabled={businesses.length === 0}>
            <option value="">Selecciona negocio</option>
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name} · {business.currency}
              </option>
            ))}
          </select>
        </label>
        <label className="p-field">
          <span>Billetera origen</span>
          <select name="walletId" required disabled={wallets.length === 0}>
            <option value="">Selecciona billetera</option>
            {wallets.map((wallet) => (
              <option key={wallet.id} value={wallet.id}>
                {wallet.name} · {wallet.currency}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="p-field-row">
        <label className="p-field">
          <span>Monto</span>
          <input min="0.01" name="amount" placeholder="0.00" required step="0.01" type="number" />
        </label>
        <label className="p-field">
          <span>Fecha</span>
          <input defaultValue={today} name="occurredOn" required type="date" />
        </label>
      </div>
      <label className="p-field">
        <span>Descripción (opcional)</span>
        <input maxLength={500} name="note" placeholder="Aporte inicial, equipo..." />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Invertir capital"
        pendingLabel="Registrando..."
        disabled={wallets.length === 0 || businesses.length === 0}
      />
    </form>
  );
}

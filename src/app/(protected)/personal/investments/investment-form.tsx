"use client";
import { useToastActionState } from "@/components/toast-provider";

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
  const [state, formAction, isPending] = useToastActionState(investInBusiness, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Emprendimiento</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            name="businessId"
            required
          >
            <option value="">Selecciona un emprendimiento</option>
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name} · {business.currency}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Billetera origen</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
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
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Monto</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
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
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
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
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
          maxLength={500}
          name="note"
          placeholder="Aporte inicial, compra de equipo..."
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
        disabled={isPending || wallets.length === 0 || businesses.length === 0}
        type="submit"
      >
        {isPending ? "Registrando..." : "Invertir capital"}
      </button>
    </form>
  );
}

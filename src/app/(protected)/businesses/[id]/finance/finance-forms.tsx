"use client";
import { useToastActionState } from "@/components/toast-provider";

import { useState } from "react";
import {
  createBusinessCategory,
  saveBusinessBudget,
  saveBusinessTransaction,
  type BusinessFinanceActionState,
} from "./actions";

const initialState: BusinessFinanceActionState = { status: "idle", message: "" };

function ActionMessage({ state }: { state: BusinessFinanceActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={`text-sm ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
    >
      {state.message}
    </p>
  );
}

export function BusinessCategoryForm({
  businessId,
}: {
  businessId: string;
}) {
  const action = createBusinessCategory.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
          maxLength={80}
          name="name"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Tipo</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
          defaultValue="expense"
          name="kind"
        >
          <option value="expense">Gasto</option>
          <option value="income">Ingreso</option>
        </select>
      </label>
      <ActionMessage state={state} />
      <button
        className="rounded-xl border border-[#cbd9cb] px-4 py-3 text-sm font-semibold text-[#214b37] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando..." : "Crear categoría"}
      </button>
    </form>
  );
}

export function BusinessTransactionForm({
  businessId,
  incomeCategories,
  expenseCategories,
  today,
  currency,
}: {
  businessId: string;
  incomeCategories: { id: string; label: string }[];
  expenseCategories: { id: string; label: string }[];
  today: string;
  currency: string;
}) {
  const action = saveBusinessTransaction.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  const categories = direction === "income" ? incomeCategories : expenseCategories;

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Tipo</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            name="direction"
            value={direction}
            onChange={(event) => setDirection(event.target.value as "income" | "expense")}
          >
            <option value="expense">Gasto</option>
            <option value="income">Ingreso</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Categoría</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            name="categoryId"
            required
          >
            <option value="">Selecciona una categoría</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Monto ({currency})</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            min="0.01"
            name="amount"
            required
            step="0.01"
            type="number"
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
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
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Descripción</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            maxLength={500}
            name="note"
          />
        </label>
      </div>
      <ActionMessage state={state} />
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Registrando..." : "Registrar movimiento"}
      </button>
    </form>
  );
}

export function BusinessBudgetForm({
  businessId,
  expenseCategories,
  month,
  currency,
}: {
  businessId: string;
  expenseCategories: { id: string; label: string }[];
  month: string;
  currency: string;
}) {
  const action = saveBusinessBudget.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Categoría</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
          name="categoryId"
          required
        >
          <option value="">Selecciona una categoría</option>
          {expenseCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Mes</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            defaultValue={month}
            name="month"
            required
            type="month"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Límite ({currency})</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] px-3.5 py-3 text-sm"
            min="0.01"
            name="amountLimit"
            required
            step="0.01"
            type="number"
          />
        </label>
      </div>
      <ActionMessage state={state} />
      <button
        className="rounded-xl border border-[#cbd9cb] px-4 py-3 text-sm font-semibold text-[#214b37] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Guardando..." : "Guardar presupuesto"}
      </button>
    </form>
  );
}

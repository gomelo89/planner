"use client";
import { useToastActionState } from "@/components/toast-provider";

import { useState } from "react";
import {
  createFinancialAccount,
  createPersonalCategory,
  savePersonalBudget,
  savePersonalTransaction,
  type PersonalFinanceActionState,
} from "./actions";

const initialState: PersonalFinanceActionState = {
  status: "idle",
  message: "",
};

const fieldClassName = "";

function ActionMessage({ state }: { state: PersonalFinanceActionState }) {
  if (!state.message) {
    return null;
  }
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={`text-sm ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
    >
      {state.message}
    </p>
  );
}

export function FinancialAccountForm() {
  const [state, formAction, isPending] = useToastActionState(
    createFinancialAccount,
    initialState,
  );

  return (
    <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-[1fr_130px_150px_auto] sm:items-end">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre</span>
        <input
          className={fieldClassName}
          maxLength={80}
          name="name"
          placeholder="Banco, efectivo..."
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Moneda</span>
        <select className={fieldClassName} defaultValue="COP" name="currencyCode">
          <option value="COP">COP</option>
          <option value="USD">USD</option>
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Saldo inicial</span>
        <input
          className={fieldClassName}
          defaultValue="0"
          min="0"
          name="openingBalance"
          step="0.01"
          type="number"
        />
      </label>
      <button
        className="rounded-xl bg-[#193f30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando..." : "Crear"}
      </button>
      <div className="sm:col-span-4">
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function PersonalCategoryForm({
  roots,
}: {
  roots: { id: string; name: string; kind: string }[];
}) {
  const [state, formAction, isPending] = useToastActionState(
    createPersonalCategory,
    initialState,
  );

  return (
    <form action={formAction} className="planner-form">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre</span>
        <input
          className={fieldClassName}
          maxLength={80}
          name="name"
          placeholder="Alimentación"
          required
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Tipo</span>
          <select className={fieldClassName} defaultValue="expense" name="kind">
            <option value="expense">Gasto</option>
            <option value="income">Ingreso</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Categoría principal</span>
          <select className={fieldClassName} defaultValue="" name="parentCategoryId">
            <option value="">Crear como principal</option>
            {roots.map((root) => (
              <option key={root.id} value={root.id}>
                {root.name} · {root.kind === "expense" ? "Gasto" : "Ingreso"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ActionMessage state={state} />
      <button
        className="rounded-xl border border-[#cbd9cb] px-4 py-3 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando..." : "Crear categoría"}
      </button>
    </form>
  );
}

export function PersonalTransactionForm({
  accounts,
  incomeCategories,
  expenseCategories,
  today,
}: {
  accounts: { id: string; name: string; currencyCode: string }[];
  incomeCategories: { id: string; label: string }[];
  expenseCategories: { id: string; label: string }[];
  today: string;
}) {
  const [state, formAction, isPending] = useToastActionState(
    savePersonalTransaction,
    initialState,
  );
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  const directionCategories =
    direction === "income" ? incomeCategories : expenseCategories;

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Tipo</span>
          <select
            className={fieldClassName}
            name="direction"
            value={direction}
            onChange={(event) =>
              setDirection(event.target.value as "income" | "expense")
            }
          >
            <option value="expense">Gasto</option>
            <option value="income">Ingreso</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Fecha</span>
          <input
            className={fieldClassName}
            defaultValue={today}
            name="occurredOn"
            required
            type="date"
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Billetera</span>
          <select className={fieldClassName} name="accountId" required>
            <option value="">Selecciona una billetera</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currencyCode}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">
            Categoría de {direction === "income" ? "ingreso" : "gasto"}
          </span>
          <select
            className={fieldClassName}
            name="categoryId"
            required
            disabled={directionCategories.length === 0}
          >
            <option value="">
              {directionCategories.length > 0
                ? "Selecciona una categoría"
                : `No hay categorías de ${direction === "income" ? "ingreso" : "gasto"}`}
            </option>
            {directionCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
          {directionCategories.length === 0 && (
            <small className="mt-2 block text-xs leading-5 text-amber-800">
              Primero crea una categoría de {direction === "income" ? "ingreso" : "gasto"}
              con el botón «Categoría» de Mis finanzas. Cada movimiento debe pertenecer a una categoría.
            </small>
          )}
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Monto</span>
          <input
            className={fieldClassName}
            min="0.01"
            name="amount"
            required
            step="0.01"
            type="number"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Descripción (opcional)</span>
        <input
          className={fieldClassName}
          maxLength={500}
          name="note"
          placeholder="Ejemplo: supermercado"
        />
      </label>
      <ActionMessage state={state} />
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
        disabled={isPending || accounts.length === 0 || directionCategories.length === 0}
        type="submit"
      >
        {isPending ? "Registrando..." : "Registrar movimiento"}
      </button>
    </form>
  );
}

export function PersonalBudgetForm({
  expenseCategories,
  month,
}: {
  expenseCategories: { id: string; label: string }[];
  month: string;
}) {
  const [state, formAction, isPending] = useToastActionState(savePersonalBudget, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Categoría</span>
          <select className={fieldClassName} name="categoryId" required>
            <option value="">Selecciona una categoría</option>
            {expenseCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Moneda</span>
          <select className={fieldClassName} defaultValue="COP" name="currencyCode">
            <option value="COP">COP</option>
            <option value="USD">USD</option>
          </select>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Mes</span>
          <input
            className={fieldClassName}
            defaultValue={month}
            name="month"
            required
            type="month"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Límite</span>
          <input
            className={fieldClassName}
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
        className="rounded-xl border border-[#cbd9cb] px-4 py-3 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
        disabled={isPending || expenseCategories.length === 0}
        type="submit"
      >
        {isPending ? "Guardando..." : "Guardar presupuesto"}
      </button>
    </form>
  );
}

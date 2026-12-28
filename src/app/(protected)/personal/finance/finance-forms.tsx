"use client";

import { useState } from "react";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError, SegmentedChoice } from "@/components/form-controls";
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

export function FinancialAccountForm() {
  const [state, formAction, isPending] = useToastActionState(
    createFinancialAccount,
    initialState,
    { successTitle: "Billetera creada" },
  );

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Nombre</span>
        <input maxLength={80} name="name" placeholder="Ej. Bancolombia, Efectivo..." required autoFocus />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Moneda</span>
          <select defaultValue="COP" name="currencyCode">
            <option value="COP">COP — Peso colombiano</option>
            <option value="USD">USD — Dólar</option>
          </select>
        </label>
        <label className="p-field">
          <span>Saldo inicial</span>
          <input defaultValue="0" min="0" name="openingBalance" step="0.01" type="number" />
        </label>
      </div>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear billetera" pendingLabel="Creando..." />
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
    { successTitle: "Categoría creada" },
  );
  const [kind, setKind] = useState<"expense" | "income">("expense");

  return (
    <form action={formAction} className="p-form">
      <div className="p-field">
        <span>Tipo</span>
        <input type="hidden" name="kind" value={kind} />
        <SegmentedChoice
          ariaLabel="Tipo de categoría"
          options={[
            { value: "expense", label: "Gasto", toneClass: "is-expense" },
            { value: "income", label: "Ingreso", toneClass: "is-income" },
          ]}
          value={kind}
          onChange={setKind}
        />
      </div>
      <label className="p-field">
        <span>Nombre</span>
        <input maxLength={80} name="name" placeholder="Ej. Alimentación, Salario..." required autoFocus />
      </label>
      <label className="p-field">
        <span>Categoría principal (opcional)</span>
        <select defaultValue="" name="parentCategoryId">
          <option value="">Crear como principal</option>
          {roots
            .filter((root) => root.kind === kind)
            .map((root) => (
              <option key={root.id} value={root.id}>
                {root.name}
              </option>
            ))}
        </select>
      </label>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear categoría" pendingLabel="Creando..." />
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
    { successTitle: "Movimiento registrado" },
  );
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  const directionCategories =
    direction === "income" ? incomeCategories : expenseCategories;

  return (
    <form action={formAction} className="p-form">
      <div className="p-field">
        <span>Tipo de movimiento</span>
        <input type="hidden" name="direction" value={direction} />
        <SegmentedChoice
          ariaLabel="Tipo de movimiento"
          options={[
            { value: "expense", label: "Gasto", toneClass: "is-expense" },
            { value: "income", label: "Ingreso", toneClass: "is-income" },
          ]}
          value={direction}
          onChange={setDirection}
        />
      </div>
      <div className="p-field-row">
        <label className="p-field">
          <span>Monto</span>
          <input min="0.01" name="amount" placeholder="0.00" required step="0.01" type="number" autoFocus />
        </label>
        <label className="p-field">
          <span>Fecha</span>
          <input defaultValue={today} name="occurredOn" required type="date" />
        </label>
      </div>
      <div className="p-field-row">
        <label className="p-field">
          <span>Billetera</span>
          <select name="accountId" required disabled={accounts.length === 0}>
            <option value="">
              {accounts.length > 0 ? "Selecciona billetera" : "Crea una billetera primero"}
            </option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currencyCode}
              </option>
            ))}
          </select>
        </label>
        <label className="p-field">
          <span>Categoría</span>
          <select name="categoryId" required disabled={directionCategories.length === 0}>
            <option value="">
              {directionCategories.length > 0
                ? "Selecciona categoría"
                : `Sin categorías de ${direction === "income" ? "ingreso" : "gasto"}`}
            </option>
            {directionCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {directionCategories.length === 0 && (
        <p className="p-hint warn">
          Crea una categoría de {direction === "income" ? "ingreso" : "gasto"} primero usando el
          botón «Categoría».
        </p>
      )}
      <label className="p-field">
        <span>Nota (opcional)</span>
        <input maxLength={500} name="note" placeholder="Ej. Supermercado del mes" />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Registrar"
        pendingLabel="Registrando..."
        disabled={accounts.length === 0 || directionCategories.length === 0}
      />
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
  const [state, formAction, isPending] = useToastActionState(
    savePersonalBudget,
    initialState,
    { successTitle: "Presupuesto guardado" },
  );

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Categoría de gasto</span>
        <select name="categoryId" required disabled={expenseCategories.length === 0}>
          <option value="">
            {expenseCategories.length > 0
              ? "Selecciona categoría"
              : "Crea una categoría de gasto primero"}
          </option>
          {expenseCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Límite mensual</span>
          <input min="0.01" name="amountLimit" placeholder="0.00" required step="0.01" type="number" />
        </label>
        <label className="p-field">
          <span>Moneda</span>
          <select defaultValue="COP" name="currencyCode">
            <option value="COP">COP</option>
            <option value="USD">USD</option>
          </select>
        </label>
      </div>
      <label className="p-field">
        <span>Mes</span>
        <input defaultValue={month} name="month" required type="month" />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Guardar presupuesto"
        disabled={expenseCategories.length === 0}
      />
    </form>
  );
}

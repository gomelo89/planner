"use client";

import { useState } from "react";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError, SegmentedChoice } from "@/components/form-controls";
import {
  createBusinessCategory,
  saveBusinessBudget,
  saveBusinessTransaction,
  type BusinessFinanceActionState,
} from "./actions";

const initialState: BusinessFinanceActionState = { status: "idle", message: "" };

export function BusinessCategoryForm({ businessId }: { businessId: string }) {
  const action = createBusinessCategory.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Categoría creada",
  });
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
        <input maxLength={80} name="name" placeholder="Ej. Insumos, Ventas..." required autoFocus />
      </label>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear categoría" pendingLabel="Creando..." />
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Movimiento registrado",
  });
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  const categories = direction === "income" ? incomeCategories : expenseCategories;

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
          <span>Monto ({currency})</span>
          <input min="0.01" name="amount" placeholder="0.00" required step="0.01" type="number" autoFocus />
        </label>
        <label className="p-field">
          <span>Fecha</span>
          <input defaultValue={today} name="occurredOn" required type="date" />
        </label>
      </div>
      <label className="p-field">
        <span>Categoría</span>
        <select name="categoryId" required disabled={categories.length === 0}>
          <option value="">
            {categories.length > 0
              ? "Selecciona categoría"
              : `Sin categorías de ${direction === "income" ? "ingreso" : "gasto"}`}
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <label className="p-field">
        <span>Descripción (opcional)</span>
        <input maxLength={500} name="note" placeholder="Ej. Venta mostrador" />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Registrar"
        pendingLabel="Registrando..."
        disabled={categories.length === 0}
      />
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Presupuesto guardado",
  });

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Categoría</span>
        <select name="categoryId" required disabled={expenseCategories.length === 0}>
          <option value="">Selecciona categoría</option>
          {expenseCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Mes</span>
          <input defaultValue={month} name="month" required type="month" />
        </label>
        <label className="p-field">
          <span>Límite ({currency})</span>
          <input min="0.01" name="amountLimit" placeholder="0.00" required step="0.01" type="number" />
        </label>
      </div>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Guardar presupuesto"
        disabled={expenseCategories.length === 0}
      />
    </form>
  );
}

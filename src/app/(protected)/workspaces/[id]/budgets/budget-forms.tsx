"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import {
  createExpenseCategory,
  createHouseholdExpense,
  saveMonthlyBudget,
  type BudgetActionState,
} from "./actions";

const initialState: BudgetActionState = {
  status: "idle",
  message: "",
};

type CategoryOption = { id: string; label: string };
type MemberOption = { id: string; label: string };

export function ExpenseCategoryForm({
  workspaceId,
  rootCategories,
}: {
  workspaceId: string;
  rootCategories: CategoryOption[];
}) {
  const action = createExpenseCategory.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Categoría creada",
  });

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Nombre</span>
        <input maxLength={80} name="name" placeholder="Ej. Mercado, Servicios..." required autoFocus />
      </label>
      <label className="p-field">
        <span>Categoría principal (opcional)</span>
        <select name="parentCategoryId" defaultValue="">
          <option value="">Crear como principal</option>
          {rootCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Crear categoría" pendingLabel="Guardando..." />
    </form>
  );
}

export function MonthlyBudgetForm({
  workspaceId,
  categories,
  month,
  currencyCode,
}: {
  workspaceId: string;
  categories: CategoryOption[];
  month: string;
  currencyCode: string;
}) {
  const action = saveMonthlyBudget.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Presupuesto guardado",
  });

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Categoría</span>
        <select name="categoryId" required>
          <option value="">Selecciona categoría</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Límite ({currencyCode})</span>
          <input min="0.01" name="amountLimit" placeholder="0.00" required step="0.01" type="number" />
        </label>
        <label className="p-field">
          <span>Mes</span>
          <input defaultValue={month} name="month" required type="month" />
        </label>
      </div>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Guardar presupuesto"
        disabled={categories.length === 0}
      />
    </form>
  );
}

export function HouseholdExpenseForm({
  workspaceId,
  categories,
  members,
  today,
  currencyCode,
}: {
  workspaceId: string;
  categories: CategoryOption[];
  members: MemberOption[];
  today: string;
  currencyCode: string;
}) {
  const action = createHouseholdExpense.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Gasto registrado",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Monto ({currencyCode})</span>
          <input min="0.01" name="amount" placeholder="0.00" required step="0.01" type="number" autoFocus />
        </label>
        <label className="p-field">
          <span>Fecha</span>
          <input defaultValue={today} name="occurredOn" required type="date" />
        </label>
      </div>
      <label className="p-field">
        <span>Categoría</span>
        <select name="categoryId" required>
          <option value="">Selecciona categoría</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Responsable</span>
          <select name="responsibleMembershipId" required>
            <option value="">Selecciona persona</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
        <label className="p-field">
          <span>Quién pagó</span>
          <select name="paidByMembershipId" required>
            <option value="">Selecciona persona</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="p-field">
        <span>Nota (opcional)</span>
        <input maxLength={500} name="note" placeholder="Ej. Compra de mercado" />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Registrar gasto"
        pendingLabel="Registrando..."
        disabled={categories.length === 0 || members.length === 0}
      />
    </form>
  );
}

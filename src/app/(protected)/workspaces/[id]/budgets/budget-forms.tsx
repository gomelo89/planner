"use client";
import { useToastActionState } from "@/components/toast-provider";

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

type CategoryOption = {
  id: string;
  label: string;
};

type MemberOption = {
  id: string;
  label: string;
};

type CategoryFormProps = {
  workspaceId: string;
  rootCategories: CategoryOption[];
};

export function ExpenseCategoryForm({
  workspaceId,
  rootCategories,
}: CategoryFormProps) {
  const action = createExpenseCategory.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={80}
          name="name"
          placeholder="Carne"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Categoría principal</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="parentCategoryId"
          defaultValue=""
        >
          <option value="">Crear como categoría principal</option>
          {rootCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${
            state.status === "error" ? "text-red-700" : "text-[#214b37]"
          }`}
        >
          {state.message}
        </p>
      )}
      <button
        className="rounded-xl border border-[#cbd9cb] px-4 py-2.5 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Guardando..." : "Agregar categoría"}
      </button>
    </form>
  );
}

type BudgetFormProps = {
  workspaceId: string;
  categories: CategoryOption[];
  month: string;
  currencyCode: string;
};

export function MonthlyBudgetForm({
  workspaceId,
  categories,
  month,
  currencyCode,
}: BudgetFormProps) {
  const action = saveMonthlyBudget.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Categoría</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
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
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Monto máximo ({currencyCode})</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            min="0.01"
            name="amountLimit"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Mes</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            defaultValue={month}
            name="month"
            required
            type="month"
          />
        </label>
      </div>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${
            state.status === "error" ? "text-red-700" : "text-[#214b37]"
          }`}
        >
          {state.message}
        </p>
      )}
      <button
        className="rounded-xl border border-[#cbd9cb] px-4 py-2.5 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
        disabled={isPending || categories.length === 0}
        type="submit"
      >
        {isPending ? "Guardando..." : "Guardar presupuesto"}
      </button>
    </form>
  );
}

type ExpenseFormProps = {
  workspaceId: string;
  categories: CategoryOption[];
  members: MemberOption[];
  today: string;
  currencyCode: string;
};

export function HouseholdExpenseForm({
  workspaceId,
  categories,
  members,
  today,
  currencyCode,
}: ExpenseFormProps) {
  const action = createHouseholdExpense.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Monto ({currencyCode})</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            min="0.01"
            name="amount"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Fecha del gasto</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            defaultValue={today}
            name="occurredOn"
            required
            type="date"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Categoría</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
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
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Responsable del gasto</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            name="responsibleMembershipId"
            required
          >
            <option value="">Selecciona a la persona</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Quién pagó</span>
          <select
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            name="paidByMembershipId"
            required
          >
            <option value="">Selecciona a la persona</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Descripción (opcional)</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={500}
          name="note"
          placeholder="Por ejemplo, compra de carne"
        />
      </label>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${
            state.status === "error" ? "text-red-700" : "text-[#214b37]"
          }`}
        >
          {state.message}
        </p>
      )}
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24533d] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending || categories.length === 0 || members.length === 0}
        type="submit"
      >
        {isPending ? "Registrando..." : "Registrar gasto"}
      </button>
    </form>
  );
}

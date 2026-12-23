"use client";
import { useToastActionState } from "@/components/toast-provider";

import {
  finalizeMonthlyPurchase,
  addShoppingListItem,
  removeMealPlanEntry,
  removeShoppingListItem,
  saveMealPlanEntry,
  setShoppingItemPurchased,
  type FoodActionState,
} from "./actions";
import type { MealDbRecipe, MealIngredient, MealType } from "@/lib/themealdb";

const initialState: FoodActionState = {
  status: "idle",
  message: "",
};

const fieldClassName =
  "mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]";

function ActionMessage({ state }: { state: FoodActionState }) {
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

export function AddShoppingItemForm({
  workspaceId,
  month,
}: {
  workspaceId: string;
  month: string;
}) {
  const action = addShoppingListItem.bind(null, workspaceId, month);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px_140px_auto] sm:items-end">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Producto</span>
        <input
          className={fieldClassName}
          maxLength={100}
          name="name"
          placeholder="Arroz"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Cantidad</span>
        <input
          className={fieldClassName}
          defaultValue="1"
          min="0.01"
          name="quantity"
          required
          step="0.01"
          type="number"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Unidad</span>
        <input
          className={fieldClassName}
          defaultValue="unidad"
          maxLength={24}
          name="unit"
          required
        />
      </label>
      <button
        className="rounded-xl bg-[#193f30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Agregando..." : "Agregar"}
      </button>
      <div className="sm:col-span-4">
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function ShoppingListItemRow({
  workspaceId,
  item,
}: {
  workspaceId: string;
  item: {
    id: string;
    name: string;
    quantity: number | string;
    unit: string;
    is_purchased: boolean;
  };
}) {
  const toggleAction = setShoppingItemPurchased.bind(null, workspaceId, item.id);
  const [purchaseState, purchaseFormAction, purchasePending] = useToastActionState(
    toggleAction,
    initialState,
  );
  const deleteAction = removeShoppingListItem.bind(null, workspaceId, item.id);
  const [deleteState, deleteFormAction, deletePending] = useToastActionState(
    deleteAction,
    initialState,
  );

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p
          className={`text-sm font-medium ${
            item.is_purchased ? "text-[#758279] line-through" : "text-[#405247]"
          }`}
        >
          {item.name}
        </p>
        <p className="mt-1 text-xs text-[#7a877e]">
          {new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(
            Number(item.quantity),
          )}{" "}
          {item.unit}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form action={purchaseFormAction}>
          <input name="isPurchased" type="hidden" value={String(!item.is_purchased)} />
          <button
            className="rounded-lg border border-[#cbd9cb] px-3 py-2 text-xs font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
            disabled={purchasePending}
            type="submit"
          >
            {purchasePending
              ? "Guardando..."
              : item.is_purchased
                ? "Marcar pendiente"
                : "Marcar comprado"}
          </button>
        </form>
        <form action={deleteFormAction}>
          <button
            className="rounded-lg px-3 py-2 text-xs font-medium text-[#8a5148] hover:bg-[#fbf1ef] disabled:opacity-60"
            disabled={deletePending}
            type="submit"
          >
            {deletePending ? "Quitando..." : "Quitar"}
          </button>
        </form>
      </div>
      {(purchaseState.message || deleteState.message) && (
        <div className="w-full space-y-1">
          {purchaseState.message && <ActionMessage state={purchaseState} />}
          {deleteState.message && <ActionMessage state={deleteState} />}
        </div>
      )}
    </li>
  );
}

const mealLabels: Record<MealType, string> = {
  breakfast: "Desayuno",
  lunch: "Almuerzo",
  dinner: "Cena",
};

export function MealPlanForm({
  workspaceId,
  recipeId,
  recipe,
  month,
  defaultDate,
  defaultMealType,
  defaultServings,
}: {
  workspaceId: string;
  recipeId: string;
  recipe?: MealDbRecipe;
  month: string;
  defaultDate: string;
  defaultMealType: MealType;
  defaultServings: number;
}) {
  const action = saveMealPlanEntry.bind(null, workspaceId, recipeId, month);
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-4 border-t border-[#edf0ec] pt-4">
      {recipe?.provider === "gemini" && (
        <input name="generatedRecipe" type="hidden" value={JSON.stringify(recipe)} />
      )}
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end">
        <label className="block">
          <span className="text-xs font-medium text-[#68776d]">Fecha</span>
          <input
            className={fieldClassName}
            defaultValue={defaultDate}
            max={lastDay}
            min={`${month}-01`}
            name="plannedOn"
            required
            type="date"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#68776d]">Comida</span>
          <select className={fieldClassName} defaultValue={defaultMealType} name="mealType">
            {Object.entries(mealLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[#68776d]">Porciones</span>
          <input
            className={fieldClassName}
            defaultValue={defaultServings}
            max="20"
            min="1"
            name="servings"
            required
            type="number"
          />
        </label>
        <button
          className="rounded-xl bg-[#193f30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
          disabled={isPending}
          type="submit"
        >
          {isPending ? "Agregando..." : "Agregar al plan"}
        </button>
      </div>
      <div className="mt-3">
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function FinalizePurchaseForm({
  workspaceId,
  month,
  members,
  today,
  currency,
}: {
  workspaceId: string;
  month: string;
  members: { id: string; label: string }[];
  today: string;
  currency: string;
}) {
  const action = finalizeMonthlyPurchase.bind(null, workspaceId, month);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Total pagado ({currency})</span>
          <input
            className={fieldClassName}
            min="0.01"
            name="amount"
            required
            step="0.01"
            type="number"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Fecha de compra</span>
          <input
            className={fieldClassName}
            defaultValue={today}
            name="occurredOn"
            required
            type="date"
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Responsable del gasto</span>
          <select className={fieldClassName} name="responsibleMembershipId" required>
            <option value="">Selecciona una persona</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Quién pagó</span>
          <select className={fieldClassName} name="paidByMembershipId" required>
            <option value="">Selecciona una persona</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nota (opcional)</span>
        <input
          className={fieldClassName}
          maxLength={500}
          name="note"
          placeholder="Compra mensual de mercado"
        />
      </label>
      <ActionMessage state={state} />
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
        disabled={isPending || members.length === 0}
        type="submit"
      >
        {isPending ? "Registrando..." : "Finalizar compra y registrar gasto"}
      </button>
    </form>
  );
}

export function MealPlanEntryCard({
  workspaceId,
  entry,
}: {
  workspaceId: string;
  entry: {
    id: string;
    planned_on: string;
    meal_type: MealType;
    servings: number;
    recipe_provider: "themealdb" | "gemini";
    recipe_name: string;
    recipe_url: string;
    instructions: string | null;
    ingredients: MealIngredient[];
  };
}) {
  const action = removeMealPlanEntry.bind(null, workspaceId, entry.id);
  const [state, formAction, isPending] = useToastActionState(action, initialState);
  const dateLabel = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${entry.planned_on}T00:00:00.000Z`));

  return (
    <article className="rounded-xl border border-[#edf0ec] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[#758279]">
            {dateLabel} · {mealLabels[entry.meal_type]} · {entry.servings} porciones
          </p>
          <h3 className="mt-1 font-semibold text-[#304539]">{entry.recipe_name}</h3>
          <a
            className="mt-2 inline-flex text-sm font-medium text-[#477052] hover:underline"
            href={entry.recipe_url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {entry.recipe_provider === "gemini" ? "Acerca de Gemini ↗" : "Ver receta original ↗"}
          </a>
        </div>
        <form action={formAction}>
          <button
            className="rounded-lg px-3 py-2 text-xs font-medium text-[#8a5148] hover:bg-[#fbf1ef] disabled:opacity-60"
            disabled={isPending}
            type="submit"
          >
            {isPending ? "Quitando..." : "Quitar del plan"}
          </button>
        </form>
      </div>
      <details className="mt-3" lang="es">
        <summary className="cursor-pointer text-sm font-medium text-[#405247]">
          Ver ingredientes e instrucciones
        </summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#68776d]">
          {entry.ingredients.map((ingredient, index) => (
            <li key={`${ingredient.name}-${index}`}>
              {[ingredient.measure, ingredient.name].filter(Boolean).join(" ")}
            </li>
          ))}
        </ul>
        {entry.instructions && (
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#68776d]">
            {entry.instructions}
          </p>
        )}
      </details>
      <div className="mt-2">
        <ActionMessage state={state} />
      </div>
    </article>
  );
}

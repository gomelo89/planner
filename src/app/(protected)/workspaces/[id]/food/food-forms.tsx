"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { Modal } from "@/components/modal";
import { IconCheck, IconFood, IconPlus, IconTrash } from "@/components/icons";
import {
  addShoppingListItem,
  finalizeMonthlyPurchase,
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

const mealLabels: Record<MealType, string> = {
  breakfast: "Desayuno",
  lunch: "Almuerzo",
  dinner: "Cena",
};

export function AddShoppingItemForm({
  workspaceId,
  month,
}: {
  workspaceId: string;
  month: string;
}) {
  const action = addShoppingListItem.bind(null, workspaceId, month);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Producto agregado",
  });

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Producto</span>
        <input maxLength={100} name="name" placeholder="Ej. Arroz, pollo, leche..." required autoFocus />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Cantidad</span>
          <input defaultValue="1" min="0.01" name="quantity" required step="0.01" type="number" />
        </label>
        <label className="p-field">
          <span>Unidad</span>
          <input defaultValue="unidad" maxLength={24} name="unit" placeholder="kg, litro, unidad" required />
        </label>
      </div>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Agregar producto" pendingLabel="Agregando..." />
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
    { closeOnSuccess: false, successTitle: "Lista actualizada" },
  );
  const deleteAction = removeShoppingListItem.bind(null, workspaceId, item.id);
  const [deleteState, deleteFormAction, deletePending] = useToastActionState(
    deleteAction,
    initialState,
    { closeOnSuccess: false, successTitle: "Producto quitado" },
  );

  return (
    <li className="p-list-row">
      <div className="p-list-main">
        <p
          className="p-list-title"
          style={
            item.is_purchased
              ? { color: "var(--muted)", textDecoration: "line-through" }
              : undefined
          }
        >
          {item.name}
        </p>
        <p className="p-list-meta">
          {new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(
            Number(item.quantity),
          )}{" "}
          {item.unit}
        </p>
        {(purchaseState.status === "error" || deleteState.status === "error") && (
          <div className="mt-1">
            <FormError state={purchaseState} />
            <FormError state={deleteState} />
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <form action={purchaseFormAction}>
          <input name="isPurchased" type="hidden" value={String(!item.is_purchased)} />
          <button
            className={`basic-button basic-button-sm ${item.is_purchased ? "" : "basic-button-primary"}`}
            disabled={purchasePending}
            type="submit"
          >
            <IconCheck size={13} />
            <span>{purchasePending ? "..." : item.is_purchased ? "Pendiente" : "Comprado"}</span>
          </button>
        </form>
        <form action={deleteFormAction}>
          <button
            className="basic-button basic-button-sm basic-button-danger"
            disabled={deletePending}
            type="submit"
            aria-label={`Quitar ${item.name}`}
            title="Quitar"
          >
            <IconTrash size={13} />
          </button>
        </form>
      </div>
    </li>
  );
}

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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Agregada al plan",
  });

  return (
    <form action={formAction} className="p-form">
      {recipe?.provider === "gemini" && (
        <input name="generatedRecipe" type="hidden" value={JSON.stringify(recipe)} />
      )}
      <div className="p-field-row">
        <label className="p-field">
          <span>Fecha</span>
          <input
            defaultValue={defaultDate}
            max={lastDay}
            min={`${month}-01`}
            name="plannedOn"
            required
            type="date"
          />
        </label>
        <label className="p-field">
          <span>Comida</span>
          <select defaultValue={defaultMealType} name="mealType">
            {Object.entries(mealLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="p-field">
        <span>Porciones</span>
        <input defaultValue={defaultServings} max="20" min="1" name="servings" required type="number" />
      </label>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Agregar al plan" pendingLabel="Agregando..." />
    </form>
  );
}

export function RecipeResultCard({
  workspaceId,
  recipe,
  month,
  defaultDate,
  defaultMealType,
  defaultServings,
  canManage,
}: {
  workspaceId: string;
  recipe: MealDbRecipe;
  month: string;
  defaultDate: string;
  defaultMealType: MealType | null;
  defaultServings: number;
  canManage: boolean;
}) {
  const title = recipe.nameEs || recipe.name;

  return (
    <article className="recipe-card" lang="es">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3>{title}</h3>
          {(recipe.areaEs || recipe.area) && (
            <p className="recipe-card-meta">Origen: {recipe.areaEs || recipe.area}</p>
          )}
        </div>
        <span className="planner-pill neutral">
          {recipe.provider === "gemini" ? "Gemini" : "TheMealDB"}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Modal
          buttonLabel="Ver receta"
          title={title}
          subtitle={recipe.areaEs || recipe.area ? `Origen: ${recipe.areaEs || recipe.area}` : undefined}
          buttonClassName="basic-button basic-button-sm"
          icon={<IconFood size={13} />}
          size="lg"
        >
          <div className="space-y-4" lang="es">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                Ingredientes
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm" style={{ color: "var(--text-secondary)" }}>
                {recipe.ingredients.map((ingredient, index) => (
                  <li key={`${ingredient.name}-${index}`}>
                    {[ingredient.measure, ingredient.name].filter(Boolean).join(" ")}
                  </li>
                ))}
              </ul>
            </div>
            {recipe.instructions && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                  Preparación
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6" style={{ color: "var(--text-secondary)" }}>
                  {recipe.instructions}
                </p>
              </div>
            )}
            <a
              className="inline-flex text-xs font-semibold hover:underline"
              style={{ color: "var(--primary)" }}
              href={recipe.sourceUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {recipe.provider === "gemini" ? "Acerca de Gemini ↗" : "Ver fuente original ↗"}
            </a>
          </div>
        </Modal>

        {canManage && defaultMealType && (
          <Modal
            buttonLabel="Planear"
            title={`Planear: ${title}`}
            subtitle="Elige fecha, comida y porciones."
            buttonClassName="basic-button basic-button-sm basic-button-primary"
            icon={<IconPlus size={13} />}
            size="sm"
          >
            <MealPlanForm
              workspaceId={workspaceId}
              recipeId={recipe.id}
              recipe={recipe}
              month={month}
              defaultDate={defaultDate}
              defaultMealType={defaultMealType}
              defaultServings={defaultServings}
            />
          </Modal>
        )}
      </div>
    </article>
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Compra registrada",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Total pagado ({currency})</span>
          <input min="0.01" name="amount" placeholder="0.00" required step="0.01" type="number" autoFocus />
        </label>
        <label className="p-field">
          <span>Fecha</span>
          <input defaultValue={today} name="occurredOn" required type="date" />
        </label>
      </div>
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
        <input maxLength={500} name="note" placeholder="Compra mensual de mercado" />
      </label>
      <FormError state={state} />
      <FormActions
        isPending={isPending}
        submitLabel="Registrar gasto"
        pendingLabel="Registrando..."
        disabled={members.length === 0}
      />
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    closeOnSuccess: false,
    successTitle: "Eliminada del plan",
  });
  const dateLabel = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${entry.planned_on}T00:00:00.000Z`));

  return (
    <article className="recipe-card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="recipe-card-meta">
            {dateLabel} · {mealLabels[entry.meal_type]} · {entry.servings} porc.
          </p>
          <h3 className="mt-0.5">{entry.recipe_name}</h3>
        </div>
        <span className="planner-pill neutral">
          {entry.recipe_provider === "gemini" ? "Gemini" : "TheMealDB"}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Modal
          buttonLabel="Ver receta"
          title={entry.recipe_name}
          subtitle={`${dateLabel} · ${mealLabels[entry.meal_type]}`}
          buttonClassName="basic-button basic-button-sm"
          icon={<IconFood size={13} />}
          size="lg"
        >
          <div className="space-y-4" lang="es">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                Ingredientes
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm" style={{ color: "var(--text-secondary)" }}>
                {entry.ingredients.map((ingredient, index) => (
                  <li key={`${ingredient.name}-${index}`}>
                    {[ingredient.measure, ingredient.name].filter(Boolean).join(" ")}
                  </li>
                ))}
              </ul>
            </div>
            {entry.instructions && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>
                  Preparación
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-6" style={{ color: "var(--text-secondary)" }}>
                  {entry.instructions}
                </p>
              </div>
            )}
            <a
              className="inline-flex text-xs font-semibold hover:underline"
              style={{ color: "var(--primary)" }}
              href={entry.recipe_url}
              rel="noopener noreferrer"
              target="_blank"
            >
              {entry.recipe_provider === "gemini" ? "Acerca de Gemini ↗" : "Ver receta original ↗"}
            </a>
          </div>
        </Modal>
        <form action={formAction}>
          <button
            className="basic-button basic-button-sm basic-button-danger"
            disabled={isPending}
            type="submit"
            aria-label={`Quitar ${entry.recipe_name}`}
          >
            <IconTrash size={13} />
            <span>{isPending ? "..." : "Quitar"}</span>
          </button>
        </form>
      </div>
      <FormError state={state} />
    </article>
  );
}

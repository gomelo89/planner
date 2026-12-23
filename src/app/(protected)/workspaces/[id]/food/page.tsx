import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { searchGeminiRecipes } from "@/lib/gemini";
import {
  resolveMealDbIngredient,
  searchMealDbRecipes,
  type MealIngredient,
  type MealDbRecipe,
  type MealType,
} from "@/lib/themealdb";
import {
  AddShoppingItemForm,
  FinalizePurchaseForm,
  MealPlanEntryCard,
  MealPlanForm,
  ShoppingListItemRow,
} from "./food-forms";
import { Modal } from "@/components/modal";
import { ProgressMeter } from "@/components/charts";
import { IconArrowLeft, IconFood, IconPlus, IconWallet } from "@/components/icons";

type FoodPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    month?: string | string[];
    meal?: string | string[];
    ingredientId?: string | string[];
    servings?: string | string[];
    source?: string | string[];
  }>;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isMealType(value: string): value is MealType {
  return value === "breakfast" || value === "lunch" || value === "dinner";
}

function parsePeriodStart(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) return null;
  return `${match[1]}-${match[2]}-01`;
}

function getNextPeriodStart(periodStart: string) {
  const [year, month] = periodStart.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

function parsePlanIngredients(value: unknown): MealIngredient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    if (typeof item.name !== "string" || typeof item.measure !== "string") return [];
    return [{ name: item.name, measure: item.measure }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function HouseholdFoodPage({ params, searchParams }: FoodPageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando alimentación...</div>}>
      <HouseholdFood params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function HouseholdFood({ params, searchParams }: FoodPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const requestedMonth = firstValue(query.month);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const month = requestedMonth ? requestedMonth : currentMonth;
  const periodStart = parsePeriodStart(month);
  const monthError = requestedMonth !== undefined && periodStart === null;
  const safeMonth = periodStart ? month : currentMonth;
  const safePeriodStart = parsePeriodStart(safeMonth);
  if (!safePeriodStart) {
    throw new Error("No se pudo determinar el mes de la lista de mercado.");
  }

  const nextPeriodStart = getNextPeriodStart(safePeriodStart);
  const user = await requireUser();
  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();

  if (workspaceError) throw workspaceError;
  if (!workspace || workspace.kind !== "household") notFound();

  const [
    itemsResult,
    planResult,
    membershipResult,
    allMembershipsResult,
    readPermissionResult,
    managePermissionResult,
  ] = await Promise.all([
    supabase
      .from("shopping_list_items")
      .select("id, name, quantity, unit, is_purchased")
      .eq("workspace_id", id)
      .eq("period_start", safePeriodStart)
      .order("name", { ascending: true }),
    supabase
      .from("meal_plan_entries")
      .select(
        "id, planned_on, meal_type, servings, recipe_provider, recipe_name, recipe_url, instructions, ingredients",
      )
      .eq("workspace_id", id)
      .gte("planned_on", safePeriodStart)
      .lt("planned_on", nextPeriodStart)
      .order("planned_on", { ascending: true })
      .order("meal_type", { ascending: true }),
    supabase
      .from("workspace_memberships")
      .select("id")
      .eq("workspace_id", id)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("workspace_memberships")
      .select("id, user_id")
      .eq("workspace_id", id)
      .eq("status", "active"),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "food:read",
    }),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "food:manage",
    }),
  ]);

  for (const result of [
    itemsResult,
    planResult,
    membershipResult,
    allMembershipsResult,
    readPermissionResult,
    managePermissionResult,
  ]) {
    if (result.error) throw result.error;
  }

  if (!readPermissionResult.data) {
    return (
      <div className="planner-card">
        <p className="planner-empty">
          No tienes permiso para consultar la lista de mercado de este hogar.
        </p>
        <Link href={`/workspaces/${id}`} className="planner-back-link mt-3 mb-0">
          <IconArrowLeft size={15} />
          <span>Volver al hogar</span>
        </Link>
      </div>
    );
  }

  const items = itemsResult.data ?? [];
  const purchasedCount = items.filter((item) => item.is_purchased).length;
  const purchasedPercent = items.length > 0 ? (purchasedCount / items.length) * 100 : 0;

  const canManage = Boolean(managePermissionResult.data && membershipResult.data);
  const allMemberships = allMembershipsResult.data ?? [];
  const membershipUserIds = [
    ...new Set(allMemberships.map((membership) => membership.user_id)),
  ];
  const { data: membershipProfiles, error: membershipProfilesError } =
    membershipUserIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, display_name")
          .in("id", membershipUserIds)
      : { data: [], error: null };
  if (membershipProfilesError) throw membershipProfilesError;
  const profileByMembershipId = new Map(
    allMemberships.map((membership) => [
      membership.id,
      membershipProfiles?.find((profile) => profile.id === membership.user_id)?.display_name ||
        "Miembro del hogar",
    ]),
  );
  const purchaseMembers = allMemberships.map((membership) => ({
    id: membership.id,
    label: profileByMembershipId.get(membership.id) || "Miembro del hogar",
  }));

  const searchableItems = items.filter((item) => resolveMealDbIngredient(item.name) !== null);
  const unsupportedItemCount = items.length - searchableItems.length;
  const selectedIngredientId = firstValue(query.ingredientId);
  const selectedItem =
    items.find((item) => item.id === selectedIngredientId) ??
    searchableItems.find((item) => item.is_purchased) ??
    searchableItems[0] ??
    items[0];
  const requestedMeal = firstValue(query.meal);
  const meal = requestedMeal && isMealType(requestedMeal) ? requestedMeal : null;
  const requestedSource = firstValue(query.source);
  const source = requestedSource === "gemini" ? "gemini" : "themealdb";
  const servingsValue = firstValue(query.servings) ?? "4";
  const servings = /^\d{1,2}$/.test(servingsValue) ? Number(servingsValue) : 0;
  const resolvedIngredient = selectedItem
    ? resolveMealDbIngredient(selectedItem.name)
    : null;
  const searchRequested = query.meal !== undefined || query.ingredientId !== undefined;
  let searchError = "";
  let apiError = "";
  let unavailableDetails = 0;
  let recipes: MealDbRecipe[] = [];

  if (searchRequested) {
    if (!meal) {
      searchError = "Selecciona desayuno, almuerzo o cena.";
    } else if (servings < 1 || servings > 20) {
      searchError = "Las porciones deben estar entre 1 y 20.";
    } else if (!selectedItem || selectedItem.id !== selectedIngredientId) {
      searchError = "Selecciona un producto válido de la lista del mes.";
    } else if (source === "themealdb" && !resolvedIngredient) {
      searchError =
        "TheMealDB busca ingredientes en inglés; este producto aún no tiene una equivalencia disponible.";
    }
  }

  if (searchRequested && !searchError && meal && selectedItem) {
    const result =
      source === "gemini"
        ? await searchGeminiRecipes({
            ingredient: selectedItem.name,
            availableIngredients: items.map((item) => item.name),
            mealType: meal,
            servings,
          })
        : await searchMealDbRecipes(resolvedIngredient!, meal);
    if (result.status === "error") {
      apiError = result.message;
    } else {
      recipes = result.recipes;
      unavailableDetails = result.unavailableDetails;
    }
  }

  const planItems = (planResult.data ?? [])
    .filter((entry) => isMealType(entry.meal_type))
    .map((entry) => ({
      ...entry,
      meal_type: entry.meal_type,
      servings: Number(entry.servings),
      ingredients: parsePlanIngredients(entry.ingredients),
    }));

  const monthLabel = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${safeMonth}-01T00:00:00.000Z`));
  const capitalizedMonth = monthLabel[0].toUpperCase() + monthLabel.slice(1);
  const today = new Date().toISOString().slice(0, 10);
  const defaultPlanDate = safeMonth === currentMonth ? today : safePeriodStart;

  return (
    <div>
      <Link href={`/workspaces/${id}`} className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a {workspace.name}</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Alimentación · {capitalizedMonth}</p>
          <h1>Mercado y recetas</h1>
          <p>{workspace.name}</p>
        </div>
        <form action={`/workspaces/${id}/food`} method="get" className="planner-month-form">
          <input
            aria-label="Cambiar mes"
            defaultValue={safeMonth}
            max="2100-12"
            min="2000-01"
            name="month"
            type="month"
          />
          <button type="submit">Ver mes</button>
        </form>
      </header>

      {canManage && (
        <nav className="basic-subnav" aria-label="Acciones de alimentación">
          <Modal
            buttonLabel="Agregar producto"
            title="Agregar producto al mercado"
            buttonClassName="basic-button basic-button-primary"
            icon={<IconPlus size={17} />}
          >
            <AddShoppingItemForm workspaceId={id} month={safeMonth} />
          </Modal>
          {items.length > 0 && (
            <Modal
              buttonLabel="Finalizar compra"
              title="Registrar compra de mercado"
              buttonClassName="basic-button"
              icon={<IconWallet size={17} />}
            >
              <FinalizePurchaseForm
                workspaceId={id}
                month={safeMonth}
                members={purchaseMembers}
                today={today}
                currency={workspace.default_currency ?? "COP"}
              />
            </Modal>
          )}
          {items.length > 0 && (
            <Modal
              buttonLabel="Buscar recetas"
              title="Explorar recetas"
              subtitle="Filtra por ingrediente de tu lista de mercado."
              buttonClassName="basic-button"
              icon={<IconFood size={17} />}
            >
              <form action={`/workspaces/${id}/food`} method="get" className="planner-form">
                <input name="month" type="hidden" value={safeMonth} />
                <label>
                  <span>Comida</span>
                  <select defaultValue={meal ?? "lunch"} name="meal">
                    <option value="breakfast">Desayuno</option>
                    <option value="lunch">Almuerzo</option>
                    <option value="dinner">Cena</option>
                  </select>
                </label>
                <label>
                  <span>Motor de recetas</span>
                  <select defaultValue={source} name="source">
                    <option value="themealdb">TheMealDB</option>
                    <option value="gemini">Gemini (IA)</option>
                  </select>
                </label>
                <label>
                  <span>Ingrediente principal</span>
                  <select
                    defaultValue={selectedItem?.id ?? ""}
                    name="ingredientId"
                    required
                  >
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Porciones</span>
                  <input
                    defaultValue={servings >= 1 && servings <= 20 ? servings : 4}
                    max="20"
                    min="1"
                    name="servings"
                    type="number"
                  />
                </label>
                <button type="submit">Buscar recetas</button>
              </form>
            </Modal>
          )}
        </nav>
      )}

      {monthError && (
        <p className="planner-form-message error mb-4" role="alert">
          El mes indicado no es válido; se muestra el mes actual.
        </p>
      )}

      <section className="planner-dashboard-grid">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Lista de mercado</p>
              <h2>{capitalizedMonth}</h2>
            </div>
            <span className="planner-pill">
              {purchasedCount}/{items.length} comprados
            </span>
          </div>

          {items.length > 0 && (
            <div className="mb-4">
              <ProgressMeter
                label="Avance de lista de mercado"
                percent={purchasedPercent}
              />
            </div>
          )}

          {items.length > 0 ? (
            <ul className="divide-y divide-[#ecf0ea]">
              {items.map((item) => (
                <ShoppingListItemRow
                  key={item.id}
                  workspaceId={id}
                  item={{
                    ...item,
                    quantity: Number(item.quantity),
                  }}
                />
              ))}
            </ul>
          ) : (
            <p className="planner-empty rounded-xl border border-dashed border-[#dfe6dc] p-5">
              {canManage
                ? "Todavía no hay productos para este mes. Usa «Agregar producto»."
                : "Todavía no hay productos en la lista de este mes."}
            </p>
          )}
          {unsupportedItemCount > 0 && (
            <p className="mt-3 text-xs text-[#66756b]">
              {unsupportedItemCount} producto(s) aún no tienen equivalencia para buscarlos con
              TheMealDB. Gemini puede sugerir recetas con todos los productos.
            </p>
          )}
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Plan de comidas</p>
              <h2>{capitalizedMonth}</h2>
            </div>
            <span className="planner-pill neutral">{planItems.length}</span>
          </div>
          <div className="space-y-3">
            {planItems.map((entry) => (
              <MealPlanEntryCard key={entry.id} workspaceId={id} entry={entry} />
            ))}
            {planItems.length === 0 && (
              <p className="planner-empty rounded-xl border border-dashed border-[#dfe6dc] p-5">
                Todavía no hay recetas en el plan de este mes.
              </p>
            )}
          </div>
        </article>
      </section>

      {(searchRequested || searchError || apiError || recipes.length > 0) && (
        <section className="planner-card mt-4">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Resultados</p>
              <h2>
                Recetas para {selectedItem?.name ?? "el ingrediente"}
              </h2>
            </div>
          </div>

          {searchError && (
            <p className="planner-form-message error" role="alert">
              {searchError}
            </p>
          )}
          {apiError && (
            <p className="planner-form-message error" role="alert">
              {apiError}
            </p>
          )}
          {unavailableDetails > 0 && (
            <p className="mt-3 text-sm text-amber-800" role="status">
              No se pudieron cargar los detalles de {unavailableDetails} receta(s).
            </p>
          )}
          {searchRequested && !searchError && !apiError && recipes.length === 0 && (
            <p className="planner-empty">
              No encontramos recetas con ese ingrediente y tipo de comida.
            </p>
          )}

          {recipes.length > 0 && (
            <div className="mt-3 space-y-3">
              {recipes.map((recipe) => (
                <article
                  key={recipe.id}
                  className="rounded-2xl border border-[#ecf0ea] bg-[#f8faf7] p-4"
                  lang="es"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#1b2b21]">
                        {recipe.nameEs || recipe.name}
                      </h3>
                      {(recipe.areaEs || recipe.area) && (
                        <p className="mt-0.5 text-xs text-[#66756b]">
                          Origen: {recipe.areaEs || recipe.area}
                        </p>
                      )}
                    </div>
                    <a
                      className="text-xs font-bold text-[#1f6f54] hover:underline"
                      href={recipe.sourceUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {recipe.provider === "gemini" ? "Acerca de Gemini ↗" : "Ver fuente ↗"}
                    </a>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-bold text-[#3f5246]">
                      Ver ingredientes e instrucciones
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#5b6a60]">
                      {recipe.ingredients.map((ingredient, index) => (
                        <li key={`${ingredient.name}-${index}`}>
                          {[ingredient.measure, ingredient.name].filter(Boolean).join(" ")}
                        </li>
                      ))}
                    </ul>
                    {recipe.instructions && (
                      <p className="mt-3 whitespace-pre-line text-xs leading-6 text-[#5b6a60]">
                        {recipe.instructions}
                      </p>
                    )}
                  </details>
                  {canManage && meal && (
                    <MealPlanForm
                      workspaceId={id}
                      recipeId={recipe.id}
                      recipe={recipe}
                      month={safeMonth}
                      defaultDate={defaultPlanDate}
                      defaultMealType={meal}
                      defaultServings={servings >= 1 && servings <= 20 ? servings : 4}
                    />
                  )}
                </article>
              ))}
            </div>
          )}

          <p className="mt-4 text-xs text-[#66756b]">
            {source === "gemini" ? "Ideas generadas con " : "Datos de "}
            <a
              className="font-semibold text-[#1f6f54] hover:underline"
              href={source === "gemini" ? "https://ai.google.dev/gemini-api" : "https://www.themealdb.com/"}
              rel="noopener noreferrer"
              target="_blank"
            >
              {source === "gemini" ? "Gemini" : "TheMealDB"}
            </a>
            .
          </p>
        </section>
      )}
    </div>
  );
}

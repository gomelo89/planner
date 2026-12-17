import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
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

type FoodPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    month?: string | string[];
    meal?: string | string[];
    ingredientId?: string | string[];
    servings?: string | string[];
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
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) {
    return null;
  }

  return `${match[1]}-${match[2]}-01`;
}

function getNextPeriodStart(periodStart: string) {
  const [year, month] = periodStart.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}

function parsePlanIngredients(value: unknown): MealIngredient[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }

    if (typeof item.name !== "string" || typeof item.measure !== "string") {
      return [];
    }

    return [{ name: item.name, measure: item.measure }];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function HouseholdFoodPage({ params, searchParams }: FoodPageProps) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando alimentación...
        </main>
      }
    >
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

  if (workspaceError) {
    throw workspaceError;
  }
  if (!workspace || workspace.kind !== "household") {
    notFound();
  }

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
        "id, planned_on, meal_type, servings, recipe_name, recipe_url, instructions, ingredients",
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
    if (result.error) {
      throw result.error;
    }
  }

  if (!readPermissionResult.data) {
    return (
      <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#1b2b21] sm:px-8">
        <div className="mx-auto max-w-4xl rounded-2xl border border-[#e3e9e1] bg-white p-6">
          <p className="text-sm text-[#68776d]">
            No tienes permiso para consultar la lista de mercado de este hogar.
          </p>
          <Link
            href={`/workspaces/${id}`}
            className="mt-4 inline-flex text-sm font-medium text-[#477052] hover:underline"
          >
            Volver al hogar
          </Link>
        </div>
      </main>
    );
  }

  const items = itemsResult.data ?? [];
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
    searchableItems[0];
  const requestedMeal = firstValue(query.meal);
  const meal = requestedMeal && isMealType(requestedMeal) ? requestedMeal : null;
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
    } else if (!resolvedIngredient) {
      searchError =
        "TheMealDB busca ingredientes en inglés; este producto aún no tiene una equivalencia disponible.";
    }
  }

  if (
    searchRequested &&
    !searchError &&
    meal &&
    resolvedIngredient
  ) {
    const result = await searchMealDbRecipes(resolvedIngredient, meal);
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
    <main>
      <div>
        <Link
          href={`/workspaces/${id}`}
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver a {workspace.name}
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Alimentación del hogar
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{workspace.name}</h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Organiza el mercado mensual, explora recetas y agrégalas al plan de comidas.
          </p>
        </header>

        {canManage && (
          <nav className="basic-subnav" aria-label="Acciones de alimentación">
            <Modal
              buttonLabel="Agregar producto"
              title="Agregar producto al mercado"
              buttonClassName="basic-button basic-button-primary"
            >
              <AddShoppingItemForm workspaceId={id} month={safeMonth} />
            </Modal>
            {items.length > 0 && (
              <Modal
                buttonLabel="Finalizar compra"
                title="Registrar compra de mercado"
                buttonClassName="basic-button"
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
          </nav>
        )}

        <section className="mt-7 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                Lista de mercado
              </p>
              <h2 className="mt-2 text-lg font-semibold">{capitalizedMonth}</h2>
            </div>
            <form action={`/workspaces/${id}/food`} method="get" className="flex items-end gap-2">
              <label className="block">
                <span className="text-xs font-medium text-[#68776d]">Cambiar mes</span>
                <input
                  className="mt-1 rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3 py-2 text-sm"
                  defaultValue={safeMonth}
                  max="2100-12"
                  min="2000-01"
                  name="month"
                  type="month"
                />
              </label>
              <button
                className="rounded-xl border border-[#cbd9cb] px-3 py-2 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef]"
                type="submit"
              >
                Ver
              </button>
            </form>
          </div>

          {monthError && (
            <p className="mt-3 text-sm text-red-700" role="alert">
              El mes indicado no es válido; se muestra el mes actual.
            </p>
          )}

          {items.length > 0 ? (
            <ul className="mt-5 divide-y divide-[#edf0ec]">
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
            <p className="mt-5 rounded-xl bg-[#fafbf9] px-4 py-5 text-sm text-[#7a877e]">
              {canManage
                ? "Todavía no hay productos para este mes. Agrega lo que planeas comprar."
                : "Todavía no hay productos en la lista de este mes."}
            </p>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Recetas
          </p>
          <h2 className="mt-2 text-lg font-semibold">Busca una idea y agrégala al plan</h2>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            TheMealDB busca por un ingrediente principal. Las recetas se presentan en español
            mediante traducción automática; si la traducción falla, se conserva el texto original.
            Para desayuno también filtramos la categoría Breakfast; almuerzo y cena se buscan por
            ingrediente.
          </p>

          {items.length > 0 ? (
            <form
              action={`/workspaces/${id}/food`}
              method="get"
              className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_130px_auto] sm:items-end"
            >
              <input name="month" type="hidden" value={safeMonth} />
              <label className="block">
                <span className="text-sm font-medium text-[#405247]">Comida</span>
                <select
                  className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
                  defaultValue={meal ?? "lunch"}
                  name="meal"
                >
                  <option value="breakfast">Desayuno</option>
                  <option value="lunch">Almuerzo</option>
                  <option value="dinner">Cena</option>
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium text-[#405247]">Ingrediente principal</span>
                <select
                  className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
                  defaultValue={selectedItem?.id ?? ""}
                  name="ingredientId"
                  required
                >
                  {searchableItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium text-[#405247]">Porciones</span>
                <input
                  className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
                  defaultValue={servings >= 1 && servings <= 20 ? servings : 4}
                  max="20"
                  min="1"
                  name="servings"
                  type="number"
                />
              </label>
              <button
                className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
                disabled={searchableItems.length === 0}
                type="submit"
              >
                Buscar recetas
              </button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-[#7a877e]">
              Agrega productos a la lista para buscar recetas.
            </p>
          )}

          {unsupportedItemCount > 0 && (
            <p className="mt-3 text-xs leading-5 text-[#7a877e]">
              {unsupportedItemCount} producto(s) aún no tienen equivalencia configurada para la
              búsqueda de TheMealDB.
            </p>
          )}
          {searchError && (
            <p className="mt-4 text-sm text-red-700" role="alert">
              {searchError}
            </p>
          )}
          {apiError && (
            <p className="mt-4 text-sm text-red-700" role="alert">
              {apiError}
            </p>
          )}

          {searchRequested && !searchError && !apiError && recipes.length === 0 && (
            <p className="mt-5 rounded-xl bg-[#fafbf9] px-4 py-5 text-sm text-[#7a877e]">
              No encontramos recetas con ese ingrediente y tipo de comida. Prueba otro producto.
            </p>
          )}

          {unavailableDetails > 0 && (
            <p className="mt-4 text-sm text-amber-800" role="status">
              No se pudieron cargar los detalles de {unavailableDetails} receta(s); las demás sí
              están disponibles.
            </p>
          )}

          {recipes.length > 0 && (
            <>
              <p className="mt-5 text-sm text-[#68776d]">
                Mostrando hasta {recipes.length} resultados para{" "}
                {selectedItem?.name ?? "el ingrediente seleccionado"}.
              </p>
              <div className="mt-3 space-y-4">
                {recipes.map((recipe) => (
                  <article
                    key={recipe.id}
                    className="rounded-xl border border-[#edf0ec] p-4"
                    lang="es"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-[#304539]">{recipe.nameEs || recipe.name}</h3>
                        {(recipe.areaEs || recipe.area) && (
                          <p className="mt-1 text-xs text-[#758279]">
                            Origen: {recipe.areaEs || recipe.area}
                          </p>
                        )}
                      </div>
                      <a
                        className="text-sm font-medium text-[#477052] hover:underline"
                        href={recipe.sourceUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        Ver fuente ↗
                      </a>
                    </div>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm font-medium text-[#405247]">
                        Ingredientes e instrucciones
                      </summary>
                      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#68776d]">
                        {recipe.ingredients.map((ingredient, index) => (
                          <li key={`${ingredient.name}-${index}`}>
                            {[ingredient.measure, ingredient.name].filter(Boolean).join(" ")}
                          </li>
                        ))}
                      </ul>
                      {recipe.instructions && (
                        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#68776d]">
                          {recipe.instructions}
                        </p>
                      )}
                    </details>
                    {canManage && meal && (
                      <MealPlanForm
                        workspaceId={id}
                        recipeId={recipe.id}
                        month={safeMonth}
                        defaultDate={defaultPlanDate}
                        defaultMealType={meal}
                        defaultServings={servings >= 1 && servings <= 20 ? servings : 4}
                      />
                    )}
                  </article>
                ))}
              </div>
            </>
          )}

          <p className="mt-5 text-xs leading-5 text-[#7a877e]">
            Recetas y datos proporcionados por{" "}
            <a
              className="font-medium text-[#477052] hover:underline"
              href="https://www.themealdb.com/"
              rel="noopener noreferrer"
              target="_blank"
            >
              TheMealDB
            </a>
            . Al abrir “Ver fuente” saldrás a su página original.
          </p>
        </section>

        <section className="mt-5 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Plan de comidas
          </p>
          <h2 className="mt-2 text-lg font-semibold">{capitalizedMonth}</h2>
          <div className="mt-4 space-y-3">
            {planItems.map((entry) => (
              <MealPlanEntryCard key={entry.id} workspaceId={id} entry={entry} />
            ))}
            {planItems.length === 0 && (
              <p className="rounded-xl bg-[#fafbf9] px-4 py-5 text-sm text-[#7a877e]">
                Todavía no hay recetas en el plan de este mes.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

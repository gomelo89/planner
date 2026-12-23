"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getMealDbRecipe, type MealDbRecipe, type MealType } from "@/lib/themealdb";

export type FoodActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

type FoodWorkspaceContext =
  | {
      status: "success";
      supabase: Awaited<ReturnType<typeof createClient>>;
      workspaceId: string;
      membershipId: string;
    }
  | { status: "error"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getFoodWorkspaceContext(
  workspaceId: string,
  permissionCode: "food:read" | "food:manage",
): Promise<FoodWorkspaceContext> {
  if (!uuidPattern.test(workspaceId)) {
    return { status: "error", message: "El identificador del hogar no es válido." };
  }

  const user = await requireUser();
  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("kind")
    .eq("id", workspaceId)
    .maybeSingle();

  if (workspaceError) {
    return { status: "error", message: workspaceError.message };
  }
  if (!workspace || workspace.kind !== "household") {
    return { status: "error", message: "No se encontró el hogar." };
  }

  const [membershipResult, permissionResult] = await Promise.all([
    supabase
      .from("workspace_memberships")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle(),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: workspaceId,
      p_permission_code: permissionCode,
    }),
  ]);

  if (membershipResult.error) {
    return { status: "error", message: membershipResult.error.message };
  }
  if (permissionResult.error) {
    return { status: "error", message: permissionResult.error.message };
  }
  if (!membershipResult.data) {
    return { status: "error", message: "No tienes una membresía activa en este hogar." };
  }
  if (!permissionResult.data) {
    return { status: "error", message: "No tienes permiso para realizar esta acción." };
  }

  return {
    status: "success",
    supabase,
    workspaceId,
    membershipId: membershipResult.data.id,
  };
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

function parseQuantity(value: string) {
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }

  const quantity = Number(value);
  return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const mealTypes: MealType[] = ["breakfast", "lunch", "dinner"];

function isMealType(value: string): value is MealType {
  return mealTypes.some((mealType) => mealType === value);
}

function isGeneratedIngredient(
  value: unknown,
): value is { name: string; measure: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const ingredient = value as Record<string, unknown>;
  return (
    typeof ingredient.name === "string" &&
    ingredient.name.length > 0 &&
    ingredient.name.length <= 100 &&
    typeof ingredient.measure === "string" &&
    ingredient.measure.length <= 100
  );
}

export async function addShoppingListItem(
  workspaceId: string,
  month: string,
  _previousState: FoodActionState,
  formData: FormData,
): Promise<FoodActionState> {
  const context = await getFoodWorkspaceContext(workspaceId, "food:manage");
  if (context.status === "error") {
    return context;
  }

  const periodStart = parsePeriodStart(month);
  const name = String(formData.get("name") ?? "").trim();
  const quantity = parseQuantity(String(formData.get("quantity") ?? ""));
  const unit = String(formData.get("unit") ?? "").trim();

  if (!periodStart) {
    return { status: "error", message: "Selecciona un mes válido." };
  }
  if (!name || name.length > 100) {
    return { status: "error", message: "El producto debe tener entre 1 y 100 caracteres." };
  }
  if (quantity === null) {
    return { status: "error", message: "La cantidad debe ser mayor que cero." };
  }
  if (!unit || unit.length > 24) {
    return { status: "error", message: "La unidad debe tener entre 1 y 24 caracteres." };
  }

  const { error } = await context.supabase.from("shopping_list_items").insert({
    workspace_id: workspaceId,
    period_start: periodStart,
    created_by_membership_id: context.membershipId,
    name,
    quantity,
    unit,
  });

  if (error) {
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "Ese producto ya está en la lista de este mes."
          : error.message,
    };
  }

  revalidatePath(`/workspaces/${workspaceId}/food`);
  revalidatePath(`/workspaces/${workspaceId}`);
  return { status: "success", message: "Producto agregado a la lista." };
}

export async function setShoppingItemPurchased(
  workspaceId: string,
  itemId: string,
  _previousState: FoodActionState,
  formData: FormData,
): Promise<FoodActionState> {
  const context = await getFoodWorkspaceContext(workspaceId, "food:manage");
  if (context.status === "error") {
    return context;
  }
  if (!uuidPattern.test(itemId)) {
    return { status: "error", message: "El producto seleccionado no es válido." };
  }

  const purchasedValue = String(formData.get("isPurchased") ?? "");
  if (purchasedValue !== "true" && purchasedValue !== "false") {
    return { status: "error", message: "El estado de compra no es válido." };
  }

  const { data: item, error } = await context.supabase
    .from("shopping_list_items")
    .update({ is_purchased: purchasedValue === "true" })
    .eq("id", itemId)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }
  if (!item) {
    return { status: "error", message: "No se encontró el producto en este hogar." };
  }

  revalidatePath(`/workspaces/${workspaceId}/food`);
  return { status: "success", message: "Lista de mercado actualizada." };
}

export async function removeShoppingListItem(
  workspaceId: string,
  itemId: string,
  _previousState: FoodActionState,
  _formData: FormData,
): Promise<FoodActionState> {
  void _previousState;
  void _formData;

  const context = await getFoodWorkspaceContext(workspaceId, "food:manage");
  if (context.status === "error") {
    return context;
  }
  if (!uuidPattern.test(itemId)) {
    return { status: "error", message: "El producto seleccionado no es válido." };
  }

  const { data: item, error } = await context.supabase
    .from("shopping_list_items")
    .delete()
    .eq("id", itemId)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }
  if (!item) {
    return { status: "error", message: "No se encontró el producto en este hogar." };
  }

  revalidatePath(`/workspaces/${workspaceId}/food`);
  return { status: "success", message: "Producto eliminado de la lista." };
}

export async function finalizeMonthlyPurchase(
  workspaceId: string,
  month: string,
  _previousState: FoodActionState,
  formData: FormData,
): Promise<FoodActionState> {
  const context = await getFoodWorkspaceContext(workspaceId, "food:manage");
  if (context.status === "error") {
    return context;
  }

  const amount = parseQuantity(String(formData.get("amount") ?? ""));
  const responsibleMembershipId = String(formData.get("responsibleMembershipId") ?? "");
  const paidByMembershipId = String(formData.get("paidByMembershipId") ?? "");
  const occurredOn = String(formData.get("occurredOn") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const periodStart = parsePeriodStart(month);

  if (!periodStart) {
    return { status: "error", message: "Selecciona un mes válido." };
  }
  if (amount === null) {
    return { status: "error", message: "El total pagado debe ser mayor que cero." };
  }
  if (!uuidPattern.test(responsibleMembershipId) || !uuidPattern.test(paidByMembershipId)) {
    return { status: "error", message: "Selecciona responsable y pagador." };
  }
  if (!isValidDate(occurredOn)) {
    return { status: "error", message: "Selecciona una fecha válida." };
  }

  const [permissionResult, workspaceResult, membersResult, categoryResult] =
    await Promise.all([
      context.supabase.rpc("has_workspace_permission", {
        p_workspace_id: workspaceId,
        p_permission_code: "transactions:create",
      }),
      context.supabase
        .from("workspaces")
        .select("default_currency")
        .eq("id", workspaceId)
        .maybeSingle(),
      context.supabase
        .from("workspace_memberships")
        .select("id")
        .eq("workspace_id", workspaceId)
        .in("id", [responsibleMembershipId, paidByMembershipId])
        .eq("status", "active"),
      context.supabase
        .from("categories")
        .select("id")
        .eq("workspace_id", workspaceId)
        .eq("kind", "expense")
        .ilike("name", "Mercado")
        .maybeSingle(),
    ]);

  if (permissionResult.error) return { status: "error", message: permissionResult.error.message };
  if (workspaceResult.error) return { status: "error", message: workspaceResult.error.message };
  if (membersResult.error) return { status: "error", message: membersResult.error.message };
  if (categoryResult.error) return { status: "error", message: categoryResult.error.message };
  if (!permissionResult.data) {
    return { status: "error", message: "No tienes permiso para registrar movimientos." };
  }
  if (!workspaceResult.data) {
    return { status: "error", message: "No se encontró el hogar." };
  }
  const activeMemberIds = new Set((membersResult.data ?? []).map((member) => member.id));
  if (
    !activeMemberIds.has(responsibleMembershipId) ||
    !activeMemberIds.has(paidByMembershipId)
  ) {
    return { status: "error", message: "Responsable y pagador deben ser miembros activos." };
  }

  let categoryId = categoryResult.data?.id;
  if (!categoryId) {
    const categoryPermission = await context.supabase.rpc("has_workspace_permission", {
      p_workspace_id: workspaceId,
      p_permission_code: "categories:manage",
    });
    if (categoryPermission.error) {
      return { status: "error", message: categoryPermission.error.message };
    }
    if (!categoryPermission.data) {
      return {
        status: "error",
        message: "Primero el administrador debe crear la categoría Mercado.",
      };
    }

    const { data: createdCategory, error: categoryCreateError } = await context.supabase
      .from("categories")
      .insert({
        workspace_id: workspaceId,
        personal_account_id: null,
        name: "Mercado",
        kind: "expense",
      })
      .select("id")
      .maybeSingle();
    if (categoryCreateError) {
      return { status: "error", message: categoryCreateError.message };
    }
    categoryId = createdCategory?.id;
  }
  if (!categoryId) {
    return { status: "error", message: "No se pudo usar la categoría Mercado." };
  }

  const { error: transactionError } = await context.supabase.from("transactions").insert({
    workspace_id: workspaceId,
    personal_account_id: null,
    category_id: categoryId,
    created_by_membership_id: context.membershipId,
    responsible_membership_id: responsibleMembershipId,
    paid_by_membership_id: paidByMembershipId,
    direction: "expense",
    amount,
    currency_code: workspaceResult.data.default_currency,
    occurred_on: occurredOn,
    note: note || "Compra final de mercado",
    status: "active",
  });
  if (transactionError) {
    return { status: "error", message: transactionError.message };
  }

  const { error: listError } = await context.supabase
    .from("shopping_list_items")
    .update({ is_purchased: true })
    .eq("workspace_id", workspaceId)
    .eq("period_start", periodStart);
  if (listError) {
    return {
      status: "error",
      message: `El gasto se registró, pero no se pudo marcar toda la lista como comprada: ${listError.message}`,
    };
  }

  revalidatePath(`/workspaces/${workspaceId}/food`);
  revalidatePath(`/workspaces/${workspaceId}/budgets`);
  revalidatePath(`/workspaces/${workspaceId}`);
  return { status: "success", message: "Compra registrada y lista marcada como comprada." };
}

export async function saveMealPlanEntry(
  workspaceId: string,
  recipeId: string,
  planMonth: string,
  _previousState: FoodActionState,
  formData: FormData,
): Promise<FoodActionState> {
  const context = await getFoodWorkspaceContext(workspaceId, "food:manage");
  if (context.status === "error") {
    return context;
  }

  const plannedOn = String(formData.get("plannedOn") ?? "");
  const mealType = String(formData.get("mealType") ?? "");
  const servingsValue = String(formData.get("servings") ?? "");
  const servings = /^\d{1,2}$/.test(servingsValue) ? Number(servingsValue) : 0;
  const planPeriodStart = parsePeriodStart(planMonth);

  if (!planPeriodStart || !isValidDate(plannedOn) || plannedOn.slice(0, 7) !== planMonth) {
    return { status: "error", message: "Selecciona una fecha válida para el plan." };
  }
  if (!isMealType(mealType)) {
    return { status: "error", message: "Selecciona desayuno, almuerzo o cena." };
  }
  if (servings < 1 || servings > 20) {
    return { status: "error", message: "Las porciones deben estar entre 1 y 20." };
  }

  let recipe: MealDbRecipe;
  if (recipeId.startsWith("gemini-")) {
    const rawRecipe = formData.get("generatedRecipe");
    if (typeof rawRecipe !== "string" || rawRecipe.length > 12_000) {
      return { status: "error", message: "La receta generada no es válida." };
    }
    let parsedRecipe: unknown;
    try {
      parsedRecipe = JSON.parse(rawRecipe);
    } catch {
      return { status: "error", message: "La receta generada no se pudo leer." };
    }
    if (
      typeof parsedRecipe !== "object" ||
      parsedRecipe === null ||
      Array.isArray(parsedRecipe)
    ) {
      return { status: "error", message: "La receta generada no es válida." };
    }
    const candidate = parsedRecipe as Record<string, unknown>;
    const ingredients = candidate.ingredients;
    if (
      candidate.provider !== "gemini" ||
      candidate.id !== recipeId ||
      typeof candidate.name !== "string" ||
      candidate.name.length < 1 ||
      candidate.name.length > 200 ||
      typeof candidate.instructions !== "string" ||
      candidate.instructions.length < 1 ||
      candidate.instructions.length > 5000 ||
      !Array.isArray(ingredients) ||
      ingredients.length < 1 ||
      ingredients.length > 20 ||
      !ingredients.every(isGeneratedIngredient)
    ) {
      return { status: "error", message: "La receta generada no es válida." };
    }
    recipe = {
      provider: "gemini",
      id: recipeId,
      name: candidate.name,
      nameEs: candidate.name,
      area: null,
      areaEs: null,
      imageUrl: null,
      sourceUrl: "https://ai.google.dev/gemini-api/docs",
      instructions: candidate.instructions,
      instructionsEs: candidate.instructions,
      ingredients,
    };
  } else {
    const mealResult = await getMealDbRecipe(recipeId);
    if (mealResult.status === "error") {
      return { status: "error", message: mealResult.message };
    }
    recipe = mealResult.recipe;
  }

  const spanishIngredients = recipe.ingredients.map((ingredient) => ({
    name: ingredient.name,
    measure: ingredient.measure,
  }));
  const { error } = await context.supabase.from("meal_plan_entries").insert({
    workspace_id: workspaceId,
    created_by_membership_id: context.membershipId,
    planned_on: plannedOn,
    meal_type: mealType,
    servings,
    recipe_provider: recipe.provider,
    external_recipe_id: recipe.id,
    recipe_name: recipe.nameEs || recipe.name,
    recipe_url: recipe.sourceUrl,
    thumbnail_url: recipe.imageUrl,
    instructions: recipe.instructionsEs || recipe.instructions || null,
    ingredients: spanishIngredients,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath(`/workspaces/${workspaceId}/food`);
  return { status: "success", message: "Receta agregada al plan del hogar." };
}

export async function removeMealPlanEntry(
  workspaceId: string,
  entryId: string,
  _previousState: FoodActionState,
  _formData: FormData,
): Promise<FoodActionState> {
  void _previousState;
  void _formData;

  const context = await getFoodWorkspaceContext(workspaceId, "food:manage");
  if (context.status === "error") {
    return context;
  }
  if (!uuidPattern.test(entryId)) {
    return { status: "error", message: "La receta seleccionada no es válida." };
  }

  const { data: entry, error } = await context.supabase
    .from("meal_plan_entries")
    .delete()
    .eq("id", entryId)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }
  if (!entry) {
    return { status: "error", message: "No se encontró la receta en el plan del hogar." };
  }

  revalidatePath(`/workspaces/${workspaceId}/food`);
  return { status: "success", message: "Receta eliminada del plan." };
}

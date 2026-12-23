export type MealType = "breakfast" | "lunch" | "dinner";

export type MealIngredient = {
  name: string;
  measure: string;
};

export type MealDbRecipe = {
  provider: "themealdb" | "gemini";
  id: string;
  name: string;
  nameEs: string;
  area: string | null;
  areaEs: string | null;
  imageUrl: string | null;
  sourceUrl: string;
  instructions: string;
  instructionsEs: string;
  ingredients: MealIngredient[];
};

export type MealDbSearchResult =
  | { status: "success"; recipes: MealDbRecipe[]; unavailableDetails: number }
  | { status: "error"; message: string };

type MealDbSummary = {
  id: string;
  name: string;
  imageUrl: string | null;
};

type ApiResult =
  | { status: "success"; meals: Record<string, unknown>[] }
  | { status: "error"; message: string };

const apiKey = (process.env.THEMEALDB_API_KEY ?? "1").trim();
const apiBaseUrl = "https://www.themealdb.com/api/json/v1";
const translationCache = new Map<string, string>();

const ingredientSpanishNames: Record<string, string> = {
  avocado: "aguacate",
  beef: "carne de res",
  "bell pepper": "pimiento morron",
  bread: "pan",
  broccoli: "brocoli",
  butter: "mantequilla",
  cheese: "queso",
  chicken: "pollo",
  "chicken breast": "pechuga de pollo",
  chili: "chile",
  corn: "maiz",
  cream: "crema",
  courgette: "calabacin",
  egg: "huevo",
  fish: "pescado",
  flour: "harina",
  garlic: "ajo",
  ham: "jamon",
  kidney: "frijol",
  "kidney beans": "frijoles",
  lemon: "limon",
  lentils: "lentejas",
  lime: "lima",
  milk: "leche",
  mushrooms: "champinones",
  oil: "aceite",
  "olive oil": "aceite de oliva",
  onion: "cebolla",
  orange: "naranja",
  pasta: "pasta",
  pepper: "pimienta",
  plantain: "platano",
  pork: "cerdo",
  potato: "papa",
  pumpkin: "calabaza",
  rice: "arroz",
  salmon: "salmon",
  spinach: "espinaca",
  sugar: "azucar",
  tomato: "tomate",
  tuna: "atun",
  yogurt: "yogur",
};

const ingredientAliases: Record<string, string> = {
  ajo: "garlic",
  aceite: "olive oil",
  aguacate: "avocado",
  arroz: "rice",
  atun: "tuna",
  banana: "banana",
  banano: "banana",
  beef: "beef",
  bread: "bread",
  broccoli: "broccoli",
  brocoli: "broccoli",
  butter: "butter",
  calabaza: "pumpkin",
  carrot: "carrot",
  cebolla: "onion",
  cheese: "cheese",
  chicken: "chicken",
  chile: "chili",
  chili: "chili",
  champinones: "mushrooms",
  cerdo: "pork",
  corn: "corn",
  cream: "cream",
  egg: "egg",
  eggs: "egg",
  espinaca: "spinach",
  fish: "fish",
  flour: "flour",
  frijol: "kidney beans",
  frijoles: "kidney beans",
  garlic: "garlic",
  harina: "flour",
  huevo: "egg",
  huevos: "egg",
  jamon: "ham",
  leche: "milk",
  lemon: "lemon",
  lentils: "lentils",
  lentejas: "lentils",
  lima: "lime",
  limon: "lemon",
  maiz: "corn",
  mantequilla: "butter",
  mushrooms: "mushrooms",
  milk: "milk",
  onion: "onion",
  orange: "orange",
  papa: "potato",
  papas: "potato",
  pasta: "pasta",
  pescado: "fish",
  pepper: "pepper",
  pepperoni: "pepperoni",
  pollo: "chicken",
  pork: "pork",
  potato: "potato",
  queso: "cheese",
  rice: "rice",
  res: "beef",
  salmon: "salmon",
  spinach: "spinach",
  sugar: "sugar",
  tomate: "tomato",
  tomato: "tomato",
  tuna: "tuna",
  yogurt: "yogurt",
  zanahoria: "carrot",
  zucchini: "courgette",
  calabacin: "courgette",
  carne: "beef",
  "carne de res": "beef",
  "pechuga de pollo": "chicken breast",
  "pimiento morron": "bell pepper",
  "pimenton": "bell pepper",
  "platano verde": "plantain",
  platano: "plantain",
};

function normalizeIngredient(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function resolveMealDbIngredient(value: string) {
  return ingredientAliases[normalizeIngredient(value)] ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

function getSummary(record: Record<string, unknown>): MealDbSummary | null {
  const id = getString(record, "idMeal");
  const name = getString(record, "strMeal");
  const imageUrl = getString(record, "strMealThumb");

  if (!/^\d{1,12}$/.test(id) || !name) {
    return null;
  }

  return {
    id,
    name,
    imageUrl: isMealDbImageUrl(imageUrl) ? imageUrl : null,
  };
}

function isMealDbImageUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "www.themealdb.com";
  } catch {
    return false;
  }
}

function getSourceUrl(value: string, id: string) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    return `https://www.themealdb.com/meal/${id}`;
  }

  return `https://www.themealdb.com/meal/${id}`;
}

function splitTranslationChunks(text: string, maxLength = 450) {
  const normalized = text.trim();
  if (!normalized) return [];
  if (normalized.length <= maxLength) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;
  while (remaining.length > maxLength) {
    const slice = remaining.slice(0, maxLength);
    const sentenceBreak = slice.lastIndexOf(". ");
    const breakAt =
      sentenceBreak > maxLength * 0.5
        ? sentenceBreak + 1
        : slice.lastIndexOf(" ");
    const end = breakAt > 0 ? breakAt : maxLength;
    chunks.push(remaining.slice(0, end).trim());
    remaining = remaining.slice(end).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

async function translateChunk(text: string) {
  const cached = translationCache.get(text);
  if (cached) return cached;

  const url = new URL("https://api.mymemory.translated.net/get");
  url.searchParams.set("q", text.slice(0, 500));
  url.searchParams.set("langpair", "en|es");
  const email = process.env.MYMEMORY_EMAIL?.trim();
  if (email) url.searchParams.set("de", email);

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return text;
  }
  if (!response.ok) return text;

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return text;
  }
  if (!isRecord(payload) || !isRecord(payload.responseData)) return text;

  const translated = payload.responseData.translatedText;
  if (typeof translated !== "string" || !translated.trim()) return text;

  const clean = translated.trim();
  if (translationCache.size >= 1000) {
    const oldestKey = translationCache.keys().next().value as string | undefined;
    if (oldestKey) translationCache.delete(oldestKey);
  }
  translationCache.set(text, clean);
  return clean;
}

async function translateToSpanish(text: string) {
  const normalized = text.trim();
  if (!normalized) return "";

  const chunks = splitTranslationChunks(normalized);
  const translatedChunks = await Promise.all(chunks.map(translateChunk));
  return translatedChunks.join(" ").trim();
}

async function translateRecipe(recipe: MealDbRecipe): Promise<MealDbRecipe> {
  const [nameEs, areaEs, instructionsEs, translatedIngredients] =
    await Promise.all([
      translateToSpanish(recipe.name),
      recipe.area ? translateToSpanish(recipe.area) : Promise.resolve(null),
      translateToSpanish(recipe.instructions),
      Promise.all(
        recipe.ingredients.map(async (ingredient) => ({
          name:
            ingredientSpanishNames[normalizeIngredient(ingredient.name)] ??
            (await translateToSpanish(ingredient.name)),
          measure: await translateToSpanish(ingredient.measure),
        })),
      ),
    ]);

  return {
    ...recipe,
    nameEs,
    areaEs,
    instructionsEs,
    ingredients: translatedIngredients,
  };
}

async function requestMeals(
  endpoint: string,
  params: Record<string, string>,
): Promise<ApiResult> {
  if (!/^[a-zA-Z0-9_-]+$/.test(apiKey)) {
    return { status: "error", message: "La clave de TheMealDB no tiene un formato válido." };
  }

  const url = new URL(`${apiBaseUrl}/${apiKey}/${endpoint}`, "https://www.themealdb.com");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return {
      status: "error",
      message: "No fue posible conectar con TheMealDB. Intenta de nuevo en unos minutos.",
    };
  }

  if (!response.ok) {
    return {
      status: "error",
      message: `TheMealDB respondió con el estado ${response.status}. Intenta de nuevo más tarde.`,
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      status: "error",
      message: "TheMealDB devolvió una respuesta que no se pudo leer.",
    };
  }

  if (!isRecord(payload) || !("meals" in payload)) {
    return {
      status: "error",
      message: "TheMealDB devolvió una respuesta con un formato inesperado.",
    };
  }
  if (payload.meals === null) {
    return { status: "success", meals: [] };
  }
  if (!Array.isArray(payload.meals) || !payload.meals.every(isRecord)) {
    return {
      status: "error",
      message: "TheMealDB devolvió una lista de recetas no válida.",
    };
  }

  return { status: "success", meals: payload.meals };
}

function getRecipe(record: Record<string, unknown>): MealDbRecipe | null {
  const summary = getSummary(record);
  if (!summary) {
    return null;
  }

  const ingredients: MealIngredient[] = [];
  for (let index = 1; index <= 20; index += 1) {
    const name = getString(record, `strIngredient${index}`);
    if (name) {
      ingredients.push({
        name,
        measure: getString(record, `strMeasure${index}`),
      });
    }
  }

  return {
    provider: "themealdb",
    ...summary,
    nameEs: summary.name,
    area: getString(record, "strArea") || null,
    areaEs: getString(record, "strArea") || null,
    sourceUrl: getSourceUrl(getString(record, "strSource"), summary.id),
    instructions: getString(record, "strInstructions"),
    instructionsEs: getString(record, "strInstructions"),
    ingredients,
  };
}

export async function getMealDbRecipe(recipeId: string) {
  if (!/^\d{1,12}$/.test(recipeId)) {
    return { status: "error" as const, message: "El identificador de la receta no es válido." };
  }

  const result = await requestMeals("lookup.php", { i: recipeId });
  if (result.status === "error") {
    return result;
  }

  const record = result.meals.find((meal) => getString(meal, "idMeal") === recipeId);
  const recipe = record ? getRecipe(record) : null;
  if (!recipe) {
    return { status: "error" as const, message: "No se encontró el detalle de esta receta." };
  }

  return { status: "success" as const, recipe: await translateRecipe(recipe) };
}

export async function searchMealDbRecipes(
  ingredient: string,
  mealType: MealType,
): Promise<MealDbSearchResult> {
  const ingredientResult = await requestMeals("filter.php", {
    i: ingredient.replace(/\s+/g, "_"),
  });
  if (ingredientResult.status === "error") {
    return ingredientResult;
  }

  let summaries = ingredientResult.meals.map(getSummary).filter((meal) => meal !== null);
  if (mealType === "breakfast") {
    const breakfastResult = await requestMeals("filter.php", { c: "Breakfast" });
    if (breakfastResult.status === "error") {
      return breakfastResult;
    }

    const breakfastIds = new Set(
      breakfastResult.meals
        .map(getSummary)
        .filter((meal) => meal !== null)
        .map((meal) => meal.id),
    );
    summaries = summaries.filter((meal) => breakfastIds.has(meal.id));
  }

  const recipesToLoad = summaries.slice(0, 5);
  const recipeResults = await Promise.all(
    recipesToLoad.map(async (summary) => {
      const result = await requestMeals("lookup.php", { i: summary.id });
      if (result.status === "error") {
        return { status: "error" as const };
      }

      const record = result.meals.find((meal) => getString(meal, "idMeal") === summary.id);
      const recipe = record ? getRecipe(record) : null;
      if (!recipe) return { status: "error" as const };
      return { status: "success" as const, recipe: await translateRecipe(recipe) };
    }),
  );
  const recipes = recipeResults.flatMap((result) =>
    result.status === "success" ? [result.recipe] : [],
  );

  return {
    status: "success",
    recipes,
    unavailableDetails: recipeResults.length - recipes.length,
  };
}

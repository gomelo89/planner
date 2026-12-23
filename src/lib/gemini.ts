import { createHash } from "node:crypto";
import type { MealDbRecipe, MealIngredient, MealType } from "@/lib/themealdb";

export type GeminiRecipeSearchResult =
  | { status: "success"; recipes: MealDbRecipe[]; unavailableDetails: 0 }
  | { status: "error"; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanString(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function getGeminiResponseText(payload: unknown) {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) return "";
  const firstCandidate = payload.candidates[0];
  if (!isRecord(firstCandidate) || !isRecord(firstCandidate.content)) return "";
  const parts = firstCandidate.content.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .flatMap((part) => (isRecord(part) && typeof part.text === "string" ? [part.text] : []))
    .join("\n");
}

function parseGeneratedRecipes(value: unknown): MealDbRecipe[] {
  if (!isRecord(value) || !Array.isArray(value.recipes)) return [];

  return value.recipes.slice(0, 3).flatMap((candidate) => {
    if (!isRecord(candidate) || !Array.isArray(candidate.ingredients)) return [];
    const name = cleanString(candidate.name, 200);
    const instructions = cleanString(candidate.instructions, 5000);
    const ingredients: MealIngredient[] = candidate.ingredients
      .slice(0, 20)
      .flatMap((ingredient) => {
        if (!isRecord(ingredient)) return [];
        const ingredientName = cleanString(ingredient.name, 100);
        const measure = cleanString(ingredient.measure, 100);
        return ingredientName ? [{ name: ingredientName, measure }] : [];
      });

    if (!name || !instructions || ingredients.length === 0) return [];
    const id = createHash("sha256")
      .update(JSON.stringify({ name, ingredients, instructions }))
      .digest("hex")
      .slice(0, 16);

    return [
      {
        provider: "gemini",
        id: `gemini-${id}`,
        name,
        nameEs: name,
        area: null,
        areaEs: null,
        imageUrl: null,
        sourceUrl: "https://ai.google.dev/gemini-api/docs",
        instructions,
        instructionsEs: instructions,
        ingredients,
      },
    ];
  });
}

export async function searchGeminiRecipes({
  ingredient,
  availableIngredients,
  mealType,
  servings,
}: {
  ingredient: string;
  availableIngredients: string[];
  mealType: MealType;
  servings: number;
}): Promise<GeminiRecipeSearchResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      status: "error",
      message: "Gemini no está configurado. Agrega GEMINI_API_KEY al entorno del servidor.",
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  if (!/^[a-zA-Z0-9.-]{3,100}$/.test(model)) {
    return { status: "error", message: "El modelo de Gemini configurado no es válido." };
  }

  const mealLabels: Record<MealType, string> = {
    breakfast: "desayuno",
    lunch: "almuerzo",
    dinner: "cena",
  };
  const pantry = [...new Set(availableIngredients.map((item) => item.trim()).filter(Boolean))]
    .slice(0, 30)
    .join(", ");
  const prompt = [
    "Sugiere exactamente 3 recetas caseras, realistas y distintas en español.",
    `Tipo de comida: ${mealLabels[mealType]}. Porciones: ${servings}.`,
    `Ingrediente principal que se quiere usar: ${ingredient}.`,
    `Otros ingredientes disponibles en la lista de mercado: ${pantry || "ninguno indicado"}.`,
    "Prioriza el ingrediente principal y los ingredientes disponibles; puedes incluir básicos comunes si hacen falta.",
    "No afirmes que una receta trata enfermedades, alergias o condiciones médicas.",
    "Devuelve únicamente JSON con esta estructura: {\"recipes\":[{\"name\":string,\"ingredients\":[{\"name\":string,\"measure\":string}],\"instructions\":string}]}.",
    "Cada receta debe incluir de 3 a 15 ingredientes y pasos claros de preparación.",
  ].join("\n");

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7,
            maxOutputTokens: 4096,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      },
    );
  } catch {
    return {
      status: "error",
      message: "No fue posible conectar con Gemini. Intenta de nuevo en unos minutos.",
    };
  }

  if (!response.ok) {
    return {
      status: "error",
      message:
        response.status === 401 || response.status === 403
          ? "Gemini rechazó la clave configurada. Revisa GEMINI_API_KEY en el entorno del servidor."
          : response.status === 429
            ? "Gemini alcanzó el límite de solicitudes. Intenta de nuevo más tarde."
            : `Gemini no pudo generar recetas (estado ${response.status}). Intenta de nuevo más tarde.`,
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "error", message: "Gemini devolvió una respuesta que no se pudo leer." };
  }

  let generated: unknown;
  try {
    generated = JSON.parse(getGeminiResponseText(payload));
  } catch {
    return { status: "error", message: "Gemini devolvió recetas en un formato no válido." };
  }

  const recipes = parseGeneratedRecipes(generated);
  if (recipes.length === 0) {
    return { status: "error", message: "Gemini no devolvió recetas completas para esa búsqueda." };
  }
  return { status: "success", recipes, unavailableDetails: 0 };
}

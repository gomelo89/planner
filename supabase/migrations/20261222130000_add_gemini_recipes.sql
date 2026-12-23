alter table public.meal_plan_entries
  drop constraint if exists meal_plan_entries_recipe_provider_check,
  drop constraint if exists meal_plan_entries_external_recipe_id_check;

alter table public.meal_plan_entries
  add constraint meal_plan_entries_recipe_provider_check
    check (recipe_provider in ('themealdb', 'gemini')),
  add constraint meal_plan_entries_external_recipe_id_check
    check (
      (recipe_provider = 'themealdb' and external_recipe_id ~ '^[0-9]{1,12}$')
      or
      (recipe_provider = 'gemini' and external_recipe_id ~ '^gemini-[a-f0-9]{16}$')
    );

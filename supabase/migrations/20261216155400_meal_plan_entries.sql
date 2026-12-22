create table public.meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by_membership_id uuid not null references public.workspace_memberships (id),
  planned_on date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner')),
  servings smallint not null check (servings between 1 and 20),
  recipe_provider text not null default 'themealdb'
    check (recipe_provider = 'themealdb'),
  external_recipe_id text not null
    check (external_recipe_id ~ '^[0-9]{1,12}$'),
  recipe_name text not null check (length(btrim(recipe_name)) between 1 and 200),
  recipe_url text not null check (recipe_url ~ '^https://'),
  thumbnail_url text check (
    thumbnail_url is null or thumbnail_url ~ '^https://www\.themealdb\.com/'
  ),
  instructions text,
  ingredients jsonb not null default '[]'::jsonb
    check (jsonb_typeof(ingredients) = 'array'),
  created_at timestamptz not null default now()
);

create index meal_plan_entries_workspace_date_idx
  on public.meal_plan_entries (workspace_id, planned_on, meal_type);

create or replace function public.enforce_meal_plan_entry_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_kind text;
begin
  if tg_op = 'UPDATE'
     and (
       new.workspace_id is distinct from old.workspace_id
       or new.created_by_membership_id is distinct from old.created_by_membership_id
     ) then
    raise exception 'Meal plan workspace and creator cannot be changed';
  end if;

  select w.kind
    into v_workspace_kind
  from public.workspaces w
  where w.id = new.workspace_id;

  if v_workspace_kind is distinct from 'household' then
    raise exception 'Meal plans are only available for households';
  end if;

  if not public.active_membership_belongs_to_workspace(
    new.created_by_membership_id,
    new.workspace_id
  ) then
    raise exception 'Meal plan creator must be an active household member';
  end if;

  if tg_op = 'INSERT'
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_workspace_membership_user(new.created_by_membership_id) then
    raise exception 'Meal plan creator must be the current user';
  end if;

  return new;
end;
$$;

create trigger meal_plan_entry_scope_guard
before insert or update of workspace_id, created_by_membership_id
on public.meal_plan_entries
for each row execute function public.enforce_meal_plan_entry_scope();

alter table public.meal_plan_entries enable row level security;

create policy meal_plan_entries_select_scope
  on public.meal_plan_entries for select to authenticated
  using (
    public.has_workspace_permission(workspace_id, 'food:read')
  );

create policy meal_plan_entries_insert_scope
  on public.meal_plan_entries for insert to authenticated
  with check (
    public.has_workspace_permission(workspace_id, 'food:manage')
    and public.is_workspace_membership_user(created_by_membership_id)
  );

create policy meal_plan_entries_delete_scope
  on public.meal_plan_entries for delete to authenticated
  using (
    public.has_workspace_permission(workspace_id, 'food:manage')
  );

grant select, insert, delete on public.meal_plan_entries to authenticated;
grant all on public.meal_plan_entries to service_role;

revoke all on function public.enforce_meal_plan_entry_scope() from public;

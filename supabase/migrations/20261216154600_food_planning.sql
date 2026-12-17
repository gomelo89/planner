insert into public.permissions (code, scope, description)
values
  ('food:read', 'workspace', 'Consultar la lista de mercado del hogar'),
  ('food:manage', 'workspace', 'Administrar la lista de mercado del hogar')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.workspaces w on w.id = r.workspace_id and w.kind = 'household'
join public.permissions p on p.code in ('food:read', 'food:manage')
where r.scope = 'workspace'
  and r.code in ('admin', 'member')
on conflict (role_id, permission_code) do nothing;

create or replace function public.seed_household_food_permissions_for_member_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.scope = 'workspace'
     and new.code = 'member'
     and exists (
       select 1
       from public.workspaces w
       where w.id = new.workspace_id
         and w.kind = 'household'
     ) then
    insert into public.role_permissions (role_id, permission_code)
    select new.id, p.code
    from public.permissions p
    where p.code in ('food:read', 'food:manage')
    on conflict (role_id, permission_code) do nothing;
  end if;

  return new;
end;
$$;

create trigger household_food_permissions_for_member_role
after insert on public.roles
for each row execute function public.seed_household_food_permissions_for_member_role();

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  period_start date not null check (extract(day from period_start) = 1),
  created_by_membership_id uuid not null references public.workspace_memberships (id),
  name text not null check (length(btrim(name)) between 1 and 100),
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  unit text not null default 'unidad' check (length(btrim(unit)) between 1 and 24),
  is_purchased boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index shopping_list_items_month_name_unique
  on public.shopping_list_items (workspace_id, period_start, lower(name));

create index shopping_list_items_month_idx
  on public.shopping_list_items (workspace_id, period_start, name);

create trigger shopping_list_items_set_updated_at
before update on public.shopping_list_items
for each row execute function public.set_updated_at();

create or replace function public.enforce_shopping_list_item_scope()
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
    raise exception 'Shopping item workspace and creator cannot be changed';
  end if;

  select w.kind
    into v_workspace_kind
  from public.workspaces w
  where w.id = new.workspace_id;

  if v_workspace_kind is distinct from 'household' then
    raise exception 'Shopping lists are only available for households';
  end if;

  if extract(day from new.period_start) <> 1 then
    raise exception 'Shopping list period must start on the first day of a month';
  end if;

  if not public.active_membership_belongs_to_workspace(
    new.created_by_membership_id,
    new.workspace_id
  ) then
    raise exception 'Shopping item creator must be an active household member';
  end if;

  if tg_op = 'INSERT'
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_workspace_membership_user(new.created_by_membership_id) then
    raise exception 'Shopping item creator must be the current user';
  end if;

  return new;
end;
$$;

create trigger shopping_list_item_scope_guard
before insert or update of workspace_id, period_start, created_by_membership_id
on public.shopping_list_items
for each row execute function public.enforce_shopping_list_item_scope();

alter table public.shopping_list_items enable row level security;

create policy shopping_list_items_select_scope
  on public.shopping_list_items for select to authenticated
  using (
    public.has_workspace_permission(workspace_id, 'food:read')
  );

create policy shopping_list_items_insert_scope
  on public.shopping_list_items for insert to authenticated
  with check (
    public.has_workspace_permission(workspace_id, 'food:manage')
    and public.is_workspace_membership_user(created_by_membership_id)
  );

create policy shopping_list_items_update_scope
  on public.shopping_list_items for update to authenticated
  using (
    public.has_workspace_permission(workspace_id, 'food:manage')
  )
  with check (
    public.has_workspace_permission(workspace_id, 'food:manage')
  );

create policy shopping_list_items_delete_scope
  on public.shopping_list_items for delete to authenticated
  using (
    public.has_workspace_permission(workspace_id, 'food:manage')
  );

grant select, insert, update, delete on public.shopping_list_items to authenticated;
grant all on public.shopping_list_items to service_role;

revoke all on function public.seed_household_food_permissions_for_member_role() from public;
revoke all on function public.enforce_shopping_list_item_scope() from public;

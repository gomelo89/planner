-- Initial schema for the planner and household/business finance MVP.
-- Apply only after reviewing the schema and bootstrap instructions at the end.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.personal_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  default_currency char(3) not null default 'COP' check (default_currency = 'COP'),
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('household', 'business')),
  name text not null check (length(trim(name)) > 0),
  default_currency char(3) not null default 'COP' check (default_currency = 'COP'),
  created_by_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.permissions (
  code text primary key,
  scope text not null check (scope in ('global', 'workspace')),
  description text not null
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('global', 'workspace')),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  code text not null,
  name text not null,
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  check (
    (scope = 'global' and workspace_id is null)
    or (scope = 'workspace' and workspace_id is not null)
  )
);

create unique index roles_global_code_unique
  on public.roles (code)
  where scope = 'global';

create unique index roles_workspace_code_unique
  on public.roles (workspace_id, code)
  where scope = 'workspace';

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_code text not null references public.permissions (code),
  primary key (role_id, permission_code)
);

create table public.user_global_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null references public.roles (id),
  granted_by_user_id uuid not null references public.profiles (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create table public.workspace_memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null references public.roles (id),
  status text not null default 'active'
    check (status in ('pending', 'active', 'suspended', 'revoked')),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index workspace_memberships_user_status_idx
  on public.workspace_memberships (user_id, status);

create or replace function public.guard_workspace_kind_and_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind
     or new.default_currency is distinct from old.default_currency then
    raise exception 'Workspace kind and default currency cannot be changed';
  end if;
  return new;
end;
$$;

create trigger workspace_kind_currency_guard
before update of kind, default_currency on public.workspaces
for each row execute function public.guard_workspace_kind_and_currency();

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  personal_account_id uuid references public.personal_accounts (id) on delete cascade,
  parent_category_id uuid references public.categories (id),
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('income', 'expense')),
  created_at timestamptz not null default now(),
  check ((workspace_id is null) <> (personal_account_id is null))
);

create index categories_parent_idx on public.categories (parent_category_id);

create unique index categories_workspace_name_unique
  on public.categories (workspace_id, lower(name), kind)
  where workspace_id is not null;

create unique index categories_personal_name_unique
  on public.categories (personal_account_id, lower(name), kind)
  where personal_account_id is not null;

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  personal_account_id uuid not null
    references public.personal_accounts (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  opening_balance numeric(14, 2) not null default 0 check (opening_balance >= 0),
  currency_code char(3) not null check (currency_code in ('COP', 'USD')),
  created_at timestamptz not null default now(),
  unique (personal_account_id, name)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  personal_account_id uuid references public.personal_accounts (id) on delete cascade,
  assignee_membership_id uuid references public.workspace_memberships (id),
  created_by_membership_id uuid references public.workspace_memberships (id),
  title text not null check (length(trim(title)) > 0),
  description text,
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'done', 'cancelled')),
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((workspace_id is null) <> (personal_account_id is null))
);

create index tasks_workspace_due_idx
  on public.tasks (workspace_id, due_at)
  where workspace_id is not null;

create index tasks_personal_due_idx
  on public.tasks (personal_account_id, due_at)
  where personal_account_id is not null;

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  personal_account_id uuid references public.personal_accounts (id) on delete cascade,
  financial_account_id uuid references public.financial_accounts (id),
  category_id uuid not null references public.categories (id),
  created_by_membership_id uuid references public.workspace_memberships (id),
  responsible_membership_id uuid references public.workspace_memberships (id),
  paid_by_membership_id uuid references public.workspace_memberships (id),
  related_task_id uuid references public.tasks (id),
  direction text not null check (direction in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  currency_code char(3) not null check (currency_code in ('COP', 'USD')),
  occurred_on date not null default current_date,
  note text,
  status text not null default 'active' check (status in ('active', 'voided')),
  voided_at timestamptz,
  voided_by_user_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((workspace_id is null) <> (personal_account_id is null)),
  check (
    (status = 'active' and voided_at is null and voided_by_user_id is null)
    or (status = 'voided' and voided_at is not null and voided_by_user_id is not null)
  )
);

create index transactions_workspace_date_idx
  on public.transactions (workspace_id, occurred_on desc)
  where workspace_id is not null;

create index transactions_personal_date_idx
  on public.transactions (personal_account_id, occurred_on desc)
  where personal_account_id is not null;

create index transactions_category_idx on public.transactions (category_id);

create table public.workspace_transaction_payments (
  workspace_transaction_id uuid primary key references public.transactions (id),
  financial_account_id uuid not null references public.financial_accounts (id),
  amount numeric(14, 2) not null check (amount > 0),
  currency_code char(3) not null check (currency_code in ('COP', 'USD')),
  occurred_on date not null,
  status text not null default 'active' check (status in ('active', 'voided')),
  voided_at timestamptz,
  voided_by_user_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (
    (status = 'active' and voided_at is null and voided_by_user_id is null)
    or (status = 'voided' and voided_at is not null and voided_by_user_id is not null)
  )
);

create index workspace_transaction_payments_account_idx
  on public.workspace_transaction_payments (financial_account_id, occurred_on desc);

create or replace function public.guard_financial_account_currency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.currency_code is distinct from old.currency_code then
    raise exception 'Create a new financial account to change its currency';
  end if;

  if new.opening_balance is distinct from old.opening_balance
     and exists (
       select 1
       from public.transactions t
       where t.financial_account_id = old.id
     ) then
    raise exception 'Opening balance cannot change after transactions are recorded';
  end if;

  return new;
end;
$$;

create trigger financial_account_currency_guard
before update of currency_code, opening_balance on public.financial_accounts
for each row execute function public.guard_financial_account_currency();

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  personal_account_id uuid references public.personal_accounts (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  amount_limit numeric(14, 2) not null check (amount_limit > 0),
  currency_code char(3) not null check (currency_code in ('COP', 'USD')),
  period_start date not null,
  period_end date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((workspace_id is null) <> (personal_account_id is null)),
  check (
    period_start = date_trunc('month', period_start::timestamp)::date
    and period_end = (period_start + interval '1 month' - interval '1 day')::date
  )
);

create index budgets_workspace_period_idx
  on public.budgets (workspace_id, period_start, period_end)
  where workspace_id is not null;

create index budgets_personal_period_idx
  on public.budgets (personal_account_id, period_start, period_end)
  where personal_account_id is not null;

create unique index budgets_workspace_category_month_unique
  on public.budgets (workspace_id, category_id, currency_code, period_start)
  where workspace_id is not null;

create unique index budgets_personal_category_month_unique
  on public.budgets (personal_account_id, category_id, currency_code, period_start)
  where personal_account_id is not null;

insert into public.permissions (code, scope, description) values
  ('global:users.manage', 'global', 'Invitar usuarios y administrar perfiles'),
  ('global:workspaces.manage', 'global', 'Crear espacios y asignar sus administradores'),
  ('global:roles.assign_admin', 'global', 'Asignar roles de administrador a espacios'),
  ('members:read', 'workspace', 'Ver miembros del espacio'),
  ('members:manage', 'workspace', 'Invitar y gestionar miembros del espacio'),
  ('workspace:update', 'workspace', 'Actualizar configuración del espacio'),
  ('categories:read', 'workspace', 'Ver categorías compartidas'),
  ('categories:manage', 'workspace', 'Administrar categorías compartidas'),
  ('transactions:read', 'workspace', 'Ver movimientos compartidos'),
  ('transactions:create', 'workspace', 'Crear movimientos compartidos'),
  ('transactions:update:any', 'workspace', 'Editar cualquier movimiento del espacio'),
  ('transactions:update:own', 'workspace', 'Editar movimientos creados por la persona'),
  ('transactions:void', 'workspace', 'Anular movimientos sin borrarlos'),
  ('budgets:read', 'workspace', 'Ver presupuestos compartidos'),
  ('budgets:manage', 'workspace', 'Administrar presupuestos compartidos'),
  ('tasks:read', 'workspace', 'Ver tareas compartidas'),
  ('tasks:create', 'workspace', 'Crear tareas compartidas'),
  ('tasks:update:own', 'workspace', 'Editar tareas propias o asignadas'),
  ('tasks:manage', 'workspace', 'Administrar todas las tareas del espacio');

insert into public.roles (scope, workspace_id, code, name, is_system)
values ('global', null, 'superadmin', 'Superadministrador', true);

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in (
  'global:users.manage',
  'global:workspaces.manage',
  'global:roles.assign_admin'
)
where r.scope = 'global' and r.code = 'superadmin';

create or replace function public.has_global_permission(p_permission_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_global_roles ugr
    join public.roles r on r.id = ugr.role_id and r.scope = 'global'
    join public.role_permissions rp on rp.role_id = r.id
    where ugr.user_id = auth.uid()
      and rp.permission_code = p_permission_code
  );
$$;

create or replace function public.has_workspace_permission(
  p_workspace_id uuid,
  p_permission_code text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_memberships wm
    join public.roles r
      on r.id = wm.role_id
     and r.scope = 'workspace'
     and r.workspace_id = wm.workspace_id
    join public.role_permissions rp on rp.role_id = r.id
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and wm.status = 'active'
      and rp.permission_code = p_permission_code
  );
$$;

create or replace function public.owns_personal_account(p_personal_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.personal_accounts pa
    where pa.id = p_personal_account_id
      and pa.user_id = auth.uid()
  );
$$;

create or replace function public.owns_financial_account(p_financial_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.financial_accounts fa
    join public.personal_accounts pa on pa.id = fa.personal_account_id
    where fa.id = p_financial_account_id
      and pa.user_id = auth.uid()
  );
$$;

create or replace function public.can_link_household_transaction_payment(
  p_workspace_transaction_id uuid,
  p_financial_account_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.transactions t
    join public.workspaces w
      on w.id = t.workspace_id
     and w.kind = 'household'
    join public.workspace_memberships payer
      on payer.id = t.paid_by_membership_id
     and payer.workspace_id = t.workspace_id
     and payer.status = 'active'
    join public.financial_accounts fa
      on fa.id = p_financial_account_id
     and fa.currency_code = t.currency_code
    join public.personal_accounts pa
      on pa.id = fa.personal_account_id
     and pa.user_id = payer.user_id
    where t.id = p_workspace_transaction_id
      and t.direction = 'expense'
      and t.status = 'active'
      and (
        coalesce(auth.role(), '') = 'service_role'
        or payer.user_id = auth.uid()
      )
  );
$$;

create or replace function public.is_workspace_membership_user(p_membership_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_memberships wm
    where wm.id = p_membership_id
      and wm.user_id = auth.uid()
      and wm.status = 'active'
  );
$$;

create or replace function public.membership_belongs_to_workspace(
  p_membership_id uuid,
  p_workspace_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_memberships wm
    where wm.id = p_membership_id
      and wm.workspace_id = p_workspace_id
  );
$$;

create or replace function public.active_membership_belongs_to_workspace(
  p_membership_id uuid,
  p_workspace_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_memberships wm
    where wm.id = p_membership_id
      and wm.workspace_id = p_workspace_id
      and wm.status = 'active'
  );
$$;

create or replace function public.shares_workspace_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_memberships mine
    join public.workspace_memberships theirs
      on theirs.workspace_id = mine.workspace_id
     and theirs.user_id = p_user_id
    where mine.user_id = auth.uid()
      and mine.status = 'active'
      and theirs.status = 'active'
  );
$$;

create or replace function public.can_assign_workspace_role(
  p_workspace_id uuid,
  p_role_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace_kind text;
  v_role_code text;
begin
  if public.has_global_permission('global:roles.assign_admin') then
    return true;
  end if;

  if not public.has_workspace_permission(p_workspace_id, 'members:manage') then
    return false;
  end if;

  select w.kind, r.code
    into v_workspace_kind, v_role_code
  from public.workspaces w
  join public.roles r
    on r.workspace_id = w.id
   and r.scope = 'workspace'
  where w.id = p_workspace_id
    and r.id = p_role_id;

  if not found then
    return false;
  end if;

  return not (v_workspace_kind = 'business' and v_role_code = 'admin');
end;
$$;

create or replace function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      pg_catalog.split_part(coalesce(new.email, ''), '@', 1),
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.create_profile_for_auth_user();

create or replace function public.seed_personal_account_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_personal_account_id uuid;
begin
  insert into public.personal_accounts (user_id)
  values (new.id)
  returning id into v_personal_account_id;

  insert into public.financial_accounts (
    personal_account_id,
    name,
    opening_balance,
    currency_code
  )
  values (v_personal_account_id, 'Efectivo COP', 0, 'COP');

  return new;
end;
$$;

create trigger on_profile_created_seed_personal_account
after insert on public.profiles
for each row execute function public.seed_personal_account_for_profile();

create or replace function public.seed_workspace_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_role_id uuid;
  v_member_role_id uuid;
begin
  insert into public.roles (scope, workspace_id, code, name, is_system)
  values ('workspace', new.id, 'admin', 'Administrador', true)
  returning id into v_admin_role_id;

  insert into public.roles (scope, workspace_id, code, name, is_system)
  values ('workspace', new.id, 'member', 'Miembro', true)
  returning id into v_member_role_id;

  insert into public.role_permissions (role_id, permission_code)
  select v_admin_role_id, p.code
  from public.permissions p
  where p.scope = 'workspace';

  insert into public.role_permissions (role_id, permission_code)
  select v_member_role_id, p.code
  from public.permissions p
  where p.code in (
    'members:read',
    'categories:read',
    'transactions:read',
    'transactions:create',
    'budgets:read',
    'tasks:read',
    'tasks:create',
    'tasks:update:own'
  )
  or (
    new.kind = 'household'
    and p.code = 'transactions:update:any'
  )
  or (
    new.kind = 'business'
    and p.code = 'transactions:update:own'
  );

  return new;
end;
$$;

create trigger on_workspace_created
after insert on public.workspaces
for each row execute function public.seed_workspace_roles();

create or replace function public.enforce_membership_role_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_workspace_id uuid;
  v_role_scope text;
begin
  if tg_op = 'UPDATE'
     and (
       new.workspace_id is distinct from old.workspace_id
       or new.user_id is distinct from old.user_id
     ) then
    raise exception 'Membership workspace and user cannot be changed';
  end if;

  select r.workspace_id, r.scope
    into v_role_workspace_id, v_role_scope
  from public.roles r
  where r.id = new.role_id;

  if not found
     or v_role_scope <> 'workspace'
     or v_role_workspace_id is distinct from new.workspace_id then
    raise exception 'Membership role must belong to the same workspace';
  end if;

  if coalesce(auth.role(), '') <> 'service_role'
     and not public.can_assign_workspace_role(new.workspace_id, new.role_id) then
    raise exception 'You cannot assign this role in this workspace';
  end if;

  return new;
end;
$$;

create trigger workspace_membership_role_scope
before insert or update of workspace_id, role_id on public.workspace_memberships
for each row execute function public.enforce_membership_role_scope();

create or replace function public.enforce_category_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent_workspace_id uuid;
  v_parent_personal_id uuid;
  v_parent_kind text;
  v_parent_parent_id uuid;
begin
  if (new.workspace_id is null) = (new.personal_account_id is null) then
    raise exception 'A category must belong to exactly one workspace or personal account';
  end if;

  if tg_op = 'UPDATE'
     and (
       new.workspace_id is distinct from old.workspace_id
       or new.personal_account_id is distinct from old.personal_account_id
     ) then
    raise exception 'Category scope cannot be changed';
  end if;

  if new.parent_category_id is null then
    if exists (
      select 1 from public.categories child
      where child.parent_category_id = new.id
        and child.kind <> new.kind
    ) then
      raise exception 'A parent category and its children must have the same kind';
    end if;
    return new;
  end if;

  if new.parent_category_id = new.id
     or exists (
       select 1 from public.categories child
       where child.parent_category_id = new.id
     ) then
    raise exception 'Category hierarchy supports one parent level';
  end if;

  select c.workspace_id, c.personal_account_id, c.kind, c.parent_category_id
    into v_parent_workspace_id, v_parent_personal_id, v_parent_kind, v_parent_parent_id
  from public.categories c
  where c.id = new.parent_category_id;

  if not found
     or v_parent_parent_id is not null
     or v_parent_workspace_id is distinct from new.workspace_id
     or v_parent_personal_id is distinct from new.personal_account_id
     or v_parent_kind is distinct from new.kind then
    raise exception 'Parent category must be a root category of the same scope and kind';
  end if;

  return new;
end;
$$;

create trigger category_scope_guard
before insert or update of workspace_id, personal_account_id, parent_category_id, kind
on public.categories
for each row execute function public.enforce_category_scope();

create or replace function public.enforce_task_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and (
       new.workspace_id is distinct from old.workspace_id
       or new.personal_account_id is distinct from old.personal_account_id
       or new.created_by_membership_id is distinct from old.created_by_membership_id
     ) then
    raise exception 'Task scope and creator cannot be changed';
  end if;

  if (new.workspace_id is null) = (new.personal_account_id is null) then
    raise exception 'A task must belong to exactly one workspace or personal account';
  end if;

  if new.workspace_id is null then
    if new.assignee_membership_id is not null or new.created_by_membership_id is not null then
      raise exception 'Personal tasks cannot reference workspace memberships';
    end if;
  else
    if new.created_by_membership_id is null then
      raise exception 'Workspace tasks require a creator membership';
    end if;
    if not public.membership_belongs_to_workspace(new.created_by_membership_id, new.workspace_id) then
      raise exception 'Task creator must be an active member of the workspace';
    end if;
    if new.assignee_membership_id is not null
       and not public.membership_belongs_to_workspace(new.assignee_membership_id, new.workspace_id) then
      raise exception 'Task assignee must be an active member of the workspace';
    end if;
    if new.assignee_membership_id is not null then
      if tg_op = 'INSERT' then
        if not public.active_membership_belongs_to_workspace(new.assignee_membership_id, new.workspace_id) then
          raise exception 'Task assignee must be active in the workspace';
        end if;
      elsif new.assignee_membership_id is distinct from old.assignee_membership_id
            and not public.active_membership_belongs_to_workspace(new.assignee_membership_id, new.workspace_id) then
        raise exception 'Task assignee must be active in the workspace';
      end if;
    end if;
    if tg_op = 'INSERT'
       and coalesce(auth.role(), '') <> 'service_role'
       and not public.is_workspace_membership_user(new.created_by_membership_id) then
      raise exception 'Task creator must be the current user';
    end if;
  end if;

  return new;
end;
$$;

create trigger task_scope_guard
before insert or update of workspace_id, personal_account_id, created_by_membership_id, assignee_membership_id
on public.tasks
for each row execute function public.enforce_task_scope();

create or replace function public.enforce_transaction_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_kind text;
  v_workspace_currency char(3);
  v_account_personal_id uuid;
  v_account_currency char(3);
  v_category_workspace_id uuid;
  v_category_personal_id uuid;
  v_category_kind text;
  v_task_workspace_id uuid;
  v_task_personal_id uuid;
begin
  if tg_op = 'UPDATE'
     and (
       new.workspace_id is distinct from old.workspace_id
       or new.personal_account_id is distinct from old.personal_account_id
       or new.created_by_membership_id is distinct from old.created_by_membership_id
     ) then
    raise exception 'Transaction scope and creator cannot be changed';
  end if;

  if (new.workspace_id is null) = (new.personal_account_id is null) then
    raise exception 'A transaction must belong to exactly one workspace or personal account';
  end if;

  select c.workspace_id, c.personal_account_id, c.kind
    into v_category_workspace_id, v_category_personal_id, v_category_kind
  from public.categories c
  where c.id = new.category_id;

  if new.workspace_id is not null then
    select w.kind, w.default_currency
      into v_workspace_kind, v_workspace_currency
    from public.workspaces w
    where w.id = new.workspace_id;

    if new.financial_account_id is not null
       or new.currency_code <> v_workspace_currency
       or v_category_workspace_id is distinct from new.workspace_id
       or v_category_personal_id is not null
       or v_category_kind <> new.direction then
      raise exception 'Workspace transaction currency, account, or category does not match its workspace';
    end if;

    if new.created_by_membership_id is null
       or not public.membership_belongs_to_workspace(new.created_by_membership_id, new.workspace_id) then
      raise exception 'Workspace transaction requires an active creator membership';
    end if;

    if tg_op = 'INSERT'
       and coalesce(auth.role(), '') <> 'service_role'
       and not public.is_workspace_membership_user(new.created_by_membership_id) then
      raise exception 'Transaction creator must be the current user';
    end if;

    if v_workspace_kind = 'household'
       and new.direction = 'expense'
       and new.responsible_membership_id is null then
      raise exception 'Household expenses require a responsible member';
    end if;

    if new.responsible_membership_id is not null
       and not public.membership_belongs_to_workspace(new.responsible_membership_id, new.workspace_id) then
      raise exception 'Responsible member must belong to the transaction workspace';
    end if;
    if new.responsible_membership_id is not null then
      if tg_op = 'INSERT' then
        if not public.active_membership_belongs_to_workspace(new.responsible_membership_id, new.workspace_id) then
          raise exception 'Responsible member must be active in the transaction workspace';
        end if;
      elsif new.responsible_membership_id is distinct from old.responsible_membership_id
            and not public.active_membership_belongs_to_workspace(new.responsible_membership_id, new.workspace_id) then
        raise exception 'Responsible member must be active in the transaction workspace';
      end if;
    end if;

    if new.paid_by_membership_id is not null
       and not public.membership_belongs_to_workspace(new.paid_by_membership_id, new.workspace_id) then
      raise exception 'Payer must belong to the transaction workspace';
    end if;
    if new.paid_by_membership_id is not null then
      if tg_op = 'INSERT' then
        if not public.active_membership_belongs_to_workspace(new.paid_by_membership_id, new.workspace_id) then
          raise exception 'Payer must be active in the transaction workspace';
        end if;
      elsif new.paid_by_membership_id is distinct from old.paid_by_membership_id
            and not public.active_membership_belongs_to_workspace(new.paid_by_membership_id, new.workspace_id) then
        raise exception 'Payer must be active in the transaction workspace';
      end if;
    end if;

    if tg_op = 'UPDATE'
       and exists (
         select 1
         from public.workspace_transaction_payments payment
         where payment.workspace_transaction_id = new.id
       )
       and (
         v_workspace_kind <> 'household'
         or new.direction <> 'expense'
         or not exists (
           select 1
           from public.workspace_transaction_payments payment
           join public.financial_accounts fa
             on fa.id = payment.financial_account_id
           join public.personal_accounts pa
             on pa.id = fa.personal_account_id
           join public.workspace_memberships payer
             on payer.id = new.paid_by_membership_id
            and payer.workspace_id = new.workspace_id
           where payment.workspace_transaction_id = new.id
             and pa.user_id = payer.user_id
             and fa.currency_code = new.currency_code
         )
       ) then
      raise exception 'Linked household payment must remain an expense paid from the payer account';
    end if;
  else
    if new.financial_account_id is null
       or new.created_by_membership_id is not null
       or new.responsible_membership_id is not null
       or new.paid_by_membership_id is not null then
      raise exception 'Personal transactions require a personal financial account and no workspace memberships';
    end if;

    select fa.personal_account_id, fa.currency_code
      into v_account_personal_id, v_account_currency
    from public.financial_accounts fa
    where fa.id = new.financial_account_id;

    if v_account_personal_id is distinct from new.personal_account_id
       or v_account_currency <> new.currency_code
       or v_category_personal_id is distinct from new.personal_account_id
       or v_category_workspace_id is not null then
      raise exception 'Personal transaction account, currency, or category does not match its owner';
    end if;
  end if;

  if new.related_task_id is not null then
    select t.workspace_id, t.personal_account_id
      into v_task_workspace_id, v_task_personal_id
    from public.tasks t
    where t.id = new.related_task_id;

    if v_task_workspace_id is distinct from new.workspace_id
       or v_task_personal_id is distinct from new.personal_account_id then
      raise exception 'Related task must belong to the same scope as the transaction';
    end if;
  end if;

  return new;
end;
$$;

create trigger transaction_scope_guard
before insert or update of workspace_id, personal_account_id, financial_account_id,
  category_id, created_by_membership_id, responsible_membership_id, paid_by_membership_id,
  related_task_id, currency_code, direction, amount, occurred_on
on public.transactions
for each row execute function public.enforce_transaction_scope();

create or replace function public.enforce_workspace_transaction_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount numeric(14, 2);
  v_currency_code char(3);
  v_occurred_on date;
  v_status text;
  v_voided_at timestamptz;
  v_voided_by_user_id uuid;
begin
  if tg_op = 'DELETE' then
    raise exception 'Household payment links cannot be edited or deleted';
  end if;

  if tg_op = 'UPDATE' then
    if new.workspace_transaction_id is distinct from old.workspace_transaction_id
       or new.financial_account_id is distinct from old.financial_account_id then
      raise exception 'Household payment link identities cannot be changed';
    end if;

    select t.amount, t.currency_code, t.occurred_on, t.status, t.voided_at, t.voided_by_user_id
      into v_amount, v_currency_code, v_occurred_on, v_status, v_voided_at, v_voided_by_user_id
    from public.transactions t
    where t.id = new.workspace_transaction_id;

    if new.amount is distinct from v_amount
       or new.currency_code is distinct from v_currency_code
       or new.occurred_on is distinct from v_occurred_on
       or new.status is distinct from v_status
       or new.voided_at is distinct from v_voided_at
       or new.voided_by_user_id is distinct from v_voided_by_user_id then
      raise exception 'Household payment details must match the linked expense';
    end if;
    return new;
  end if;

  if not public.can_link_household_transaction_payment(
    new.workspace_transaction_id,
    new.financial_account_id
  ) then
    raise exception 'Only the household expense payer can link their matching personal wallet';
  end if;

  select t.amount, t.currency_code, t.occurred_on, t.status, t.voided_at, t.voided_by_user_id
    into v_amount, v_currency_code, v_occurred_on, v_status, v_voided_at, v_voided_by_user_id
  from public.transactions t
  where t.id = new.workspace_transaction_id;

  new.amount := v_amount;
  new.currency_code := v_currency_code;
  new.occurred_on := v_occurred_on;
  new.status := v_status;
  new.voided_at := v_voided_at;
  new.voided_by_user_id := v_voided_by_user_id;
  return new;
end;
$$;

create trigger workspace_transaction_payment_guard
before insert or update or delete on public.workspace_transaction_payments
for each row execute function public.enforce_workspace_transaction_payment();

create or replace function public.sync_workspace_transaction_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'voided' then
    update public.workspace_transaction_payments
    set status = 'voided',
        voided_at = new.voided_at,
        voided_by_user_id = new.voided_by_user_id
    where workspace_transaction_id = new.id
      and status = 'active';
  else
    update public.workspace_transaction_payments
    set amount = new.amount,
        currency_code = new.currency_code,
        occurred_on = new.occurred_on
    where workspace_transaction_id = new.id
      and status = 'active';
  end if;
  return new;
end;
$$;

create trigger workspace_transaction_payment_sync
after update of amount, currency_code, occurred_on, status on public.transactions
for each row execute function public.sync_workspace_transaction_payment();

create or replace function public.guard_transaction_void()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'active' then
      raise exception 'Transactions must be created active';
    end if;
    return new;
  end if;

  if old.status = 'voided' then
    raise exception 'Voided transactions are immutable';
  end if;

  if old.status = new.status then
    if old.voided_at is distinct from new.voided_at
       or old.voided_by_user_id is distinct from new.voided_by_user_id then
      raise exception 'Void audit fields cannot be edited directly';
    end if;
    return new;
  end if;

  if old.status <> 'active' or new.status <> 'voided' then
    raise exception 'Voided transactions cannot be restored or deleted';
  end if;

  if new.workspace_id is null then
    if not public.owns_personal_account(new.personal_account_id) then
      raise exception 'Only the personal account owner can void a personal transaction';
    end if;
  elsif not public.has_workspace_permission(new.workspace_id, 'transactions:void') then
    raise exception 'Only a workspace administrator can void a shared transaction';
  end if;

  new.voided_at := now();
  new.voided_by_user_id := auth.uid();
  return new;
end;
$$;

create trigger transaction_void_guard
before insert or update on public.transactions
for each row execute function public.guard_transaction_void();

create or replace function public.enforce_budget_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_currency char(3);
  v_category_workspace_id uuid;
  v_category_personal_id uuid;
  v_category_kind text;
begin
  if (new.workspace_id is null) = (new.personal_account_id is null) then
    raise exception 'A budget must belong to exactly one workspace or personal account';
  end if;

  select c.workspace_id, c.personal_account_id, c.kind
    into v_category_workspace_id, v_category_personal_id, v_category_kind
  from public.categories c
  where c.id = new.category_id;

  if new.workspace_id is not null then
    select w.default_currency into v_workspace_currency
    from public.workspaces w
    where w.id = new.workspace_id;

    if v_category_workspace_id is distinct from new.workspace_id
       or v_category_personal_id is not null
       or v_category_kind <> 'expense'
       or new.currency_code <> v_workspace_currency then
      raise exception 'Workspace budget category or currency does not match its workspace';
    end if;
  elsif v_category_personal_id is distinct from new.personal_account_id
        or v_category_workspace_id is not null
        or v_category_kind <> 'expense' then
    raise exception 'Personal budget category does not match its owner';
  end if;

  return new;
end;
$$;

create trigger budget_scope_guard
before insert or update of workspace_id, personal_account_id, category_id, currency_code
on public.budgets
for each row execute function public.enforce_budget_scope();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

create trigger transactions_set_updated_at
before update on public.transactions
for each row execute function public.set_updated_at();

create trigger budgets_set_updated_at
before update on public.budgets
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.personal_accounts enable row level security;
alter table public.workspaces enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_global_roles enable row level security;
alter table public.workspace_memberships enable row level security;
alter table public.categories enable row level security;
alter table public.financial_accounts enable row level security;
alter table public.workspace_transaction_payments enable row level security;
alter table public.tasks enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

create policy profiles_select_self_or_shared_member
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or public.shares_workspace_with(id)
    or public.has_global_permission('global:users.manage')
  );

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy personal_accounts_select_owner
  on public.personal_accounts for select to authenticated
  using (user_id = auth.uid());

create policy personal_accounts_insert_owner
  on public.personal_accounts for insert to authenticated
  with check (user_id = auth.uid());

create policy personal_accounts_update_owner
  on public.personal_accounts for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy workspaces_select_member_or_superadmin
  on public.workspaces for select to authenticated
  using (
    public.has_workspace_permission(id, 'members:read')
    or public.has_global_permission('global:workspaces.manage')
  );

create policy workspaces_insert_superadmin
  on public.workspaces for insert to authenticated
  with check (
    created_by_user_id = auth.uid()
    and public.has_global_permission('global:workspaces.manage')
  );

create policy workspaces_update_admin
  on public.workspaces for update to authenticated
  using (
    public.has_global_permission('global:workspaces.manage')
    or public.has_workspace_permission(id, 'workspace:update')
  )
  with check (
    public.has_global_permission('global:workspaces.manage')
    or public.has_workspace_permission(id, 'workspace:update')
  );

create policy permissions_select_authenticated
  on public.permissions for select to authenticated
  using (true);

create policy roles_select_scope
  on public.roles for select to authenticated
  using (
    scope = 'global'
    or public.has_workspace_permission(workspace_id, 'members:read')
  );

create policy role_permissions_select_scope
  on public.role_permissions for select to authenticated
  using (
    exists (
      select 1
      from public.roles r
      where r.id = role_id
        and (
          r.scope = 'global'
          or public.has_workspace_permission(r.workspace_id, 'members:read')
        )
    )
  );

create policy user_global_roles_select_self_or_superadmin
  on public.user_global_roles for select to authenticated
  using (
    user_id = auth.uid()
    or public.has_global_permission('global:users.manage')
  );

create policy user_global_roles_insert_superadmin
  on public.user_global_roles for insert to authenticated
  with check (
    public.has_global_permission('global:roles.assign_admin')
    and exists (
      select 1 from public.roles r
      where r.id = role_id and r.scope = 'global'
    )
  );

create policy user_global_roles_update_superadmin
  on public.user_global_roles for update to authenticated
  using (public.has_global_permission('global:roles.assign_admin'))
  with check (
    public.has_global_permission('global:roles.assign_admin')
    and exists (
      select 1 from public.roles r
      where r.id = role_id and r.scope = 'global'
    )
  );

create policy workspace_memberships_select_self_or_manager
  on public.workspace_memberships for select to authenticated
  using (
    user_id = auth.uid()
    or public.has_workspace_permission(workspace_id, 'members:read')
    or public.has_global_permission('global:workspaces.manage')
  );

create policy workspace_memberships_insert_manager
  on public.workspace_memberships for insert to authenticated
  with check (
    (
      public.has_global_permission('global:workspaces.manage')
      or public.has_workspace_permission(workspace_id, 'members:manage')
    )
    and public.can_assign_workspace_role(workspace_id, role_id)
  );

create policy workspace_memberships_update_manager
  on public.workspace_memberships for update to authenticated
  using (
    public.has_global_permission('global:workspaces.manage')
    or public.has_workspace_permission(workspace_id, 'members:manage')
  )
  with check (
    (
      public.has_global_permission('global:workspaces.manage')
      or public.has_workspace_permission(workspace_id, 'members:manage')
    )
    and public.can_assign_workspace_role(workspace_id, role_id)
  );

create policy categories_select_scope
  on public.categories for select to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'categories:read'))
  );

create policy categories_insert_scope
  on public.categories for insert to authenticated
  with check (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'categories:manage'))
  );

create policy categories_update_scope
  on public.categories for update to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'categories:manage'))
  )
  with check (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'categories:manage'))
  );

create policy financial_accounts_select_owner
  on public.financial_accounts for select to authenticated
  using (public.owns_personal_account(personal_account_id));

create policy financial_accounts_insert_owner
  on public.financial_accounts for insert to authenticated
  with check (public.owns_personal_account(personal_account_id));

create policy financial_accounts_update_owner
  on public.financial_accounts for update to authenticated
  using (public.owns_personal_account(personal_account_id))
  with check (public.owns_personal_account(personal_account_id));

create policy workspace_transaction_payments_select_owner
  on public.workspace_transaction_payments for select to authenticated
  using (public.owns_financial_account(financial_account_id));

create policy workspace_transaction_payments_insert_payer
  on public.workspace_transaction_payments for insert to authenticated
  with check (
    public.owns_financial_account(financial_account_id)
    and public.can_link_household_transaction_payment(
      workspace_transaction_id,
      financial_account_id
    )
  );

create policy transactions_select_scope
  on public.transactions for select to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'transactions:read'))
  );

create policy transactions_insert_scope
  on public.transactions for insert to authenticated
  with check (
    (
      personal_account_id is not null
      and public.owns_personal_account(personal_account_id)
      and status = 'active'
    )
    or (
      workspace_id is not null
      and public.has_workspace_permission(workspace_id, 'transactions:create')
      and status = 'active'
    )
  );

create policy transactions_update_scope
  on public.transactions for update to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (
      workspace_id is not null
      and (
        public.has_workspace_permission(workspace_id, 'transactions:update:any')
        or (
          public.has_workspace_permission(workspace_id, 'transactions:update:own')
          and public.is_workspace_membership_user(created_by_membership_id)
        )
      )
    )
  )
  with check (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (
      workspace_id is not null
      and (
        public.has_workspace_permission(workspace_id, 'transactions:update:any')
        or (
          public.has_workspace_permission(workspace_id, 'transactions:update:own')
          and public.is_workspace_membership_user(created_by_membership_id)
        )
      )
    )
  );

create policy budgets_select_scope
  on public.budgets for select to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'budgets:read'))
  );

create policy budgets_insert_scope
  on public.budgets for insert to authenticated
  with check (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'budgets:manage'))
  );

create policy budgets_update_scope
  on public.budgets for update to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'budgets:manage'))
  )
  with check (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'budgets:manage'))
  );

create policy tasks_select_scope
  on public.tasks for select to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'tasks:read'))
  );

create policy tasks_insert_scope
  on public.tasks for insert to authenticated
  with check (
    (
      personal_account_id is not null
      and public.owns_personal_account(personal_account_id)
    )
    or (
      workspace_id is not null
      and public.has_workspace_permission(workspace_id, 'tasks:create')
      and public.is_workspace_membership_user(created_by_membership_id)
    )
  );

create policy tasks_update_scope
  on public.tasks for update to authenticated
  using (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (
      workspace_id is not null
      and (
        public.has_workspace_permission(workspace_id, 'tasks:manage')
        or (
          public.has_workspace_permission(workspace_id, 'tasks:update:own')
          and (
            public.is_workspace_membership_user(created_by_membership_id)
            or public.is_workspace_membership_user(assignee_membership_id)
          )
        )
      )
    )
  )
  with check (
    (personal_account_id is not null and public.owns_personal_account(personal_account_id))
    or (
      workspace_id is not null
      and (
        public.has_workspace_permission(workspace_id, 'tasks:manage')
        or (
          public.has_workspace_permission(workspace_id, 'tasks:update:own')
          and (
            public.is_workspace_membership_user(created_by_membership_id)
            or public.is_workspace_membership_user(assignee_membership_id)
          )
        )
      )
    )
  );

create view public.budget_progress
with (security_invoker = true)
as
with recursive category_rollup (budget_id, category_id) as (
  select b.id, b.category_id
  from public.budgets b
  union all
  select rollup.budget_id, child.id
  from category_rollup rollup
  join public.categories child on child.parent_category_id = rollup.category_id
),
spend_by_budget as (
  select b.id as budget_id, coalesce(sum(t.amount), 0)::numeric(14, 2) as spent
  from public.budgets b
  join category_rollup rollup on rollup.budget_id = b.id
  left join public.transactions t
    on t.category_id = rollup.category_id
   and t.status = 'active'
   and t.direction = 'expense'
   and t.currency_code = b.currency_code
   and t.occurred_on between b.period_start and b.period_end
   and (
     (b.workspace_id is not null and t.workspace_id = b.workspace_id)
     or (b.personal_account_id is not null and t.personal_account_id = b.personal_account_id)
   )
  group by b.id
),
progress as (
  select
    b.id as budget_id,
    b.workspace_id,
    b.personal_account_id,
    b.category_id,
    b.amount_limit,
    b.currency_code,
    b.period_start,
    b.period_end,
    spend.spent,
    case
      when current_date < b.period_start then 0::numeric
      when current_date > b.period_end then b.amount_limit
      else b.amount_limit
        * ((current_date - b.period_start + 1)::numeric
          / (b.period_end - b.period_start + 1))
    end as expected_spend_to_date
  from public.budgets b
  join spend_by_budget spend on spend.budget_id = b.id
)
select
  progress.*,
  greatest(progress.amount_limit - progress.spent, 0)::numeric(14, 2) as remaining,
  greatest(progress.spent - progress.amount_limit, 0)::numeric(14, 2) as exceeded_by,
  round(100 * progress.spent / progress.amount_limit, 1) as percent_used,
  greatest(progress.amount_limit - progress.expected_spend_to_date, 0)::numeric(14, 2)
    as expected_remaining
from progress;

create view public.financial_account_balances
with (security_invoker = true)
as
with personal_activity as (
  select
    t.financial_account_id,
    sum(case when t.direction = 'income' then t.amount else -t.amount end) as net_amount
  from public.transactions t
  where t.status = 'active'
    and t.personal_account_id is not null
  group by t.financial_account_id
),
household_payments as (
  select p.financial_account_id, sum(p.amount) as paid_amount
  from public.workspace_transaction_payments p
  where p.status = 'active'
  group by p.financial_account_id
)
select
  fa.id as financial_account_id,
  fa.personal_account_id,
  fa.name,
  fa.currency_code,
  fa.opening_balance
    + coalesce(personal_activity.net_amount, 0)
    - coalesce(household_payments.paid_amount, 0) as current_balance
from public.financial_accounts fa
left join personal_activity on personal_activity.financial_account_id = fa.id
left join household_payments on household_payments.financial_account_id = fa.id;

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update on public.personal_accounts to authenticated;
grant select, insert, update on public.workspaces to authenticated;
grant select on public.permissions, public.roles, public.role_permissions to authenticated;
grant select, insert, update on public.user_global_roles to authenticated;
grant select, insert, update on public.workspace_memberships to authenticated;
grant select, insert, update on public.categories to authenticated;
grant select, insert, update on public.financial_accounts to authenticated;
grant select, insert on public.workspace_transaction_payments to authenticated;
grant select, insert, update on public.tasks to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select, insert, update on public.budgets to authenticated;
grant select on public.budget_progress, public.financial_account_balances to authenticated;
grant usage on schema public to service_role;
grant select, insert, update on
  public.profiles,
  public.personal_accounts,
  public.workspaces,
  public.permissions,
  public.roles,
  public.role_permissions,
  public.user_global_roles,
  public.workspace_memberships,
  public.categories,
  public.financial_accounts,
  public.workspace_transaction_payments,
  public.tasks,
  public.transactions,
  public.budgets
to service_role;
grant select on public.budget_progress, public.financial_account_balances to service_role;

revoke all on function public.has_global_permission(text) from public;
revoke all on function public.has_workspace_permission(uuid, text) from public;
revoke all on function public.owns_personal_account(uuid) from public;
revoke all on function public.owns_financial_account(uuid) from public;
revoke all on function public.can_link_household_transaction_payment(uuid, uuid) from public;
revoke all on function public.is_workspace_membership_user(uuid) from public;
revoke all on function public.membership_belongs_to_workspace(uuid, uuid) from public;
revoke all on function public.active_membership_belongs_to_workspace(uuid, uuid) from public;
revoke all on function public.shares_workspace_with(uuid) from public;
revoke all on function public.can_assign_workspace_role(uuid, uuid) from public;

grant execute on function public.has_global_permission(text) to authenticated;
grant execute on function public.has_workspace_permission(uuid, text) to authenticated;
grant execute on function public.owns_personal_account(uuid) to authenticated;
grant execute on function public.owns_financial_account(uuid) to authenticated;
grant execute on function public.can_link_household_transaction_payment(uuid, uuid) to authenticated;
grant execute on function public.is_workspace_membership_user(uuid) to authenticated;
grant execute on function public.membership_belongs_to_workspace(uuid, uuid) to authenticated;
grant execute on function public.active_membership_belongs_to_workspace(uuid, uuid) to authenticated;
grant execute on function public.shares_workspace_with(uuid) to authenticated;
grant execute on function public.can_assign_workspace_role(uuid, uuid) to authenticated;

-- Bootstrap once, after creating the first trusted user through Supabase Auth.
-- Replace the UUID below with that user's auth.users.id and run as a database owner
-- in the Supabase SQL Editor. Never put this assignment in client-side code.
-- insert into public.user_global_roles (user_id, role_id, granted_by_user_id)
-- select '<first-superadmin-user-uuid>'::uuid, r.id, '<first-superadmin-user-uuid>'::uuid
-- from public.roles r
-- where r.scope = 'global' and r.code = 'superadmin';

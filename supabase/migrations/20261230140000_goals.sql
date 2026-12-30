-- Personal goals: checklist progress and wallet-backed savings.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  personal_account_id uuid references public.personal_accounts (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  title text not null check (length(trim(title)) > 0 and length(title) <= 160),
  description text,
  goal_type text not null check (goal_type in ('checklist', 'financial')),
  status text not null default 'active'
    check (status in ('active', 'completed', 'paused', 'cancelled')),
  target_date date,
  target_amount numeric(14, 2) check (target_amount is null or target_amount > 0),
  created_by_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((workspace_id is null) <> (personal_account_id is null)),
  check ((goal_type = 'financial' and target_amount is not null)
    or (goal_type = 'checklist' and target_amount is null))
);

create index goals_personal_status_idx
  on public.goals (personal_account_id, status, target_date)
  where personal_account_id is not null;

create index goals_workspace_status_idx
  on public.goals (workspace_id, status, target_date)
  where workspace_id is not null;

create table public.goal_checklist_items (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (length(trim(title)) > 0 and length(title) <= 160),
  is_completed boolean not null default false,
  completed_at timestamptz,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index goal_checklist_items_goal_idx
  on public.goal_checklist_items (goal_id, position, created_at);

create table public.goal_savings (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  financial_account_id uuid not null references public.financial_accounts (id),
  transaction_id uuid not null unique references public.transactions (id),
  amount numeric(14, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index goal_savings_goal_idx on public.goal_savings (goal_id, created_at desc);

create or replace function public.add_goal_saving(
  p_goal_id uuid,
  p_financial_account_id uuid,
  p_amount numeric,
  p_occurred_on date,
  p_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_goal public.goals%rowtype;
  v_account public.financial_accounts%rowtype;
  v_category_id uuid;
  v_transaction_id uuid;
  v_available numeric := 0;
begin
  select * into v_goal
  from public.goals
  where id = p_goal_id
    and personal_account_id is not null
    and public.owns_personal_account(personal_account_id)
  for update;

  if not found then raise exception 'La meta no pertenece a tu cuenta personal'; end if;
  if v_goal.goal_type <> 'financial' then raise exception 'Solo las metas financieras admiten aportes'; end if;
  if v_goal.status <> 'active' then raise exception 'La meta no está activa'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'El aporte debe ser mayor que cero'; end if;

  select * into v_account
  from public.financial_accounts
  where id = p_financial_account_id
    and personal_account_id = v_goal.personal_account_id
    and public.owns_financial_account(id)
  for update;

  if not found then raise exception 'La billetera no pertenece a tu cuenta personal'; end if;

  select coalesce(v_account.opening_balance, 0)
    + coalesce(sum(case when t.direction = 'income' then t.amount else -t.amount end), 0)
    into v_available
  from public.transactions t
  where t.personal_account_id = v_goal.personal_account_id
    and t.financial_account_id = v_account.id
    and t.status = 'active';

  if p_amount > v_available then
    raise exception 'Saldo insuficiente. Disponible: % %', v_available, v_account.currency_code;
  end if;

  insert into public.categories (personal_account_id, name, kind)
  values (v_goal.personal_account_id, 'Ahorro para metas', 'expense')
  on conflict (personal_account_id, lower(name), kind) where personal_account_id is not null
  do update set name = excluded.name
  returning id into v_category_id;

  insert into public.transactions (
    personal_account_id, financial_account_id, category_id, direction,
    amount, currency_code, occurred_on, note, status
  ) values (
    v_goal.personal_account_id, v_account.id, v_category_id, 'expense',
    p_amount, v_account.currency_code, coalesce(p_occurred_on, current_date),
    coalesce(nullif(trim(p_note), ''), 'Aporte a la meta: ' || v_goal.title), 'active'
  ) returning id into v_transaction_id;

  insert into public.goal_savings (goal_id, financial_account_id, transaction_id, amount)
  values (v_goal.id, v_account.id, v_transaction_id, p_amount);

  return v_transaction_id;
end;
$$;

create trigger goals_set_updated_at
before update on public.goals
for each row execute function public.set_updated_at();

alter table public.goals enable row level security;
alter table public.goal_checklist_items enable row level security;
alter table public.goal_savings enable row level security;

create policy goals_select_scope on public.goals for select to authenticated
using (
  (personal_account_id is not null and public.owns_personal_account(personal_account_id))
  or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'tasks:read'))
);

create policy goals_insert_scope on public.goals for insert to authenticated
with check (
  (personal_account_id is not null and public.owns_personal_account(personal_account_id) and created_by_user_id = auth.uid())
  or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'tasks:create') and created_by_user_id = auth.uid())
);

create policy goals_update_scope on public.goals for update to authenticated
using (
  (personal_account_id is not null and public.owns_personal_account(personal_account_id))
  or (workspace_id is not null and (
    public.has_workspace_permission(workspace_id, 'tasks:manage')
    or (created_by_user_id = auth.uid() and public.has_workspace_permission(workspace_id, 'tasks:update:own'))
  ))
with check (
  (personal_account_id is not null and public.owns_personal_account(personal_account_id))
  or (workspace_id is not null and public.has_workspace_permission(workspace_id, 'tasks:manage'))
);

create policy goal_items_select_scope on public.goal_checklist_items for select to authenticated
using (exists (select 1 from public.goals g where g.id = goal_id and (
  (g.personal_account_id is not null and public.owns_personal_account(g.personal_account_id))
  or (g.workspace_id is not null and public.has_workspace_permission(g.workspace_id, 'tasks:read'))
)));

create policy goal_items_insert_scope on public.goal_checklist_items for insert to authenticated
with check (exists (select 1 from public.goals g where g.id = goal_id and (
  (g.personal_account_id is not null and public.owns_personal_account(g.personal_account_id))
  or (g.workspace_id is not null and public.has_workspace_permission(g.workspace_id, 'tasks:create'))
)));

create policy goal_items_update_scope on public.goal_checklist_items for update to authenticated
using (exists (select 1 from public.goals g where g.id = goal_id and (
  (g.personal_account_id is not null and public.owns_personal_account(g.personal_account_id))
  or (g.workspace_id is not null and public.has_workspace_permission(g.workspace_id, 'tasks:update:own'))
)))
with check (exists (select 1 from public.goals g where g.id = goal_id and (
  (g.personal_account_id is not null and public.owns_personal_account(g.personal_account_id))
  or (g.workspace_id is not null and public.has_workspace_permission(g.workspace_id, 'tasks:update:own'))
)));

create policy goal_items_delete_scope on public.goal_checklist_items for delete to authenticated
using (exists (select 1 from public.goals g where g.id = goal_id and public.owns_personal_account(g.personal_account_id)));

create policy goal_savings_select_scope on public.goal_savings for select to authenticated
using (exists (select 1 from public.goals g where g.id = goal_id and public.owns_personal_account(g.personal_account_id)));

create policy goal_savings_insert_scope on public.goal_savings for insert to authenticated
with check (exists (select 1 from public.goals g where g.id = goal_id and public.owns_personal_account(g.personal_account_id)));

grant select, insert, update, delete on public.goals, public.goal_checklist_items to authenticated;
grant select on public.goal_savings to authenticated;
grant execute on function public.add_goal_saving(uuid, uuid, numeric, date, text) to authenticated;
grant select, insert, update on public.goals, public.goal_checklist_items, public.goal_savings to service_role;
grant execute on function public.add_goal_saving(uuid, uuid, numeric, date, text) to service_role;

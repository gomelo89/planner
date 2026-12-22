insert into public.permissions (code, scope, description)
values (
  'business:capital.manage',
  'workspace',
  'Registrar aportes y retiros de utilidades del emprendimiento'
)
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'business:capital.manage'
from public.roles r
join public.workspaces w on w.id = r.workspace_id
where r.scope = 'workspace'
  and r.code = 'admin'
  and w.kind = 'business'
on conflict (role_id, permission_code) do nothing;

create or replace function public.seed_business_capital_permission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.scope = 'workspace'
     and new.code = 'admin'
     and exists (
       select 1
       from public.workspaces w
       where w.id = new.workspace_id
         and w.kind = 'business'
     ) then
    insert into public.role_permissions (role_id, permission_code)
    values (new.id, 'business:capital.manage')
    on conflict (role_id, permission_code) do nothing;
  end if;
  return new;
end;
$$;

create trigger seed_business_capital_permission
after insert on public.roles
for each row execute function public.seed_business_capital_permission();

create table public.business_capital_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  personal_account_id uuid not null references public.personal_accounts (id),
  personal_financial_account_id uuid not null
    references public.financial_accounts (id),
  created_by_user_id uuid not null references public.profiles (id),
  created_by_membership_id uuid references public.workspace_memberships (id),
  kind text not null check (kind in ('capital_investment', 'profit_withdrawal')),
  amount numeric(14, 2) not null check (amount > 0),
  currency_code char(3) not null check (currency_code in ('COP', 'USD')),
  occurred_on date not null,
  note text,
  status text not null default 'active'
    check (status in ('active', 'voided')),
  personal_transaction_id uuid not null
    references public.transactions (id) on delete restrict,
  business_transaction_id uuid not null
    references public.transactions (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (personal_transaction_id),
  unique (business_transaction_id)
);

create index business_capital_movements_workspace_date_idx
  on public.business_capital_movements (workspace_id, occurred_on desc);

create index business_capital_movements_personal_idx
  on public.business_capital_movements (personal_account_id, occurred_on desc);

alter table public.business_capital_movements enable row level security;

create policy business_capital_movements_select_scope
  on public.business_capital_movements for select to authenticated
  using (
    public.owns_personal_account(personal_account_id)
    or public.has_workspace_permission(workspace_id, 'business:capital.manage')
  );

grant select on public.business_capital_movements to authenticated;
grant all on public.business_capital_movements to service_role;

revoke all on function public.seed_business_capital_permission() from public;

create or replace function public.invest_in_business(
  p_business_id uuid,
  p_personal_financial_account_id uuid,
  p_amount numeric,
  p_occurred_on date,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_personal_account_id uuid;
  v_account_currency char(3);
  v_business_currency char(3);
  v_membership_id uuid;
  v_personal_category_id uuid;
  v_business_category_id uuid;
  v_personal_transaction_id uuid;
  v_business_transaction_id uuid;
  v_movement_id uuid;
begin
  if v_user_id is null then
    raise exception 'You must be signed in';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 999999999999.99 then
    raise exception 'Investment amount must be greater than zero';
  end if;
  if p_occurred_on is null then
    raise exception 'Occurred date is required';
  end if;
  if p_note is not null and length(p_note) > 500 then
    raise exception 'Note cannot exceed 500 characters';
  end if;

  select pa.id, fa.currency_code
    into v_personal_account_id, v_account_currency
  from public.financial_accounts fa
  join public.personal_accounts pa on pa.id = fa.personal_account_id
  where fa.id = p_personal_financial_account_id
    and pa.user_id = v_user_id;

  if not found then
    raise exception 'Personal wallet not found';
  end if;

  select w.default_currency
    into v_business_currency
  from public.workspaces w
  where w.id = p_business_id
    and w.kind = 'business';

  if not found then
    raise exception 'Business not found';
  end if;
  if v_account_currency <> v_business_currency then
    raise exception 'Personal wallet and business must use the same currency';
  end if;

  select wm.id
    into v_membership_id
  from public.workspace_memberships wm
  where wm.workspace_id = p_business_id
    and wm.user_id = v_user_id
    and wm.status = 'active';

  if not found then
    raise exception 'Only an active business member can register capital';
  end if;

  select c.id
    into v_personal_category_id
  from public.categories c
  where c.personal_account_id = v_personal_account_id
    and c.workspace_id is null
    and c.parent_category_id is null
    and c.kind = 'expense'
    and lower(c.name) = 'aportes a emprendimientos';

  if not found then
    insert into public.categories (
      personal_account_id,
      workspace_id,
      name,
      kind
    )
    values (
      v_personal_account_id,
      null,
      'Aportes a emprendimientos',
      'expense'
    )
    returning id into v_personal_category_id;
  end if;

  select c.id
    into v_business_category_id
  from public.categories c
  where c.workspace_id = p_business_id
    and c.personal_account_id is null
    and c.parent_category_id is null
    and c.kind = 'income'
    and lower(c.name) = 'aportes de capital';

  if not found then
    insert into public.categories (
      workspace_id,
      personal_account_id,
      name,
      kind
    )
    values (
      p_business_id,
      null,
      'Aportes de capital',
      'income'
    )
    returning id into v_business_category_id;
  end if;

  insert into public.transactions (
    workspace_id,
    personal_account_id,
    financial_account_id,
    category_id,
    created_by_membership_id,
    direction,
    amount,
    currency_code,
    occurred_on,
    note,
    status
  )
  values (
    null,
    v_personal_account_id,
    p_personal_financial_account_id,
    v_personal_category_id,
    null,
    'expense',
    p_amount,
    v_account_currency,
    p_occurred_on,
    coalesce(p_note, 'Aporte de capital'),
    'active'
  )
  returning id into v_personal_transaction_id;

  insert into public.transactions (
    workspace_id,
    personal_account_id,
    financial_account_id,
    category_id,
    created_by_membership_id,
    direction,
    amount,
    currency_code,
    occurred_on,
    note,
    status
  )
  values (
    p_business_id,
    null,
    null,
    v_business_category_id,
    v_membership_id,
    'income',
    p_amount,
    v_business_currency,
    p_occurred_on,
    coalesce(p_note, 'Aporte de capital recibido'),
    'active'
  )
  returning id into v_business_transaction_id;

  insert into public.business_capital_movements (
    workspace_id,
    personal_account_id,
    personal_financial_account_id,
    created_by_user_id,
    created_by_membership_id,
    kind,
    amount,
    currency_code,
    occurred_on,
    note,
    status,
    personal_transaction_id,
    business_transaction_id
  )
  values (
    p_business_id,
    v_personal_account_id,
    p_personal_financial_account_id,
    v_user_id,
    v_membership_id,
    'capital_investment',
    p_amount,
    v_business_currency,
    p_occurred_on,
    nullif(p_note, ''),
    'active',
    v_personal_transaction_id,
    v_business_transaction_id
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

create or replace function public.withdraw_business_profit(
  p_business_id uuid,
  p_personal_financial_account_id uuid,
  p_amount numeric,
  p_occurred_on date,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_personal_account_id uuid;
  v_account_currency char(3);
  v_business_currency char(3);
  v_membership_id uuid;
  v_personal_category_id uuid;
  v_business_category_id uuid;
  v_personal_transaction_id uuid;
  v_business_transaction_id uuid;
  v_movement_id uuid;
  v_regular_income numeric := 0;
  v_regular_expenses numeric := 0;
  v_previous_withdrawals numeric := 0;
  v_available_profit numeric := 0;
begin
  if v_user_id is null then
    raise exception 'You must be signed in';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 999999999999.99 then
    raise exception 'Withdrawal amount must be greater than zero';
  end if;
  if p_occurred_on is null then
    raise exception 'Occurred date is required';
  end if;
  if p_note is not null and length(p_note) > 500 then
    raise exception 'Note cannot exceed 500 characters';
  end if;

  select pa.id, fa.currency_code
    into v_personal_account_id, v_account_currency
  from public.financial_accounts fa
  join public.personal_accounts pa on pa.id = fa.personal_account_id
  where fa.id = p_personal_financial_account_id
    and pa.user_id = v_user_id;

  if not found then
    raise exception 'Personal wallet not found';
  end if;

  select w.default_currency
    into v_business_currency
  from public.workspaces w
  where w.id = p_business_id
    and w.kind = 'business';

  if not found then
    raise exception 'Business not found';
  end if;
  if v_account_currency <> v_business_currency then
    raise exception 'Personal wallet and business must use the same currency';
  end if;

  select wm.id
    into v_membership_id
  from public.workspace_memberships wm
  where wm.workspace_id = p_business_id
    and wm.user_id = v_user_id
    and wm.status = 'active';

  if not found
     or not public.has_workspace_permission(p_business_id, 'business:capital.manage') then
    raise exception 'Only the business administrator or superadmin can withdraw profits';
  end if;

  select coalesce(sum(t.amount), 0)
    into v_regular_income
  from public.transactions t
  where t.workspace_id = p_business_id
    and t.status = 'active'
    and t.direction = 'income'
    and not exists (
      select 1
      from public.business_capital_movements m
      where m.kind = 'capital_investment'
        and m.business_transaction_id = t.id
        and m.status = 'active'
    );

  select coalesce(sum(t.amount), 0)
    into v_regular_expenses
  from public.transactions t
  where t.workspace_id = p_business_id
    and t.status = 'active'
    and t.direction = 'expense'
    and not exists (
      select 1
      from public.business_capital_movements m
      where m.kind = 'profit_withdrawal'
        and m.business_transaction_id = t.id
        and m.status = 'active'
    );

  select coalesce(sum(m.amount), 0)
    into v_previous_withdrawals
  from public.business_capital_movements m
  where m.workspace_id = p_business_id
    and m.kind = 'profit_withdrawal'
    and m.status = 'active';

  v_available_profit := v_regular_income - v_regular_expenses - v_previous_withdrawals;
  if v_available_profit < p_amount then
    raise exception 'Withdrawal exceeds available profit';
  end if;

  select c.id
    into v_personal_category_id
  from public.categories c
  where c.personal_account_id = v_personal_account_id
    and c.workspace_id is null
    and c.parent_category_id is null
    and c.kind = 'income'
    and lower(c.name) = 'retiros de utilidades';

  if not found then
    insert into public.categories (
      personal_account_id,
      workspace_id,
      name,
      kind
    )
    values (
      v_personal_account_id,
      null,
      'Retiros de utilidades',
      'income'
    )
    returning id into v_personal_category_id;
  end if;

  select c.id
    into v_business_category_id
  from public.categories c
  where c.workspace_id = p_business_id
    and c.personal_account_id is null
    and c.parent_category_id is null
    and c.kind = 'expense'
    and lower(c.name) = 'retiros de utilidades';

  if not found then
    insert into public.categories (
      workspace_id,
      personal_account_id,
      name,
      kind
    )
    values (
      p_business_id,
      null,
      'Retiros de utilidades',
      'expense'
    )
    returning id into v_business_category_id;
  end if;

  insert into public.transactions (
    workspace_id,
    personal_account_id,
    financial_account_id,
    category_id,
    created_by_membership_id,
    direction,
    amount,
    currency_code,
    occurred_on,
    note,
    status
  )
  values (
    null,
    v_personal_account_id,
    p_personal_financial_account_id,
    v_personal_category_id,
    null,
    'income',
    p_amount,
    v_account_currency,
    p_occurred_on,
    coalesce(p_note, 'Retiro de utilidades'),
    'active'
  )
  returning id into v_personal_transaction_id;

  insert into public.transactions (
    workspace_id,
    personal_account_id,
    financial_account_id,
    category_id,
    created_by_membership_id,
    direction,
    amount,
    currency_code,
    occurred_on,
    note,
    status
  )
  values (
    p_business_id,
    null,
    null,
    v_business_category_id,
    v_membership_id,
    'expense',
    p_amount,
    v_business_currency,
    p_occurred_on,
    coalesce(p_note, 'Retiro de utilidades'),
    'active'
  )
  returning id into v_business_transaction_id;

  insert into public.business_capital_movements (
    workspace_id,
    personal_account_id,
    personal_financial_account_id,
    created_by_user_id,
    created_by_membership_id,
    kind,
    amount,
    currency_code,
    occurred_on,
    note,
    status,
    personal_transaction_id,
    business_transaction_id
  )
  values (
    p_business_id,
    v_personal_account_id,
    p_personal_financial_account_id,
    v_user_id,
    v_membership_id,
    'profit_withdrawal',
    p_amount,
    v_business_currency,
    p_occurred_on,
    nullif(p_note, ''),
    'active',
    v_personal_transaction_id,
    v_business_transaction_id
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

revoke all on function public.invest_in_business(uuid, uuid, numeric, date, text) from public;
revoke all on function public.withdraw_business_profit(uuid, uuid, numeric, date, text) from public;
grant execute on function public.invest_in_business(uuid, uuid, numeric, date, text) to authenticated;
grant execute on function public.withdraw_business_profit(uuid, uuid, numeric, date, text) to authenticated;

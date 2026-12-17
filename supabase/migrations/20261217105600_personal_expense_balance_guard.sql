create or replace function public.guard_personal_expense_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_opening_balance numeric(14, 2);
  v_movement_balance numeric(14, 2);
  v_available numeric(14, 2);
begin
  if new.personal_account_id is null
     or new.financial_account_id is null
     or new.status <> 'active'
     or new.direction <> 'expense' then
    return new;
  end if;

  select fa.opening_balance
    into v_opening_balance
  from public.financial_accounts fa
  where fa.id = new.financial_account_id
    and fa.personal_account_id = new.personal_account_id;

  if not found then
    raise exception 'Personal wallet not found';
  end if;

  select
    coalesce(
      sum(
        case
          when t.direction = 'income' then t.amount
          else -t.amount
        end
      ),
      0
    )::numeric(14, 2)
    into v_movement_balance
  from public.transactions t
  where t.personal_account_id = new.personal_account_id
    and t.financial_account_id = new.financial_account_id
    and t.status = 'active'
    and (
      tg_op = 'INSERT'
      or t.id <> new.id
    );

  v_available := v_opening_balance + v_movement_balance;
  if v_available < new.amount then
    raise exception 'Insufficient personal wallet balance';
  end if;

  return new;
end;
$$;

create trigger personal_expense_balance_guard
before insert or update of financial_account_id, personal_account_id, direction,
  amount, status
on public.transactions
for each row execute function public.guard_personal_expense_balance();

revoke all on function public.guard_personal_expense_balance() from public;

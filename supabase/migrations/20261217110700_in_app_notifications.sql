create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (
    type in (
      'task_assigned',
      'task_due',
      'membership_added',
      'budget_threshold',
      'capital_investment',
      'capital_withdrawal'
    )
  ),
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 500),
  href text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_recipient_created_idx
  on public.notifications (recipient_user_id, created_at desc);

create index notifications_recipient_unread_idx
  on public.notifications (recipient_user_id)
  where read_at is null;

create unique index notifications_unique_entity
  on public.notifications (recipient_user_id, type, entity_id)
  where entity_id is not null;

alter table public.notifications enable row level security;

create policy notifications_select_owner
  on public.notifications for select to authenticated
  using (recipient_user_id = auth.uid());

create policy notifications_update_owner
  on public.notifications for update to authenticated
  using (recipient_user_id = auth.uid())
  with check (recipient_user_id = auth.uid());

grant select, update on public.notifications to authenticated;
grant all on public.notifications to service_role;

create or replace function public.notify_task_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipient_user_id uuid;
  v_workspace_name text;
  v_workspace_kind text;
begin
  if new.assignee_membership_id is null then
    return new;
  end if;

  select wm.user_id, w.name, w.kind
    into v_recipient_user_id, v_workspace_name, v_workspace_kind
  from public.workspace_memberships wm
  join public.workspaces w on w.id = wm.workspace_id
  where wm.id = new.assignee_membership_id
    and wm.status = 'active';

  if v_recipient_user_id is not null then
    insert into public.notifications (
      recipient_user_id,
      type,
      title,
      body,
      href,
      entity_id
    )
    values (
      v_recipient_user_id,
      'task_assigned',
      'Nueva tarea asignada',
      'Te asignaron "' || new.title || '" en ' || coalesce(v_workspace_name, 'el emprendimiento') || '.',
      case
        when v_workspace_kind = 'household'
          then '/workspaces/' || new.workspace_id || '/tasks'
        else '/businesses/' || new.workspace_id || '/tasks'
      end,
      new.id
    )
    on conflict (recipient_user_id, type, entity_id) do nothing;
  end if;

  return new;
end;
$$;

create trigger notify_task_assignment
after insert or update of assignee_membership_id
on public.tasks
for each row execute function public.notify_task_assignment();

create or replace function public.notify_membership_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_name text;
  v_workspace_kind text;
begin
  if new.status <> 'active' then
    return new;
  end if;

  select w.name, w.kind
    into v_workspace_name, v_workspace_kind
  from public.workspaces w
  where w.id = new.workspace_id;

  insert into public.notifications (
    recipient_user_id,
    type,
    title,
    body,
    href,
    entity_id
  )
  values (
    new.user_id,
    'membership_added',
    'Nuevo acceso asignado',
    'Ahora tienes acceso a ' || coalesce(v_workspace_name, 'un espacio') || '.',
    case
      when v_workspace_kind = 'household'
        then '/workspaces/' || new.workspace_id
      else '/businesses/' || new.workspace_id
    end,
    new.id
  )
  on conflict (recipient_user_id, type, entity_id) do nothing;

  return new;
end;
$$;

create trigger notify_membership_added
after insert
on public.workspace_memberships
for each row execute function public.notify_membership_added();

create or replace function public.refresh_due_task_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer := 0;
begin
  with overdue_workspace_tasks as (
    select
      wm.user_id as recipient_user_id,
      t.id as task_id,
      t.title,
      t.due_at,
      w.kind,
      w.id as workspace_id
    from public.tasks t
    join public.workspace_memberships wm
      on wm.id = t.assignee_membership_id
    join public.workspaces w
      on w.id = t.workspace_id
    where t.status in ('todo', 'in_progress')
      and t.due_at is not null
      and t.due_at < now()
      and wm.status = 'active'
  ),
  inserted as (
    insert into public.notifications (
      recipient_user_id,
      type,
      title,
      body,
      href,
      entity_id
    )
    select
      recipient_user_id,
      'task_due',
      'Tarea vencida',
      'La tarea "' || title || '" ya pasó su fecha límite.',
      case
        when kind = 'household'
          then '/workspaces/' || workspace_id || '/tasks'
        else '/businesses/' || workspace_id || '/tasks'
      end,
      task_id
    from overdue_workspace_tasks
    on conflict (recipient_user_id, type, entity_id) do nothing
    returning id
  )
  select count(*) into v_inserted from inserted;

  with overdue_personal_tasks as (
    select
      pa.user_id as recipient_user_id,
      t.id as task_id,
      t.title
    from public.tasks t
    join public.personal_accounts pa
      on pa.id = t.personal_account_id
    where t.status in ('todo', 'in_progress')
      and t.due_at is not null
      and t.due_at < now()
  ),
  inserted_personal as (
    insert into public.notifications (
      recipient_user_id,
      type,
      title,
      body,
      href,
      entity_id
    )
    select
      recipient_user_id,
      'task_due',
      'Tarea personal vencida',
      'La tarea "' || title || '" ya pasó su fecha límite.',
      '/personal/tasks',
      task_id
    from overdue_personal_tasks
    on conflict (recipient_user_id, type, entity_id) do nothing
    returning id
  )
  select v_inserted + count(*) into v_inserted from inserted_personal;

  with personal_budget_progress as (
    select
      b.id,
      pa.user_id,
      b.amount_limit,
      b.period_start,
      b.period_end,
      coalesce(sum(t.amount) filter (where t.status = 'active'), 0) as spent
    from public.budgets b
    join public.personal_accounts pa
      on pa.id = b.personal_account_id
    left join public.categories c
      on c.id = b.category_id
    left join public.transactions t
      on t.personal_account_id = b.personal_account_id
     and t.category_id = b.category_id
     and t.status = 'active'
     and t.direction = 'expense'
     and t.currency_code = b.currency_code
     and t.occurred_on between b.period_start and b.period_end
    where b.personal_account_id is not null
      and b.period_start <= current_date
      and b.period_end >= current_date
    group by b.id, pa.user_id, b.amount_limit, b.period_start, b.period_end
  ),
  inserted_personal_budget as (
    insert into public.notifications (
      recipient_user_id,
      type,
      title,
      body,
      href,
      entity_id
    )
    select
      user_id,
      'budget_threshold',
      case
        when spent >= amount_limit then 'Presupuesto superado'
        else 'Presupuesto al 80 % o más'
      end,
      'Tu presupuesto personal alcanzó ' ||
      round((spent / nullif(amount_limit, 0)) * 100)::text || '%.',
      '/personal/finance?month=' ||
      to_char(period_start, 'YYYY-MM'),
      id
    from personal_budget_progress
    where amount_limit > 0
      and spent >= amount_limit * 0.8
    on conflict (recipient_user_id, type, entity_id) do nothing
    returning id
  )
  select v_inserted + count(*) into v_inserted from inserted_personal_budget;

  return v_inserted;
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id
    and recipient_user_id = auth.uid();
end;
$$;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  update public.notifications
  set read_at = coalesce(read_at, now())
  where recipient_user_id = auth.uid()
    and read_at is null;
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

create or replace function public.notify_business_capital()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_name text;
  v_title text;
  v_body text;
begin
  select w.name into v_business_name
  from public.workspaces w
  where w.id = new.workspace_id;

  if new.kind = 'capital_investment' then
    v_title := 'Aporte registrado';
    v_body := 'Se registró un aporte de capital en ' || coalesce(v_business_name, 'el emprendimiento') || '.';
  else
    v_title := 'Retiro registrado';
    v_body := 'Se registró un retiro de utilidades en ' || coalesce(v_business_name, 'el emprendimiento') || '.';
  end if;

  insert into public.notifications (
    recipient_user_id,
    type,
    title,
    body,
    href,
    entity_id
  )
  values (
    new.created_by_user_id,
    case
      when new.kind = 'capital_investment' then 'capital_investment'
      else 'capital_withdrawal'
    end,
    v_title,
    v_body,
    '/businesses/' || new.workspace_id || '/capital',
    new.id
  )
  on conflict (recipient_user_id, type, entity_id) do nothing;

  return new;
end;
$$;

create trigger notify_business_capital
after insert
on public.business_capital_movements
for each row execute function public.notify_business_capital();

revoke all on function public.notify_task_assignment() from public;
revoke all on function public.notify_membership_added() from public;
revoke all on function public.notify_business_capital() from public;
revoke all on function public.refresh_due_task_notifications() from public;
revoke all on function public.mark_notification_read(uuid) from public;
revoke all on function public.mark_all_notifications_read() from public;

grant execute on function public.refresh_due_task_notifications() to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;

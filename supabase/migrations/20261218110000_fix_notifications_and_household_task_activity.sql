-- Notification triggers need a matching unique index for their ON CONFLICT target.
create unique index if not exists notifications_entity_unique_all
  on public.notifications (recipient_user_id, type, entity_id);

create table public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  membership_id uuid not null references public.workspace_memberships (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, membership_id)
);

create index task_assignees_workspace_membership_idx
  on public.task_assignees (workspace_id, membership_id);

insert into public.task_assignees (task_id, workspace_id, membership_id)
select t.id, t.workspace_id, t.assignee_membership_id
from public.tasks t
join public.workspaces w on w.id = t.workspace_id and w.kind = 'household'
join public.workspace_memberships wm
  on wm.id = t.assignee_membership_id
 and wm.workspace_id = t.workspace_id
 and wm.status = 'active'
where t.assignee_membership_id is not null
on conflict (task_id, membership_id) do nothing;

alter table public.task_assignees enable row level security;

create policy task_assignees_select_scope
  on public.task_assignees for select to authenticated
  using (public.has_workspace_permission(workspace_id, 'tasks:read'));

create policy task_assignees_insert_scope
  on public.task_assignees for insert to authenticated
  with check (public.has_workspace_permission(workspace_id, 'tasks:create'));

grant select, insert on public.task_assignees to authenticated;
grant all on public.task_assignees to service_role;

create or replace function public.notify_task_assignee_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipient_user_id uuid;
  v_task_title text;
  v_workspace_name text;
  v_workspace_kind text;
begin
  select wm.user_id, t.title, w.name, w.kind
    into v_recipient_user_id, v_task_title, v_workspace_name, v_workspace_kind
  from public.workspace_memberships wm
  join public.tasks t on t.id = new.task_id and t.workspace_id = new.workspace_id
  join public.workspaces w on w.id = new.workspace_id
  where wm.id = new.membership_id
    and wm.status = 'active';

  if v_recipient_user_id is not null then
    insert into public.notifications (
      recipient_user_id, type, title, body, href, entity_id
    ) values (
      v_recipient_user_id,
      'task_assigned',
      'Nueva tarea asignada',
      'Te asignaron "' || v_task_title || '" en ' || coalesce(v_workspace_name, 'el hogar') || '.',
      case
        when v_workspace_kind = 'household'
          then '/workspaces/' || new.workspace_id || '/tasks'
        else '/businesses/' || new.workspace_id || '/tasks'
      end,
      new.task_id
    ) on conflict (recipient_user_id, type, entity_id) do nothing;
  end if;

  return new;
end;
$$;

create trigger notify_task_assignee_member
after insert on public.task_assignees
for each row execute function public.notify_task_assignee_member();

create or replace function public.enforce_task_assignee_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task_workspace_id uuid;
begin
  select t.workspace_id into v_task_workspace_id
  from public.tasks t
  where t.id = new.task_id;

  if v_task_workspace_id is distinct from new.workspace_id then
    raise exception 'Task assignment must belong to the same workspace as its task';
  end if;

  if not public.active_membership_belongs_to_workspace(new.membership_id, new.workspace_id) then
    raise exception 'Task assignee must be active in the workspace';
  end if;

  return new;
end;
$$;

create trigger task_assignees_scope_guard
before insert or update of task_id, workspace_id, membership_id
on public.task_assignees
for each row execute function public.enforce_task_assignee_scope();

create or replace function public.create_household_task(
  p_workspace_id uuid,
  p_title text,
  p_description text,
  p_assignee_membership_ids uuid[],
  p_due_at timestamptz,
  p_priority text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_creator_membership_id uuid;
  v_assignee_ids uuid[];
  v_task_id uuid;
  v_workspace_kind text;
begin
  if not public.has_workspace_permission(p_workspace_id, 'tasks:create') then
    raise exception 'No tienes permiso para crear tareas en este hogar.';
  end if;

  select w.kind into v_workspace_kind
  from public.workspaces w
  where w.id = p_workspace_id;
  if v_workspace_kind is distinct from 'household' then
    raise exception 'No se encontró el hogar.';
  end if;

  select wm.id into v_creator_membership_id
  from public.workspace_memberships wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = auth.uid()
    and wm.status = 'active';
  if v_creator_membership_id is null then
    raise exception 'No tienes una membresía activa en este hogar.';
  end if;

  if p_title is null or length(btrim(p_title)) not between 1 and 160 then
    raise exception 'El título debe tener entre 1 y 160 caracteres.';
  end if;
  if coalesce(length(p_description), 0) > 1500 then
    raise exception 'La descripción no puede superar 1500 caracteres.';
  end if;
  if p_priority not in ('low', 'normal', 'high') then
    raise exception 'Selecciona una prioridad válida.';
  end if;

  select coalesce(array_agg(distinct selected.membership_id), '{}'::uuid[])
  into v_assignee_ids
  from unnest(coalesce(p_assignee_membership_ids, '{}'::uuid[])) as selected(membership_id);

  if exists (
    select 1
    from unnest(v_assignee_ids) as selected(membership_id)
    where not public.active_membership_belongs_to_workspace(selected.membership_id, p_workspace_id)
  ) then
    raise exception 'Todas las personas asignadas deben ser miembros activos de este hogar.';
  end if;

  insert into public.tasks (
    workspace_id,
    created_by_membership_id,
    assignee_membership_id,
    title,
    description,
    due_at,
    priority
  )
  values (
    p_workspace_id,
    v_creator_membership_id,
    v_assignee_ids[1],
    btrim(p_title),
    nullif(btrim(coalesce(p_description, '')), ''),
    p_due_at,
    p_priority
  )
  returning id into v_task_id;

  insert into public.task_assignees (task_id, workspace_id, membership_id)
  select v_task_id, p_workspace_id, selected.membership_id
  from unnest(v_assignee_ids) as selected(membership_id);

  return v_task_id;
end;
$$;

revoke all on function public.create_household_task(uuid, text, text, uuid[], timestamptz, text) from public;
grant execute on function public.create_household_task(uuid, text, text, uuid[], timestamptz, text) to authenticated;

drop policy if exists tasks_update_scope on public.tasks;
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
            or exists (
              select 1 from public.task_assignees ta
              where ta.task_id = tasks.id
                and ta.workspace_id = tasks.workspace_id
                and public.is_workspace_membership_user(ta.membership_id)
            )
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
            or exists (
              select 1 from public.task_assignees ta
              where ta.task_id = tasks.id
                and ta.workspace_id = tasks.workspace_id
                and public.is_workspace_membership_user(ta.membership_id)
            )
          )
        )
      )
    )
  );

create table public.household_activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  entity_type text not null check (entity_type in ('task', 'transaction')),
  entity_id uuid not null,
  action text not null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  actor_name text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index household_activity_workspace_created_idx
  on public.household_activity (workspace_id, created_at desc);

alter table public.household_activity enable row level security;

create policy household_activity_select_scope
  on public.household_activity for select to authenticated
  using (
    (entity_type = 'task' and public.has_workspace_permission(workspace_id, 'tasks:read'))
    or (entity_type = 'transaction' and public.has_workspace_permission(workspace_id, 'transactions:read'))
  );

grant select on public.household_activity to authenticated;
grant all on public.household_activity to service_role;

create or replace function public.record_household_task_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_actor_user_id uuid;
  v_actor_name text;
  v_action text;
  v_summary text;
begin
  if new.workspace_id is null then
    return new;
  end if;

  select w.kind into v_kind from public.workspaces w where w.id = new.workspace_id;
  if v_kind <> 'household' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select wm.user_id into v_actor_user_id
    from public.workspace_memberships wm
    where wm.id = new.created_by_membership_id;
    v_action := 'task_created';
    v_summary := 'creó la tarea "' || new.title || '"';
  else
    if old.title is not distinct from new.title
       and old.description is not distinct from new.description
       and old.status is not distinct from new.status
       and old.priority is not distinct from new.priority
       and old.due_at is not distinct from new.due_at
       and old.assignee_membership_id is not distinct from new.assignee_membership_id then
      return new;
    end if;

    v_actor_user_id := auth.uid();
    if old.status is distinct from new.status then
      v_action := case new.status
        when 'done' then 'task_completed'
        when 'cancelled' then 'task_cancelled'
        else 'task_status_changed'
      end;
      v_summary := case new.status
        when 'done' then 'completó la tarea "' || new.title || '"'
        when 'cancelled' then 'canceló la tarea "' || new.title || '"'
        else 'cambió el estado de "' || new.title || '" a ' || new.status
      end;
    elsif old.assignee_membership_id is distinct from new.assignee_membership_id then
      v_action := 'task_assigned';
      v_summary := 'cambió la asignación de la tarea "' || new.title || '"';
    else
      v_action := 'task_updated';
      v_summary := 'actualizó la tarea "' || new.title || '"';
    end if;
  end if;

  select nullif(btrim(p.display_name), '') into v_actor_name
  from public.profiles p where p.id = v_actor_user_id;

  insert into public.household_activity (
    workspace_id, entity_type, entity_id, action,
    actor_user_id, actor_name, summary
  ) values (
    new.workspace_id, 'task', new.id, v_action,
    v_actor_user_id, coalesce(v_actor_name, 'Una persona del hogar'), v_summary
  );

  return new;
end;
$$;

create trigger household_task_activity
after insert or update of title, description, status, priority, due_at, assignee_membership_id
on public.tasks
for each row execute function public.record_household_task_activity();

create or replace function public.record_household_transaction_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_category_name text;
  v_actor_user_id uuid;
  v_actor_name text;
  v_direction text;
begin
  if new.workspace_id is null or new.status <> 'active' then
    return new;
  end if;

  select w.kind into v_kind from public.workspaces w where w.id = new.workspace_id;
  if v_kind <> 'household' then
    return new;
  end if;

  select wm.user_id into v_actor_user_id
  from public.workspace_memberships wm
  where wm.id = new.created_by_membership_id;

  select nullif(btrim(p.display_name), '') into v_actor_name
  from public.profiles p where p.id = v_actor_user_id;

  select c.name into v_category_name
  from public.categories c where c.id = new.category_id;

  v_direction := case new.direction when 'income' then 'un ingreso' else 'un gasto' end;

  insert into public.household_activity (
    workspace_id, entity_type, entity_id, action,
    actor_user_id, actor_name, summary
  ) values (
    new.workspace_id,
    'transaction',
    new.id,
    'transaction_created',
    v_actor_user_id,
    coalesce(v_actor_name, 'Una persona del hogar'),
    'registró ' || v_direction || ' de ' || new.currency_code || ' ' || new.amount::text ||
      coalesce(' en ' || v_category_name, '')
  );

  return new;
end;
$$;

create trigger household_transaction_activity
after insert on public.transactions
for each row execute function public.record_household_transaction_activity();

with recent_tasks as (
  select t.workspace_id, t.id, t.title, t.created_at, wm.user_id,
         row_number() over (partition by t.workspace_id order by t.created_at desc) as rn
  from public.tasks t
  join public.workspaces w on w.id = t.workspace_id and w.kind = 'household'
  left join public.workspace_memberships wm on wm.id = t.created_by_membership_id
), task_events as (
  select t.workspace_id, t.id, t.title, t.created_at, t.user_id,
         coalesce(nullif(btrim(p.display_name), ''), 'Una persona del hogar') as actor_name
  from recent_tasks t
  left join public.profiles p on p.id = t.user_id
  where t.rn <= 10
)
insert into public.household_activity (
  workspace_id, entity_type, entity_id, action, actor_user_id, actor_name, summary, created_at
)
select workspace_id, 'task', id, 'task_created', user_id, actor_name,
       'creó la tarea "' || title || '"', created_at
from task_events;

with recent_transactions as (
  select t.workspace_id, t.id, t.direction, t.amount, t.currency_code, t.created_at,
         c.name as category_name, wm.user_id,
         row_number() over (partition by t.workspace_id order by t.created_at desc) as rn
  from public.transactions t
  join public.workspaces w on w.id = t.workspace_id and w.kind = 'household'
  left join public.workspace_memberships wm on wm.id = t.created_by_membership_id
  left join public.categories c on c.id = t.category_id
  where t.status = 'active'
), transaction_events as (
  select t.*, coalesce(nullif(btrim(p.display_name), ''), 'Una persona del hogar') as actor_name
  from recent_transactions t
  left join public.profiles p on p.id = t.user_id
  where t.rn <= 10
)
insert into public.household_activity (
  workspace_id, entity_type, entity_id, action, actor_user_id, actor_name, summary, created_at
)
select workspace_id, 'transaction', id, 'transaction_created', user_id, actor_name,
       'registró ' || case direction when 'income' then 'un ingreso' else 'un gasto' end ||
         ' de ' || currency_code || ' ' || amount::text || coalesce(' en ' || category_name, ''),
       created_at
from transaction_events;

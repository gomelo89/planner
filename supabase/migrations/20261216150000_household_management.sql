create policy roles_select_global_workspace_manager
  on public.roles for select to authenticated
  using (
    scope = 'workspace'
    and public.has_global_permission('global:workspaces.manage')
  );

create or replace function public.create_household_with_admin(
  p_name text,
  p_admin_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_user_id uuid;
  v_household_id uuid;
  v_admin_role_id uuid;
begin
  if auth.uid() is null
     or not public.has_global_permission('global:workspaces.manage') then
    raise exception 'Only a superadmin can create households';
  end if;

  if p_name is null or length(pg_catalog.trim(p_name)) not between 1 and 120 then
    raise exception 'Household name must be between 1 and 120 characters';
  end if;

  if p_admin_email is null or length(pg_catalog.trim(p_admin_email)) = 0 then
    raise exception 'Administrator email is required';
  end if;

  select u.id
    into v_admin_user_id
  from auth.users u
  where pg_catalog.lower(u.email) = pg_catalog.lower(pg_catalog.trim(p_admin_email))
    and u.deleted_at is null;

  if not found then
    raise exception 'No Planner account exists for that email. Invite the person first';
  end if;

  insert into public.workspaces (kind, name, created_by_user_id)
  values ('household', pg_catalog.trim(p_name), auth.uid())
  returning id into v_household_id;

  select r.id
    into v_admin_role_id
  from public.roles r
  where r.scope = 'workspace'
    and r.workspace_id = v_household_id
    and r.code = 'admin';

  if not found then
    raise exception 'The household administrator role was not created';
  end if;

  insert into public.workspace_memberships (
    workspace_id,
    user_id,
    role_id,
    status,
    joined_at
  )
  values (
    v_household_id,
    v_admin_user_id,
    v_admin_role_id,
    'active',
    now()
  );

  return v_household_id;
end;
$$;

create or replace function public.add_household_member_by_email(
  p_workspace_id uuid,
  p_email text,
  p_role_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_kind text;
  v_user_id uuid;
  v_role_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to manage household members';
  end if;

  select w.kind
    into v_workspace_kind
  from public.workspaces w
  where w.id = p_workspace_id;

  if not found or v_workspace_kind <> 'household' then
    raise exception 'Household not found';
  end if;

  if not (
    public.has_global_permission('global:workspaces.manage')
    or public.has_workspace_permission(p_workspace_id, 'members:manage')
  ) then
    raise exception 'You do not have permission to manage this household';
  end if;

  if p_email is null or length(pg_catalog.trim(p_email)) = 0 then
    raise exception 'Member email is required';
  end if;

  if p_role_code not in ('admin', 'member') then
    raise exception 'Choose a valid household role';
  end if;

  select r.id
    into v_role_id
  from public.roles r
  where r.scope = 'workspace'
    and r.workspace_id = p_workspace_id
    and r.code = p_role_code;

  if not found or not public.can_assign_workspace_role(p_workspace_id, v_role_id) then
    raise exception 'You cannot assign that role in this household';
  end if;

  select u.id
    into v_user_id
  from auth.users u
  where pg_catalog.lower(u.email) = pg_catalog.lower(pg_catalog.trim(p_email))
    and u.deleted_at is null;

  if not found then
    raise exception 'No Planner account exists for that email. Ask the superadmin to invite the person first';
  end if;

  insert into public.workspace_memberships (workspace_id, user_id, role_id, status)
  values (p_workspace_id, v_user_id, v_role_id, 'active')
  on conflict (workspace_id, user_id) do nothing;

  if not found then
    raise exception 'This person is already a member of the household';
  end if;
end;
$$;

revoke all on function public.create_household_with_admin(text, text) from public;
revoke all on function public.add_household_member_by_email(uuid, text, text) from public;
grant execute on function public.create_household_with_admin(text, text) to authenticated;
grant execute on function public.add_household_member_by_email(uuid, text, text) to authenticated;

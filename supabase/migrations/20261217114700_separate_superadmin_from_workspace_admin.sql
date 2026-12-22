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

  if not public.has_workspace_permission(p_workspace_id, 'members:manage') then
    raise exception 'Only an administrator or a member with member-management permission can manage this household';
  end if;

  if p_email is null or length(pg_catalog.btrim(p_email)) = 0 then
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
  where pg_catalog.lower(u.email) =
        pg_catalog.lower(pg_catalog.btrim(p_email))
    and u.deleted_at is null;

  if not found then
    raise exception 'No Planner account exists for that email';
  end if;

  insert into public.workspace_memberships (
    workspace_id,
    user_id,
    role_id,
    status,
    joined_at
  )
  values (
    p_workspace_id,
    v_user_id,
    v_role_id,
    'active',
    now()
  )
  on conflict (workspace_id, user_id) do nothing;

  if not found then
    raise exception 'This person is already a member of the household';
  end if;
end;
$$;

create or replace function public.add_business_member_by_email(
  p_workspace_id uuid,
  p_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_kind text;
  v_user_id uuid;
  v_member_role_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to manage business members';
  end if;

  select w.kind
    into v_workspace_kind
  from public.workspaces w
  where w.id = p_workspace_id;

  if not found or v_workspace_kind <> 'business' then
    raise exception 'Business not found';
  end if;

  if not public.has_workspace_permission(p_workspace_id, 'members:manage') then
    raise exception 'Only an administrator or a member with member-management permission can manage this business';
  end if;

  if p_email is null or length(pg_catalog.btrim(p_email)) = 0 then
    raise exception 'Member email is required';
  end if;

  select r.id
    into v_member_role_id
  from public.roles r
  where r.scope = 'workspace'
    and r.workspace_id = p_workspace_id
    and r.code = 'member';

  if not found then
    raise exception 'The business member role was not created';
  end if;

  select u.id
    into v_user_id
  from auth.users u
  where pg_catalog.lower(u.email) =
        pg_catalog.lower(pg_catalog.btrim(p_email))
    and u.deleted_at is null;

  if not found then
    raise exception 'No Planner account exists for that email';
  end if;

  insert into public.workspace_memberships (
    workspace_id,
    user_id,
    role_id,
    status,
    joined_at
  )
  values (
    p_workspace_id,
    v_user_id,
    v_member_role_id,
    'active',
    now()
  )
  on conflict (workspace_id, user_id) do nothing;

  if not found then
    raise exception 'This person is already a member of the business';
  end if;
end;
$$;

revoke all on function public.add_household_member_by_email(uuid, text, text) from public;
revoke all on function public.add_business_member_by_email(uuid, text) from public;
grant execute on function public.add_household_member_by_email(uuid, text, text) to authenticated;
grant execute on function public.add_business_member_by_email(uuid, text) to authenticated;

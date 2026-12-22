create or replace function public.create_business_with_admin(
  p_name text,
  p_admin_email text,
  p_currency_code char(3) default 'COP'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_user_id uuid;
  v_business_id uuid;
  v_admin_role_id uuid;
begin
  if auth.uid() is null
     or not public.has_global_permission('global:workspaces.manage') then
    raise exception 'Only a superadmin can create businesses';
  end if;

  if p_name is null or length(pg_catalog.btrim(p_name)) not between 1 and 120 then
    raise exception 'Business name must be between 1 and 120 characters';
  end if;

  if p_admin_email is null or length(pg_catalog.btrim(p_admin_email)) = 0 then
    raise exception 'Administrator email is required';
  end if;

  if p_currency_code not in ('COP', 'USD') then
    raise exception 'Business currency must be COP or USD';
  end if;

  select u.id
    into v_admin_user_id
  from auth.users u
  where pg_catalog.lower(u.email) =
        pg_catalog.lower(pg_catalog.btrim(p_admin_email))
    and u.deleted_at is null;

  if not found then
    raise exception 'No Planner account exists for that email. Invite the person first';
  end if;

  insert into public.workspaces (
    kind,
    name,
    default_currency,
    created_by_user_id
  )
  values (
    'business',
    pg_catalog.btrim(p_name),
    p_currency_code,
    auth.uid()
  )
  returning id into v_business_id;

  select r.id
    into v_admin_role_id
  from public.roles r
  where r.scope = 'workspace'
    and r.workspace_id = v_business_id
    and r.code = 'admin';

  if not found then
    raise exception 'The business administrator role was not created';
  end if;

  insert into public.workspace_memberships (
    workspace_id,
    user_id,
    role_id,
    status,
    joined_at
  )
  values (
    v_business_id,
    v_admin_user_id,
    v_admin_role_id,
    'active',
    now()
  );

  return v_business_id;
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

  if not (
    public.has_global_permission('global:workspaces.manage')
    or public.has_workspace_permission(p_workspace_id, 'members:manage')
  ) then
    raise exception 'You do not have permission to manage this business';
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

revoke all on function public.create_business_with_admin(text, text, char(3)) from public;
revoke all on function public.add_business_member_by_email(uuid, text) from public;
grant execute on function public.create_business_with_admin(text, text, char(3)) to authenticated;
grant execute on function public.add_business_member_by_email(uuid, text) to authenticated;

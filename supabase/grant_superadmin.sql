-- Asigna el rol global superadmin a un usuario existente.
-- Ejecutar desde Supabase SQL Editor como propietario de la base de datos.
-- Reemplaza el correo por el correo exacto usado para iniciar sesión con Google.

begin;

do $$
declare
  target_user_id uuid;
  superadmin_role_id uuid;
begin
  select id
    into target_user_id
  from auth.users
  where lower(email) = lower('REEMPLAZAR_POR_TU_CORREO@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'No existe un usuario con ese correo en auth.users.';
  end if;

  select id
    into superadmin_role_id
  from public.roles
  where scope = 'global'
    and code = 'superadmin';

  if superadmin_role_id is null then
    raise exception 'No existe el rol global superadmin.';
  end if;

  insert into public.user_global_roles (
    user_id,
    role_id,
    granted_by_user_id
  ) values (
    target_user_id,
    superadmin_role_id,
    target_user_id
  )
  on conflict (user_id, role_id) do nothing;
end;
$$;

commit;

-- Verificación:
select
  u.email,
  r.code as role_code,
  r.scope
from public.user_global_roles ugr
join auth.users u on u.id = ugr.user_id
join public.roles r on r.id = ugr.role_id
where r.scope = 'global'
  and r.code = 'superadmin';

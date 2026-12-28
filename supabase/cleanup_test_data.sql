-- Limpieza de datos de prueba de Planner.
--
-- ADVERTENCIA:
-- Este script elimina TODOS los usuarios de auth.users y todos los datos
-- funcionales asociados. Ejecutar únicamente en una base de datos de prueba
-- después de confirmar que no contiene datos reales.
--
-- Conserva la estructura, permisos y roles globales del sistema.

begin;

-- Registros dependientes de tareas, usuarios y calendarios.
delete from public.task_google_calendar_events;
delete from public.google_calendar_connections;
delete from public.task_assignees;
delete from public.notifications;
delete from public.household_activity;

-- Movimientos y pagos deben eliminarse antes de sus transacciones.
delete from public.business_capital_movements;
delete from public.workspace_transaction_payments;
delete from public.transactions;

-- Presupuestos y planificación.
delete from public.budgets;
delete from public.meal_plan_entries;
delete from public.shopping_list_items;

-- Tareas y cuentas financieras.
delete from public.tasks;
delete from public.financial_accounts;

-- Las categorías pueden tener jerarquía entre ellas.
update public.categories set parent_category_id = null;
delete from public.categories;

-- Membresías y asignaciones de usuarios.
delete from public.workspace_memberships;
delete from public.user_global_roles;

-- Roles creados para hogares/negocios. Se conservan los roles globales.
delete from public.roles where scope = 'workspace';

-- Espacios de trabajo y cuentas personales.
delete from public.workspaces;
delete from public.personal_accounts;

-- Elimina los perfiles públicos y las cuentas de autenticación de prueba.
-- profiles.id referencia auth.users.id con ON DELETE CASCADE.
delete from auth.users;

commit;

-- Verificación posterior opcional:
-- select count(*) as usuarios_restantes from auth.users;
-- select count(*) as perfiles_restantes from public.profiles;
-- select count(*) as espacios_restantes from public.workspaces;
-- select count(*) as tareas_restantes from public.tasks;

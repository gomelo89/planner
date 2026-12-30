# Planner

Aplicación web para organizar tareas, presupuestos y finanzas personales y compartidas.

## Desarrollo local

```powershell
npm.cmd install
npm.cmd run dev
```

Abre `http://localhost:3000`.

## Configurar Supabase Auth

1. Copia `.env.example` como `.env.local`.
2. En Supabase, abre **Project Settings → API Keys** y configura la URL del proyecto y la clave **publishable**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. En la misma sección, copia una clave **secret** a `SUPABASE_SECRET_KEY`. Solo se usa en el servidor para enviar invitaciones; nunca la publiques ni la pongas en una variable `NEXT_PUBLIC_*`.
4. Mantén `NEXT_PUBLIC_SITE_URL=http://localhost:3000` para desarrollo y reinicia el servidor.
5. En **Authentication → URL Configuration**, configura `http://localhost:3000` como Site URL y permite `http://localhost:3000/auth/callback` como Redirect URL.

El acceso inicial no tiene registro público. Para preparar el primer superadministrador, crea/invita tu propia cuenta desde **Authentication → Users**, acepta la invitación e inicia sesión. Luego, en el SQL Editor de Supabase, ejecuta el bloque de bootstrap comentado al final de `supabase/migrations/20261216121500_initial_schema.sql`, sustituyendo ambos UUID por el ID de tu usuario. Es un paso único que asigna el rol a la cuenta inicial.

Después podrás invitar personas desde `/admin/users`. Cada invitado recibirá un enlace para definir su contraseña; no se generan ni se comparten contraseñas temporales. Para enviar invitaciones a correos reales en producción, configura un proveedor SMTP en **Authentication → SMTP Settings** y agrega la URL de producción a las Redirect URLs de Supabase y a `NEXT_PUBLIC_SITE_URL`.

Los administradores de hogar pueden crear o activar cuentas de miembros sin correo desde la página del hogar. Para cuentas nuevas o pendientes, establecen una contraseña inicial y confirman el correo sin verificar su titularidad; úsalo solo para personas autorizadas y comparte la contraseña por un canal seguro. El superadministrador conserva una acción de activación en `/admin/users`.

## Hogares, tareas, alimentación y presupuestos

Las migraciones de gestión de hogares, lista de mercado y plan de comidas están aplicadas en el proyecto Supabase vinculado. Para consultar el historial remoto:

```powershell
npx.cmd --yes supabase@latest migration list --remote
```

Al aplicar futuras migraciones, verifica siempre el destino del proyecto; la CLI puede apuntar a la base local por defecto. El superadministrador puede crear un hogar e invitar a su administrador en un solo paso desde `/admin/households`, y revisar los espacios desde `/workspaces`. El administrador del hogar puede crear/activar cuentas de miembros y asignarles el rol de miembro; la asignación del rol de administrador queda reservada al superadministrador.

Desde `/personal/tasks`, cada usuario puede crear y actualizar tareas privadas. Desde `/personal/finance`, puede crear billeteras COP/USD, categorías personales, ingresos, gastos y presupuestos mensuales; los movimientos se protegen con la cuenta personal y no se comparten con hogares. Desde cada hogar, `/workspaces/[id]/tasks` permite crear tareas, asignarlas a miembros activos, definir fecha límite y actualizar su estado. `/workspaces/[id]/food` permite mantener listas de mercado mensuales y buscar recetas de TheMealDB o ideas de recetas generadas con Gemini a partir de los ingredientes del hogar. Las ideas de Gemini se pueden agregar al plan mensual. `/workspaces/[id]/budgets` permite crear categorías de gasto, definir presupuestos por mes y registrar gastos con responsable y pagador diferenciados. El progreso se calcula con la vista protegida `budget_progress`; la asociación privada entre un gasto compartido y la billetera del pagador aún no se captura desde la interfaz.

Los emprendimientos están disponibles desde `/businesses`. La migración de administración de negocios está aplicada en el proyecto Supabase vinculado. El superadministrador crea el negocio y asigna su administrador inicial. El administrador puede agregar miembros sin cambiar cuentas confirmadas y, cuando se requiera contraseña inicial, puede compartirla por un canal seguro. Cada negocio tiene tareas compartidas y finanzas separadas por moneda, categorías, movimientos y presupuestos.

Desde `/personal/investments`, un miembro activo puede registrar aportes de capital desde una billetera personal a un emprendimiento de la misma moneda. Desde `/businesses/[id]/capital`, el administrador puede retirar utilidades calculadas y enviarlas a su billetera personal. Las inversiones y retiros se auditan con dos movimientos vinculados: uno personal y uno del emprendimiento.

## Supabase

El esquema y sus cambios versionados están en `supabase/migrations`. El login, las invitaciones, los hogares, las tareas del hogar, la lista de mercado, el plan de comidas y los presupuestos/gastos compartidos usan Supabase. Las tareas personales y las finanzas personales aún no están conectadas.

TheMealDB usa la clave de prueba `1` por defecto para desarrollo. Si configuras una clave distinta, guárdala en `THEMEALDB_API_KEY` (solo servidor). Revisa los [términos y niveles de API de TheMealDB](https://www.themealdb.com/api.php) antes de publicar o ampliar el uso; el filtro por varios ingredientes requiere el nivel supporter.

Para habilitar la búsqueda de ideas con Gemini, agrega la clave de Google AI Studio a `GEMINI_API_KEY` en `.env.local` (solo servidor). `GEMINI_MODEL` es opcional y por defecto usa `gemini-3.8-flash`. Aplica también `supabase/migrations/20261222130000_add_gemini_recipes.sql` en la base de datos que usa la aplicación para permitir guardar recetas generadas en el plan.

En Windows PowerShell, si la política de ejecución bloquea `npx.ps1`, ejecuta la CLI con `npx.cmd`, por ejemplo:

```powershell
npx.cmd --yes supabase@latest migration list --remote
```

No guardes contraseñas ni claves privadas en el código. `.env.local` está ignorado por Git; `.env.example` contiene solo nombres de variables y valores ilustrativos.

## Pruebas

Ejecuta las pruebas unitarias de validación financiera con:

```powershell
npm.cmd test
```

El conjunto cubre montos, fechas, meses, saldo disponible, correos normalizados, contraseñas iniciales, unicidad de membresía y utilidades disponibles. Ejecuta también `npm.cmd run lint` y `npm.cmd run build` antes de desplegar.

## Preparación para Vercel

El proyecto usa Next.js 16 y puede desplegarse en Vercel sin configuración especial de servidor.

1. Inicializa Git y crea un repositorio privado si aún no existe.
2. Conecta el repositorio a Vercel.
3. Configura estas variables en Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`
   - `NEXT_PUBLIC_SITE_URL=https://tu-dominio.vercel.app`
   - `GOOGLE_CALENDAR_CLIENT_ID`
   - `GOOGLE_CALENDAR_CLIENT_SECRET`
   - `GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY` (Base64 de 32 bytes)
   - `THEMEALDB_API_KEY=1`
   - `MYMEMORY_EMAIL` (opcional)
   - `GEMINI_API_KEY` (opcional; para ideas de recetas con Gemini)
   - `GEMINI_MODEL=gemini-3.8-flash` (opcional)
4. En Supabase, agrega la URL de producción como Site URL y como redirect URL permitida:
   - `https://tu-dominio.vercel.app`
   - `https://tu-dominio.vercel.app/auth/callback`
5. Ejecuta un despliegue de prueba y verifica login, creación de miembros y creación de hogares/negocios.

No publiques `SUPABASE_SECRET_KEY` ni `.env.local` en el repositorio. `.gitignore` ya excluye archivos `.env*` excepto `.env.example`.

## Google Calendar

La primera versiÃ³n sincroniza las tareas personales con fecha lÃ­mite de Planner hacia el calendario principal de la cuenta de Google conectada. Los eventos son de dÃ­a completo y Planner sigue siendo la fuente principal; los cambios hechos directamente en Google Calendar no modifican la tarea.

1. En Google Cloud Console crea un proyecto, habilita **Google Calendar API** y configura la pantalla de consentimiento OAuth.
2. Crea un cliente OAuth de tipo **Web application**.
3. Agrega como redirect URI local: `http://localhost:3000/api/google-calendar/callback`.
   En producción agrega también: `https://tu-dominio.vercel.app/api/google-calendar/callback`.
4. Agrega a `.env.local` `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` y `GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY`.
5. La clave de cifrado debe ser Base64 y decodificar a 32 bytes.
6. Aplica `supabase/migrations/20261223100000_google_calendar_task_sync.sql` en el proyecto Supabase usado por Planner.
7. Abre **Integraciones** dentro de Planner y pulsa **Conectar Google Calendar**.

El token de Google se cifra antes de guardarse en Supabase. Si Google no estÃ¡ disponible, Planner conserva la tarea y registra el Ãºltimo error de sincronizaciÃ³n.

## Notificaciones internas

La campana disponible en las rutas protegidas muestra tareas asignadas, tareas vencidas, nuevos accesos y movimientos de capital. Las notificaciones se guardan en Supabase y pueden marcarse como leídas desde `/notifications`. No se envían correos ni push externos.

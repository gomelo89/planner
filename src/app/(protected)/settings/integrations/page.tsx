import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { disconnectGoogleCalendar } from "./actions";
import { IconCalendar, IconCheck } from "@/components/icons";

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: connection } = await supabase
    .from("google_calendar_connections")
    .select("google_email, last_sync_error")
    .eq("user_id", user.id)
    .maybeSingle();
  const params = await searchParams;

  return (
    <div className="max-w-xl">
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Configuración</p>
          <h1>Integraciones</h1>
          <p>Conecta tus tareas personales con servicios externos.</p>
        </div>
      </header>

      {params.connected === "1" && (
        <p role="status" className="planner-form-message success mb-4">
          Google Calendar quedó conectado correctamente.
        </p>
      )}
      {params.error && (
        params.error === "oauth_config" ? (
          <p role="alert" className="p-form-error mb-4">
            Google Calendar no esta configurado en el servidor. Revisa las variables de entorno de produccion.
          </p>
        ) : params.error === "oauth_database" ? (
          <p role="alert" className="p-form-error mb-4">
            Google autorizó la cuenta, pero falta preparar la tabla de conexiones en Supabase.
          </p>
        ) : params.error === "oauth_tokens" ? (
          <p role="alert" className="p-form-error mb-4">
            Google no devolvió los tokens de autorización. Revoca el acceso anterior de Planner y vuelve a intentarlo.
          </p>
        ) : params.error === "oauth_profile" ? (
          <p role="alert" className="p-form-error mb-4">
            No se pudo consultar el perfil de la cuenta autorizada en Google.
          </p>
        ) : (
        <p role="alert" className="p-form-error mb-4">
          No se pudo conectar Google Calendar. Inténtalo de nuevo.
        </p>
        )
      )}

      <section className="planner-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="planner-kpi-icon" style={{ width: 36, height: 36 }}>
              <IconCalendar size={17} />
            </span>
            <div>
              <h2 className="m-0 text-sm font-semibold">Google Calendar</h2>
              <p className="p-hint mt-1">
                Sincroniza automáticamente eventos de día completo para tus tareas con fecha
                límite.
              </p>
            </div>
          </div>
          {connection && (
            <span className="planner-pill">
              <IconCheck size={12} />
              Conectado
            </span>
          )}
        </div>

        {connection ? (
          <div className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: "var(--border-soft)" }}>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Cuenta vinculada: <strong>{connection.google_email}</strong>
            </p>
            {connection.last_sync_error && (
              <p role="alert" className="p-note warn">
                Último error de sincronización: {connection.last_sync_error}
              </p>
            )}
            <form action={disconnectGoogleCalendar}>
              <button className="basic-button basic-button-sm basic-button-danger" type="submit">
                Desconectar
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--border-soft)" }}>
            <a className="basic-button basic-button-primary basic-button-sm" href="/api/google-calendar/connect">
              Conectar Google Calendar
            </a>
          </div>
        )}
      </section>
    </div>
  );
}

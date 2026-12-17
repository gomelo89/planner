import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MarkAllNotificationsForm, MarkNotificationForm } from "./notification-forms";

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando notificaciones...
        </main>
      }
    >
      <Notifications />
    </Suspense>
  );
}

async function Notifications() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.rpc("refresh_due_task_notifications");

  const { data: notifications, error } = await supabase
    .from("notifications")
    .select("id, title, body, href, read_at, created_at")
    .eq("recipient_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    throw error;
  }

  const items = notifications ?? [];
  const unreadCount = items.filter((notification) => notification.read_at === null).length;

  return (
    <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#1b2b21] sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm font-medium text-[#477052] hover:underline">
          ← Volver al resumen
        </Link>
        <header className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
              Centro de mensajes
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">Notificaciones</h1>
            <p className="mt-2 text-sm text-[#68776d]">
              {unreadCount === 0
                ? "No tienes mensajes sin leer."
                : `${unreadCount} ${unreadCount === 1 ? "mensaje sin leer" : "mensajes sin leer"}.`}
            </p>
          </div>
          {unreadCount > 0 && <MarkAllNotificationsForm />}
        </header>

        <section className="mt-7 overflow-hidden rounded-2xl border border-[#e3e9e1] bg-white">
          <div className="divide-y divide-[#edf0ec]">
            {items.map((notification) => (
              <article
                key={notification.id}
                className={`p-5 ${notification.read_at === null ? "bg-[#f7faf6]" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#304539]">
                      {notification.title}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#68776d]">
                      {notification.body}
                    </p>
                    <p className="mt-2 text-xs text-[#8a978f]">
                      {new Intl.DateTimeFormat("es-CO", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(notification.created_at))}
                    </p>
                  </div>
                  {notification.href && (
                    <Link
                      href={notification.href}
                      className="rounded-lg border border-[#cbd9cb] px-3 py-2 text-xs font-semibold text-[#214b37] hover:bg-[#eff4ef]"
                    >
                      Abrir
                    </Link>
                  )}
                </div>
                {notification.read_at === null && (
                  <div className="mt-3">
                    <MarkNotificationForm notificationId={notification.id} />
                  </div>
                )}
              </article>
            ))}
            {items.length === 0 && (
              <p className="p-8 text-center text-sm text-[#7a877e]">
                Por ahora no tienes alertas. Las nuevas aparecerán aquí.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

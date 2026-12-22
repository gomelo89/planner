import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MarkAllNotificationsForm, MarkNotificationForm } from "./notification-forms";
import { IconArrowLeft, IconBell } from "@/components/icons";

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando notificaciones...</div>}>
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

  if (error) throw error;

  const items = notifications ?? [];
  const unreadCount = items.filter((notification) => notification.read_at === null).length;

  return (
    <div>
      <Link href="/" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver al resumen</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Centro de mensajes</p>
          <h1>Notificaciones</h1>
          <p>
            {unreadCount === 0
              ? "No tienes mensajes sin leer."
              : `${unreadCount} ${unreadCount === 1 ? "mensaje sin leer" : "mensajes sin leer"}.`}
          </p>
        </div>
        {unreadCount > 0 && <MarkAllNotificationsForm />}
      </header>

      <section className="planner-card p-0 overflow-hidden">
        <div className="divide-y divide-[#ecf0ea]">
          {items.map((notification) => (
            <article
              key={notification.id}
              className={`p-4 sm:p-5 ${
                notification.read_at === null ? "bg-[#f3f8f4]" : "bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {notification.read_at === null && (
                      <span
                        className="h-2 w-2 rounded-full bg-[#1f6f54]"
                        aria-hidden="true"
                      />
                    )}
                    <p className="text-sm font-bold text-[#1b2b21]">{notification.title}</p>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-[#5b6a60]">{notification.body}</p>
                  <p className="mt-2 text-xs text-[#7b8980]">
                    {new Intl.DateTimeFormat("es-CO", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(notification.created_at))}
                  </p>
                </div>
                {notification.href && (
                  <Link href={notification.href} className="basic-button">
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
            <div className="flex flex-col items-center gap-2 p-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f4f6f2] text-[#66756b]">
                <IconBell size={22} />
              </span>
              <p className="planner-empty">
                Por ahora no tienes alertas. Las nuevas aparecerán aquí.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

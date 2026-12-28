import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MarkAllNotificationsForm, MarkNotificationForm } from "./notification-forms";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import { IconBell } from "@/components/icons";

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
  const unreadItems = items.filter((notification) => notification.read_at === null);

  const renderList = (list: typeof items, emptyTitle: string, emptyDesc: string) =>
    list.length > 0 ? (
      <section className="planner-card planner-card-flush">
        <div className="p-list">
          {list.map((notification) => {
            const isUnread = notification.read_at === null;
            return (
              <article
                key={notification.id}
                className="p-list-row"
                style={
                  isUnread ? { background: "var(--primary-soft)" } : undefined
                }
              >
                <div className="p-list-main">
                  <div className="flex items-center gap-2">
                    {isUnread && (
                      <span
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ background: "var(--primary-accent)" }}
                        aria-hidden="true"
                      />
                    )}
                    <p className="p-list-title">{notification.title}</p>
                  </div>
                  <p className="p-list-meta" style={{ whiteSpace: "normal" }}>
                    {notification.body}
                  </p>
                  <p className="p-hint mt-1">
                    {new Intl.DateTimeFormat("es-CO", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(notification.created_at))}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {notification.href && (
                    <Link href={notification.href} className="basic-button basic-button-sm">
                      Abrir
                    </Link>
                  )}
                  {isUnread && <MarkNotificationForm notificationId={notification.id} />}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    ) : (
      <EmptyState icon={<IconBell size={18} />} title={emptyTitle} description={emptyDesc} />
    );

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Alertas</p>
          <h1>Notificaciones</h1>
        </div>
        {unreadItems.length > 0 && <MarkAllNotificationsForm />}
      </header>

      <ViewTabs
        ariaLabel="Filtrar notificaciones"
        defaultTab={unreadItems.length > 0 ? "unread" : "all"}
        tabs={[
          {
            id: "unread",
            label: "Sin leer",
            count: unreadItems.length,
            countTone: "danger",
            content: renderList(
              unreadItems,
              "Todo leído",
              "No tienes notificaciones pendientes.",
            ),
          },
          {
            id: "all",
            label: "Todas",
            count: items.length,
            content: renderList(
              items,
              "Sin notificaciones",
              "Las alertas nuevas aparecerán aquí.",
            ),
          },
        ]}
      />
    </div>
  );
}

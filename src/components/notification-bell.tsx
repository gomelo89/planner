import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function NotificationBell() {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.rpc("refresh_due_task_notifications");

  const { data: notifications, error } = await supabase
    .from("notifications")
    .select("id, title, body, href, read_at, created_at")
    .eq("recipient_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(6);

  if (error) {
    return (
      <Link
        href="/notifications"
        className="grid size-10 place-items-center rounded-xl text-lg text-[#64736a] hover:bg-[#eaf1eb]"
        aria-label="Abrir notificaciones"
      >
        🔔
      </Link>
    );
  }

  const items = notifications ?? [];
  const { count: unreadCountValue } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_user_id", user.id)
    .is("read_at", null);
  const unreadCount = unreadCountValue ?? 0;

  return (
    <details className="relative">
      <summary
        className="grid size-10 cursor-pointer list-none place-items-center rounded-xl text-lg text-[#64736a] hover:bg-[#eaf1eb] [&::-webkit-details-marker]:hidden"
        aria-label={`${unreadCount} notificaciones sin leer`}
      >
        <span className="relative">
          <span aria-hidden="true">🔔</span>
          {unreadCount > 0 && (
            <span className="absolute -right-3 -top-2 grid min-w-5 place-items-center rounded-full bg-[#193f30] px-1 text-[10px] leading-5 text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-40px))] rounded-2xl border border-[#dfe7dc] bg-white p-3 shadow-[0_16px_40px_rgba(27,43,33,0.12)]">
        <div className="flex items-center justify-between px-2 py-1">
          <p className="text-sm font-semibold">Notificaciones</p>
          <Link
            href="/notifications"
            className="text-xs font-medium text-[#477052] hover:underline"
          >
            Ver todas
          </Link>
        </div>
        <div className="mt-2 divide-y divide-[#edf0ec]">
          {items.map((notification) => (
            <Link
              key={notification.id}
              href={notification.href || "/notifications"}
              className={`block rounded-xl px-3 py-3 hover:bg-[#f5f7f3] ${
                notification.read_at === null ? "bg-[#f7faf6]" : ""
              }`}
            >
              <p className="text-sm font-medium text-[#405247]">{notification.title}</p>
              <p className="mt-1 text-xs leading-5 text-[#68776d]">{notification.body}</p>
            </Link>
          ))}
          {items.length === 0 && (
            <p className="px-3 py-5 text-sm text-[#7a877e]">No tienes notificaciones.</p>
          )}
        </div>
      </div>
    </details>
  );
}

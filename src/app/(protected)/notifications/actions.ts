"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type NotificationActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function markNotificationRead(
  notificationId: string,
  _previousState: NotificationActionState,
  _formData: FormData,
): Promise<NotificationActionState> {
  void _previousState;
  void _formData;
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notification_read", {
    p_notification_id: notificationId,
  });
  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/");
  revalidatePath("/notifications");
  return { status: "success", message: "Notificación marcada como leída." };
}

export async function markAllNotificationsRead(
  _previousState: NotificationActionState,
  _formData: FormData,
): Promise<NotificationActionState> {
  void _previousState;
  void _formData;
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/");
  revalidatePath("/notifications");
  return { status: "success", message: "Todas las notificaciones fueron marcadas como leídas." };
}

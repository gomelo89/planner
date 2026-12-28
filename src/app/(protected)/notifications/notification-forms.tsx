"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormError } from "@/components/form-controls";
import {
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationActionState,
} from "./actions";

const initialState: NotificationActionState = {
  status: "idle",
  message: "",
};

export function MarkNotificationForm({ notificationId }: { notificationId: string }) {
  const action = markNotificationRead.bind(null, notificationId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    closeOnSuccess: false,
    successTitle: "Notificación leída",
  });

  return (
    <form action={formAction}>
      <button
        className="basic-button basic-button-sm basic-button-ghost"
        disabled={isPending}
        type="submit"
        style={{ color: "var(--primary)", paddingInline: 8 }}
      >
        {isPending ? "..." : "Marcar leída"}
      </button>
      <FormError state={state} />
    </form>
  );
}

export function MarkAllNotificationsForm() {
  const [state, formAction, isPending] = useToastActionState(
    markAllNotificationsRead,
    initialState,
    { closeOnSuccess: false, successTitle: "Todo al día" },
  );

  return (
    <form action={formAction}>
      <button className="basic-button basic-button-sm" disabled={isPending} type="submit">
        {isPending ? "Marcando..." : "Marcar todo leído"}
      </button>
      <FormError state={state} />
    </form>
  );
}

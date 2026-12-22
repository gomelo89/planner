"use client";
import { useToastActionState } from "@/components/toast-provider";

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
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction}>
      <button
        className="text-xs font-medium text-[#477052] hover:underline disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Marcando..." : "Marcar como leído"}
      </button>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-1 text-xs ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

export function MarkAllNotificationsForm() {
  const [state, formAction, isPending] = useToastActionState(
    markAllNotificationsRead,
    initialState,
  );

  return (
    <form action={formAction}>
      <button
        className="rounded-xl border border-[#cbd9cb] px-4 py-3 text-sm font-semibold text-[#214b37] hover:bg-[#eff4ef] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Marcando..." : "Marcar todo como leído"}
      </button>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="mt-2 text-xs text-[#214b37]"
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

"use client";
import { useToastActionState } from "@/components/toast-provider";

import { inviteUser, type InviteUserState } from "./actions";

const initialState: InviteUserState = { status: "idle", message: "" };

export function InviteUserForm() {
  const [state, formAction, isPending] = useToastActionState(inviteUser, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre</span>
        <input
          autoComplete="name"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={120}
          name="displayName"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Correo electrónico</span>
        <input
          autoComplete="email"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="email"
          required
          type="email"
        />
      </label>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${
            state.status === "error" ? "text-red-700" : "text-[#214b37]"
          }`}
        >
          {state.message}
        </p>
      )}
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24533d] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Enviando invitación..." : "Invitar usuario"}
      </button>
    </form>
  );
}

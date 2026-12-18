"use client";
import { useToastActionState } from "@/components/toast-provider";

import {
  activateExistingUser,
  type ActivateUserState,
} from "./activate-actions";

const initialState: ActivateUserState = {
  status: "idle",
  message: "",
};

export function ActivateUserForm() {
  const [state, formAction, isPending] = useToastActionState(
    activateExistingUser,
    initialState,
  );

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Correo de la cuenta pendiente</span>
        <input
          autoComplete="email"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="email"
          required
          type="email"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Contraseña inicial</span>
        <input
          autoComplete="new-password"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          minLength={12}
          name="password"
          required
          type="password"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Confirma la contraseña</span>
        <input
          autoComplete="new-password"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          minLength={12}
          name="passwordConfirmation"
          required
          type="password"
        />
      </label>
      <p className="rounded-xl border border-[#e5dfc9] bg-[#fbf8ed] px-4 py-3 text-xs leading-5 text-[#705c2f]">
        Esto confirma el correo sin verificar que el usuario lo controla. Úsalo solo
        para una persona autorizada; comparte la contraseña por un canal seguro.
      </p>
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
        {isPending ? "Activando cuenta..." : "Activar sin enviar correo"}
      </button>
    </form>
  );
}

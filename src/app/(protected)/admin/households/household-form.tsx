"use client";
import { useToastActionState } from "@/components/toast-provider";

import Link from "next/link";
import { createHousehold, type HouseholdFormState } from "./actions";

const initialState: HouseholdFormState = {
  status: "idle",
  message: "",
};

export function HouseholdForm() {
  const [state, formAction, isPending] = useToastActionState(createHousehold, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre del hogar</span>
        <input
          autoComplete="organization"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={120}
          name="name"
          placeholder="Por ejemplo, Familia García"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre del administrador</span>
        <input
          autoComplete="name"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={120}
          name="adminName"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Correo del administrador</span>
        <input
          autoComplete="email"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="adminEmail"
          placeholder="persona@correo.com"
          required
          type="email"
        />
      </label>
      <p className="rounded-xl bg-[#f4f6f2] px-4 py-3 text-xs leading-5 text-[#68776d]">
        Si el correo aún no tiene cuenta, se enviará una invitación para que la persona
        cree su contraseña. El hogar y su rol de administrador se crearán ahora.
      </p>
      {state.message && (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${
            state.status === "error" ? "text-red-700" : "text-[#214b37]"
          }`}
        >
          <p>{state.message}</p>
          {state.householdId && (
            <Link
              href={`/workspaces/${state.householdId}`}
              className="mt-2 inline-block font-medium underline"
            >
              Abrir hogar
            </Link>
          )}
        </div>
      )}
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24533d] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando hogar..." : "Crear hogar"}
      </button>
    </form>
  );
}

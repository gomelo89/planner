"use client";
import { useToastActionState } from "@/components/toast-provider";

import { addBusinessMember, type BusinessMemberState } from "./actions";

const initialState: BusinessMemberState = {
  status: "idle",
  message: "",
};

export function BusinessMemberForm({ businessId }: { businessId: string }) {
  const action = addBusinessMember.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Nombre</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            maxLength={120}
            name="displayName"
            required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Correo</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            name="email"
            required
            type="email"
          />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Contraseña inicial</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            minLength={12}
            name="password"
            type="password"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">Confirmar contraseña</span>
          <input
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
            minLength={12}
            name="passwordConfirmation"
            type="password"
          />
        </label>
      </div>
      <p className="text-xs leading-5 text-[#7a877e]">
        Solo se necesita contraseña si la cuenta es nueva o está pendiente. Comparte cualquier
        contraseña inicial por un canal seguro.
      </p>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
        >
          {state.message}
        </p>
      )}
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white hover:bg-[#24533d] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Agregando..." : "Agregar miembro"}
      </button>
    </form>
  );
}

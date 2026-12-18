"use client";
import { useToastActionState } from "@/components/toast-provider";

import { addHouseholdMember, type MemberFormState } from "./actions";

const initialState: MemberFormState = {
  status: "idle",
  message: "",
};

type MemberFormProps = {
  workspaceId: string;
  allowAdminRole: boolean;
};

export function MemberForm({ workspaceId, allowAdminRole }: MemberFormProps) {
  const action = addHouseholdMember.bind(null, workspaceId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="mt-5 space-y-4">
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
        <span className="text-sm font-medium text-[#405247]">Correo de la persona</span>
        <input
          autoComplete="email"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="email"
          placeholder="persona@correo.com"
          required
          type="email"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">
            Contraseña inicial
          </span>
          <input
            autoComplete="new-password"
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            minLength={12}
            name="password"
            type="password"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-[#405247]">
            Confirma la contraseña
          </span>
          <input
            autoComplete="new-password"
            className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
            minLength={12}
            name="passwordConfirmation"
            type="password"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Rol</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="roleCode"
          defaultValue="member"
        >
          {allowAdminRole && <option value="admin">Administrador</option>}
          <option value="member">Miembro</option>
        </select>
      </label>
      <p className="rounded-xl border border-[#e5dfc9] bg-[#fbf8ed] px-4 py-3 text-xs leading-5 text-[#705c2f]">
        Para una cuenta nueva o pendiente, la contraseña inicial es obligatoria y
        Planner confirmará el correo sin enviar invitación. Esto omite la verificación
        de que la persona controla ese correo. Compártela por un canal seguro. Si la
        cuenta ya está activa, su contraseña actual no cambiará.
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
        {isPending ? "Agregando..." : "Crear o activar y agregar"}
      </button>
    </form>
  );
}

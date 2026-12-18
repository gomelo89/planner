"use client";

import { useToastActionState } from "@/components/toast-provider";
import { updateHouseholdMembershipAccess, type MembershipAccessState } from "../actions";

const initialState: MembershipAccessState = { status: "idle", message: "" };

type MembershipAccessFormProps = {
  workspaceId: string;
  membershipId: string;
  roleCode: string;
  status: string;
};

export function MembershipAccessForm({
  workspaceId,
  membershipId,
  roleCode,
  status,
}: MembershipAccessFormProps) {
  const action = updateHouseholdMembershipAccess.bind(null, workspaceId, membershipId);
  const [state, formAction, isPending] = useToastActionState(action, initialState);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`role-${membershipId}`}>Rol</label>
      <select
        id={`role-${membershipId}`}
        name="roleCode"
        defaultValue={roleCode}
        aria-label="Rol del miembro"
        className="rounded-lg border border-[#dce4da] bg-white px-2 py-1.5 text-xs"
      >
        <option value="member">Miembro</option>
        <option value="admin">Administrador</option>
      </select>
      <label className="sr-only" htmlFor={`status-${membershipId}`}>Estado</label>
      <select
        id={`status-${membershipId}`}
        name="status"
        defaultValue={status}
        aria-label="Estado del miembro"
        className="rounded-lg border border-[#dce4da] bg-white px-2 py-1.5 text-xs"
      >
        <option value="pending">Pendiente</option>
        <option value="active">Activo</option>
        <option value="suspended">Suspendido</option>
        <option value="revoked">Revocado</option>
      </select>
      <button
        className="rounded-lg bg-[#193f30] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Guardando..." : "Guardar"}
      </button>
      {state.message && (
        <span role={state.status === "error" ? "alert" : "status"} className="text-xs">
          {state.message}
        </span>
      )}
    </form>
  );
}

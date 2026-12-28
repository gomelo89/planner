"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Acceso actualizado",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Rol</span>
          <select name="roleCode" defaultValue={roleCode} aria-label="Rol del miembro">
            <option value="member">Miembro</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
        <label className="p-field">
          <span>Estado</span>
          <select name="status" defaultValue={status} aria-label="Estado del miembro">
            <option value="pending">Pendiente</option>
            <option value="active">Activo</option>
            <option value="suspended">Suspendido</option>
            <option value="revoked">Revocado</option>
          </select>
        </label>
      </div>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Guardar cambios" />
    </form>
  );
}

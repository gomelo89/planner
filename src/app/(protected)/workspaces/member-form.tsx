"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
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
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Miembro agregado",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Nombre</span>
          <input autoComplete="name" maxLength={120} name="displayName" placeholder="Nombre completo" required autoFocus />
        </label>
        <label className="p-field">
          <span>Correo electrónico</span>
          <input
            autoComplete="email"
            name="email"
            placeholder="persona@correo.com"
            required
            type="email"
          />
        </label>
      </div>
      <div className="p-field-row">
        <label className="p-field">
          <span>Contraseña inicial</span>
          <input autoComplete="new-password" minLength={12} name="password" placeholder="Mínimo 12 caracteres" type="password" />
        </label>
        <label className="p-field">
          <span>Confirmar contraseña</span>
          <input
            autoComplete="new-password"
            minLength={12}
            name="passwordConfirmation"
            placeholder="Repite la contraseña"
            type="password"
          />
        </label>
      </div>
      <label className="p-field">
        <span>Rol</span>
        <select name="roleCode" defaultValue="member">
          {allowAdminRole && <option value="admin">Administrador</option>}
          <option value="member">Miembro</option>
        </select>
      </label>
      <p className="p-note warn">
        Para cuentas nuevas o pendientes, la contraseña inicial es obligatoria y confirma el correo
        sin enviar invitación. Si la cuenta ya está activa, su contraseña no cambiará.
      </p>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Agregar miembro" pendingLabel="Agregando..." />
    </form>
  );
}

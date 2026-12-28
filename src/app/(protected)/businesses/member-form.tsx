"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { addBusinessMember, type BusinessMemberState } from "./actions";

const initialState: BusinessMemberState = {
  status: "idle",
  message: "",
};

export function BusinessMemberForm({ businessId }: { businessId: string }) {
  const action = addBusinessMember.bind(null, businessId);
  const [state, formAction, isPending] = useToastActionState(action, initialState, {
    successTitle: "Miembro agregado",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Nombre</span>
          <input maxLength={120} name="displayName" placeholder="Nombre completo" required autoFocus />
        </label>
        <label className="p-field">
          <span>Correo electrónico</span>
          <input name="email" placeholder="persona@correo.com" required type="email" />
        </label>
      </div>
      <div className="p-field-row">
        <label className="p-field">
          <span>Contraseña inicial</span>
          <input minLength={12} name="password" placeholder="Mínimo 12 caracteres" type="password" />
        </label>
        <label className="p-field">
          <span>Confirmar contraseña</span>
          <input minLength={12} name="passwordConfirmation" placeholder="Repite la contraseña" type="password" />
        </label>
      </div>
      <p className="p-note">
        Solo necesaria si la cuenta es nueva o pendiente. Compártela por un canal seguro.
      </p>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Agregar miembro" pendingLabel="Agregando..." />
    </form>
  );
}

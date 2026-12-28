"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { activateExistingUser, type ActivateUserState } from "./activate-actions";

const initialState: ActivateUserState = {
  status: "idle",
  message: "",
};

export function ActivateUserForm() {
  const [state, formAction, isPending] = useToastActionState(
    activateExistingUser,
    initialState,
    { successTitle: "Cuenta activada" },
  );

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Correo de la cuenta pendiente</span>
        <input autoComplete="email" name="email" placeholder="persona@correo.com" required type="email" autoFocus />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Contraseña inicial</span>
          <input autoComplete="new-password" minLength={12} name="password" placeholder="Mínimo 12 caracteres" required type="password" />
        </label>
        <label className="p-field">
          <span>Confirmar contraseña</span>
          <input
            autoComplete="new-password"
            minLength={12}
            name="passwordConfirmation"
            placeholder="Repite la contraseña"
            required
            type="password"
          />
        </label>
      </div>
      <p className="p-note warn">
        Esto confirma el correo sin verificarlo. Úsalo solo para cuentas autorizadas y comparte
        la contraseña por un canal seguro.
      </p>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Activar cuenta" pendingLabel="Activando..." />
    </form>
  );
}

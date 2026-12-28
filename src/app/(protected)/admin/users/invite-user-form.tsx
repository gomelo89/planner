"use client";

import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { inviteUser, type InviteUserState } from "./actions";

const initialState: InviteUserState = { status: "idle", message: "" };

export function InviteUserForm() {
  const [state, formAction, isPending] = useToastActionState(inviteUser, initialState, {
    successTitle: "Invitación enviada",
  });

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Nombre</span>
        <input autoComplete="name" maxLength={120} name="displayName" placeholder="Nombre completo" required autoFocus />
      </label>
      <label className="p-field">
        <span>Correo electrónico</span>
        <input autoComplete="email" name="email" placeholder="persona@correo.com" required type="email" />
      </label>
      <p className="p-note">
        Se enviará un enlace para que la persona configure su propia contraseña.
      </p>
      <FormError state={state} />
      <FormActions isPending={isPending} submitLabel="Enviar invitación" pendingLabel="Enviando..." />
    </form>
  );
}

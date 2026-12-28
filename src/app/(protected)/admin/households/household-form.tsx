"use client";

import Link from "next/link";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { createHousehold, type HouseholdFormState } from "./actions";

const initialState: HouseholdFormState = {
  status: "idle",
  message: "",
};

export function HouseholdForm() {
  const [state, formAction, isPending] = useToastActionState(createHousehold, initialState, {
    closeOnSuccess: false,
    successTitle: "Hogar creado",
  });

  return (
    <form action={formAction} className="p-form">
      <label className="p-field">
        <span>Nombre del hogar</span>
        <input
          autoComplete="organization"
          maxLength={120}
          name="name"
          placeholder="Ej. Familia García"
          required
          autoFocus
        />
      </label>
      <div className="p-field-row">
        <label className="p-field">
          <span>Administrador</span>
          <input autoComplete="name" maxLength={120} name="adminName" placeholder="Nombre completo" required />
        </label>
        <label className="p-field">
          <span>Correo del administrador</span>
          <input
            autoComplete="email"
            name="adminEmail"
            placeholder="persona@correo.com"
            required
            type="email"
          />
        </label>
      </div>
      <p className="p-note">
        Si el correo aún no tiene cuenta, se enviará una invitación automáticamente.
      </p>
      <FormError state={state} />
      {state.status === "success" && state.householdId && (
        <p className="planner-form-message success">
          {state.message}{" "}
          <Link href={`/workspaces/${state.householdId}`} className="font-semibold underline">
            Abrir hogar →
          </Link>
        </p>
      )}
      <FormActions isPending={isPending} submitLabel="Crear hogar" pendingLabel="Creando..." />
    </form>
  );
}

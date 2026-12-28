"use client";

import Link from "next/link";
import { useToastActionState } from "@/components/toast-provider";
import { FormActions, FormError } from "@/components/form-controls";
import { createBusiness, type BusinessFormState } from "./actions";

const initialState: BusinessFormState = {
  status: "idle",
  message: "",
};

export function BusinessForm() {
  const [state, formAction, isPending] = useToastActionState(createBusiness, initialState, {
    closeOnSuccess: false,
    successTitle: "Emprendimiento creado",
  });

  return (
    <form action={formAction} className="p-form">
      <div className="p-field-row">
        <label className="p-field">
          <span>Nombre del negocio</span>
          <input maxLength={120} name="name" placeholder="Ej. Panadería Norte" required autoFocus />
        </label>
        <label className="p-field">
          <span>Moneda principal</span>
          <select defaultValue="COP" name="currencyCode">
            <option value="COP">COP</option>
            <option value="USD">USD</option>
          </select>
        </label>
      </div>
      <div className="p-field-row">
        <label className="p-field">
          <span>Administrador</span>
          <input maxLength={120} name="adminName" placeholder="Nombre completo" required />
        </label>
        <label className="p-field">
          <span>Correo del administrador</span>
          <input name="adminEmail" placeholder="persona@correo.com" required type="email" />
        </label>
      </div>
      <FormError state={state} />
      {state.status === "success" && state.businessId && (
        <p className="planner-form-message success">
          {state.message}{" "}
          <Link href={`/businesses/${state.businessId}`} className="font-semibold underline">
            Abrir negocio →
          </Link>
        </p>
      )}
      <FormActions isPending={isPending} submitLabel="Crear emprendimiento" pendingLabel="Creando..." />
    </form>
  );
}

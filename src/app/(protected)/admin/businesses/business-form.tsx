"use client";
import { useToastActionState } from "@/components/toast-provider";

import Link from "next/link";
import { createBusiness, type BusinessFormState } from "./actions";

const initialState: BusinessFormState = {
  status: "idle",
  message: "",
};

export function BusinessForm() {
  const [state, formAction, isPending] = useToastActionState(createBusiness, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre del emprendimiento</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={120}
          name="name"
          placeholder="Por ejemplo, Panadería Norte"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Nombre del administrador</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          maxLength={120}
          name="adminName"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Correo del administrador</span>
        <input
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          name="adminEmail"
          placeholder="persona@correo.com"
          required
          type="email"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Moneda principal</span>
        <select
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm"
          defaultValue="COP"
          name="currencyCode"
        >
          <option value="COP">COP</option>
          <option value="USD">USD</option>
        </select>
      </label>
      {state.message && (
        <div
          role={state.status === "error" ? "alert" : "status"}
          className={`text-sm ${state.status === "error" ? "text-red-700" : "text-[#214b37]"}`}
        >
          <p>{state.message}</p>
          {state.businessId && (
            <Link
              href={`/businesses/${state.businessId}`}
              className="mt-2 inline-block font-medium underline"
            >
              Abrir emprendimiento
            </Link>
          )}
        </div>
      )}
      <button
        className="rounded-xl bg-[#193f30] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#24533d] disabled:opacity-60"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creando emprendimiento..." : "Crear emprendimiento"}
      </button>
    </form>
  );
}

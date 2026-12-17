import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { HouseholdForm } from "./household-form";

export default async function AdminHouseholdsPage() {
  await requireSuperadmin();

  return (
    <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#1b2b21] sm:px-8">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="text-sm font-medium text-[#477052] hover:underline">
          ← Volver al resumen
        </Link>
        <section className="mt-6 rounded-[28px] border border-[#e3e9e1] bg-white p-7 shadow-[0_8px_24px_rgba(27,43,33,0.035)] sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#758279]">
            Superadministración
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Crear hogar e invitar administrador
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            En un solo paso se crea la cuenta si hace falta, se envía la invitación y
            se asigna el rol de administrador del hogar.
          </p>
          <HouseholdForm />
        </section>
      </div>
    </main>
  );
}

import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { ActivateUserForm } from "./activate-user-form";
import { InviteUserForm } from "./invite-user-form";

export default async function AdminUsersPage() {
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
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Invitar usuarios</h1>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Se enviará un enlace al correo indicado para que la persona cree su propia
            contraseña. No se generan ni se comparten contraseñas temporales.
          </p>
          <p className="mt-3 rounded-xl bg-[#f4f6f2] px-4 py-3 text-xs leading-5 text-[#68776d]">
            Esta invitación crea la cuenta; la asignación de roles y espacios del hogar
            se configura en el siguiente paso.
          </p>
          <InviteUserForm />
        </section>
        <section className="mt-5 rounded-[28px] border border-[#e3e9e1] bg-white p-7 shadow-[0_8px_24px_rgba(27,43,33,0.035)] sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#758279]">
            Acceso excepcional
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">
            Activar una cuenta pendiente sin correo
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#68776d]">
            Para una cuenta ya creada pero no confirmada: establece una contraseña
            inicial y activa el acceso sin enviar otro correo.
          </p>
          <ActivateUserForm />
        </section>
      </div>
    </main>
  );
}

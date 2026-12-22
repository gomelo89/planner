import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { HouseholdForm } from "./household-form";
import { IconArrowLeft, IconBriefcase, IconHouseholds, IconUsers } from "@/components/icons";

export default async function AdminHouseholdsPage() {
  await requireSuperadmin();

  return (
    <div>
      <Link href="/" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver al resumen</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Superadministración</p>
          <h1>Crear hogar e invitar administrador</h1>
          <p>En un solo paso creas la cuenta, envías invitación y asignas su rol.</p>
        </div>
      </header>

      <nav className="basic-subnav" aria-label="Secciones de administración">
        <Link href="/admin/users">
          <IconUsers size={16} />
          <span>Usuarios</span>
        </Link>
        <Link href="/admin/households" className="basic-button-primary">
          <IconHouseholds size={16} />
          <span>Hogares</span>
        </Link>
        <Link href="/admin/businesses">
          <IconBriefcase size={16} />
          <span>Emprendimientos</span>
        </Link>
      </nav>

      <section className="planner-card max-w-2xl">
        <HouseholdForm />
      </section>
    </div>
  );
}

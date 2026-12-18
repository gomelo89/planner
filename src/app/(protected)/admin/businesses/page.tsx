import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { BusinessForm } from "./business-form";
import { IconArrowLeft, IconBriefcase, IconHouseholds, IconUsers } from "@/components/icons";

export default async function AdminBusinessesPage() {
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
          <h1>Crear emprendimiento</h1>
          <p>Crea el espacio, define su moneda y elige al administrador inicial.</p>
        </div>
      </header>

      <nav className="basic-subnav" aria-label="Secciones de administración">
        <Link href="/admin/users">
          <IconUsers size={16} />
          <span>Usuarios</span>
        </Link>
        <Link href="/admin/households">
          <IconHouseholds size={16} />
          <span>Hogares</span>
        </Link>
        <Link href="/admin/businesses" className="basic-button-primary">
          <IconBriefcase size={16} />
          <span>Emprendimientos</span>
        </Link>
      </nav>

      <section className="planner-card max-w-2xl">
        <BusinessForm />
      </section>
    </div>
  );
}

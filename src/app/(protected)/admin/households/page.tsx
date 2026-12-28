import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { HouseholdForm } from "./household-form";
import { Modal } from "@/components/modal";
import { IconBriefcase, IconHouseholds, IconPlus, IconUsers } from "@/components/icons";

export default async function AdminHouseholdsPage() {
  await requireSuperadmin();

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Superadministración</p>
          <h1>Hogares</h1>
          <p>Crea un hogar e invita a su administrador en un solo paso.</p>
        </div>
        <Modal
          buttonLabel="Crear hogar"
          title="Nuevo hogar"
          subtitle="Configura el espacio y asigna al administrador inicial."
          buttonClassName="basic-button basic-button-primary"
          icon={<IconPlus size={16} />}
        >
          <HouseholdForm />
        </Modal>
      </header>

      <nav className="basic-subnav" aria-label="Secciones de administración">
        <Link href="/admin/users">
          <IconUsers size={15} />
          <span>Usuarios</span>
        </Link>
        <Link href="/admin/households" className="basic-button-primary">
          <IconHouseholds size={15} />
          <span>Hogares</span>
        </Link>
        <Link href="/admin/businesses">
          <IconBriefcase size={15} />
          <span>Emprendimientos</span>
        </Link>
      </nav>

      <section className="planner-card">
        <div className="planner-card-header">
          <h2>Gestión de hogares</h2>
          <span className="planner-kpi-icon">
            <IconHouseholds size={15} />
          </span>
        </div>
        <p className="planner-empty mb-4">
          Usa el botón «Crear hogar» para abrir el formulario rápido. También puedes consultar
          todos los hogares existentes en la sección principal.
        </p>
        <Link href="/workspaces" className="basic-button basic-button-sm">
          Ver hogares →
        </Link>
      </section>
    </div>
  );
}

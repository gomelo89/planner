import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { BusinessForm } from "./business-form";
import { Modal } from "@/components/modal";
import { IconBriefcase, IconHouseholds, IconPlus, IconUsers } from "@/components/icons";

export default async function AdminBusinessesPage() {
  await requireSuperadmin();

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Superadministración</p>
          <h1>Emprendimientos</h1>
          <p>Crea el negocio, define su moneda y asigna al administrador.</p>
        </div>
        <Modal
          buttonLabel="Crear negocio"
          title="Nuevo emprendimiento"
          subtitle="Configura la moneda principal y el administrador inicial."
          buttonClassName="basic-button basic-button-primary"
          icon={<IconPlus size={16} />}
        >
          <BusinessForm />
        </Modal>
      </header>

      <nav className="basic-subnav" aria-label="Secciones de administración">
        <Link href="/admin/users">
          <IconUsers size={15} />
          <span>Usuarios</span>
        </Link>
        <Link href="/admin/households">
          <IconHouseholds size={15} />
          <span>Hogares</span>
        </Link>
        <Link href="/admin/businesses" className="basic-button-primary">
          <IconBriefcase size={15} />
          <span>Emprendimientos</span>
        </Link>
      </nav>

      <section className="planner-card">
        <div className="planner-card-header">
          <h2>Gestión de negocios</h2>
          <span className="planner-kpi-icon">
            <IconBriefcase size={15} />
          </span>
        </div>
        <p className="planner-empty mb-4">
          Usa el botón «Crear negocio» para abrir el formulario rápido. También puedes consultar
          tus negocios existentes en la sección principal.
        </p>
        <Link href="/businesses" className="basic-button basic-button-sm">
          Ver negocios →
        </Link>
      </section>
    </div>
  );
}

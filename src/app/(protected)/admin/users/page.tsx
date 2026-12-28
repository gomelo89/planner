import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { ActivateUserForm } from "./activate-user-form";
import { InviteUserForm } from "./invite-user-form";
import { Modal } from "@/components/modal";
import { IconBriefcase, IconHouseholds, IconShield, IconUsers } from "@/components/icons";

export default async function AdminUsersPage() {
  await requireSuperadmin();

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Superadministración</p>
          <h1>Usuarios</h1>
          <p>Invita personas o activa cuentas pendientes.</p>
        </div>
      </header>

      <nav className="basic-subnav" aria-label="Secciones de administración">
        <Link href="/admin/users" className="basic-button-primary">
          <IconUsers size={15} />
          <span>Usuarios</span>
        </Link>
        <Link href="/admin/households">
          <IconHouseholds size={15} />
          <span>Hogares</span>
        </Link>
        <Link href="/admin/businesses">
          <IconBriefcase size={15} />
          <span>Emprendimientos</span>
        </Link>
      </nav>

      <section className="planner-dashboard-grid equal">
        <article className="planner-card">
          <div className="planner-card-header">
            <h2>Invitar por correo</h2>
            <span className="planner-kpi-icon">
              <IconUsers size={15} />
            </span>
          </div>
          <p className="planner-empty mb-4">
            Envía un enlace de invitación para que el usuario cree su propia contraseña.
          </p>
          <Modal
            buttonLabel="Invitar usuario"
            title="Invitar usuario"
            subtitle="Recibirá un correo para activar su cuenta."
            buttonClassName="basic-button basic-button-primary"
            icon={<IconUsers size={15} />}
            size="sm"
          >
            <InviteUserForm />
          </Modal>
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <h2>Activar sin correo</h2>
            <span className="planner-kpi-icon">
              <IconShield size={15} />
            </span>
          </div>
          <p className="planner-empty mb-4">
            Define una contraseña inicial para activar una cuenta pendiente de confirmación.
          </p>
          <Modal
            buttonLabel="Activar cuenta"
            title="Activar cuenta pendiente"
            subtitle="Asigna una contraseña inicial segura."
            buttonClassName="basic-button"
            icon={<IconShield size={15} />}
            size="sm"
          >
            <ActivateUserForm />
          </Modal>
        </article>
      </section>
    </div>
  );
}

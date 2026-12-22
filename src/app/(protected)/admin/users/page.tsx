import Link from "next/link";
import { requireSuperadmin } from "@/lib/auth";
import { ActivateUserForm } from "./activate-user-form";
import { InviteUserForm } from "./invite-user-form";
import { IconArrowLeft, IconBriefcase, IconHouseholds, IconShield, IconUsers } from "@/components/icons";
import { Modal } from "@/components/modal";

export default async function AdminUsersPage() {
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
          <h1>Usuarios y accesos</h1>
          <p>Invita personas o activa cuentas pendientes desde ventanas rápidas.</p>
        </div>
      </header>

      <nav className="basic-subnav" aria-label="Secciones de administración">
        <Link href="/admin/users" className="basic-button-primary">
          <IconUsers size={16} />
          <span>Usuarios</span>
        </Link>
        <Link href="/admin/households">
          <IconHouseholds size={16} />
          <span>Hogares</span>
        </Link>
        <Link href="/admin/businesses">
          <IconBriefcase size={16} />
          <span>Emprendimientos</span>
        </Link>
      </nav>

      <section className="planner-dashboard-grid equal">
        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Invitación estándar</p>
              <h2>Invitar por correo</h2>
            </div>
            <span className="planner-kpi-icon">
              <IconUsers size={17} />
            </span>
          </div>
          <p className="planner-empty mb-4">
            Se envía un enlace para que la persona cree su propia contraseña. La asignación de
            espacios se configura en el siguiente paso.
          </p>
          <Modal
            buttonLabel="Invitar usuario"
            title="Invitar usuario por correo"
            buttonClassName="basic-button basic-button-primary"
            icon={<IconUsers size={17} />}
          >
            <InviteUserForm />
          </Modal>
        </article>

        <article className="planner-card">
          <div className="planner-card-header">
            <div>
              <p className="planner-eyebrow">Acceso excepcional</p>
              <h2>Activar sin correo</h2>
            </div>
            <span className="planner-kpi-icon">
              <IconShield size={17} />
            </span>
          </div>
          <p className="planner-empty mb-4">
            Para cuentas ya creadas pero pendientes de confirmación: define una contraseña
            inicial y activa el acceso directamente.
          </p>
          <Modal
            buttonLabel="Activar cuenta"
            title="Activar cuenta pendiente"
            buttonClassName="basic-button"
            icon={<IconShield size={17} />}
          >
            <ActivateUserForm />
          </Modal>
        </article>
      </section>
    </div>
  );
}

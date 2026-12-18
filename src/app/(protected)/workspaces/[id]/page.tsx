import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MemberForm } from "../member-form";
import { MembershipAccessForm } from "./membership-access-form";
import { Modal } from "@/components/modal";
import {
  IconArrowLeft,
  IconArrowUpRight,
  IconChart,
  IconFood,
  IconTasks,
  IconUsers,
} from "@/components/icons";

type WorkspacePageProps = {
  params: Promise<{ id: string }>;
};

export default function WorkspacePage({ params }: WorkspacePageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando hogar...</div>}>
      <WorkspaceDetails params={params} />
    </Suspense>
  );
}

async function WorkspaceDetails({ params }: WorkspacePageProps) {
  const { id } = await params;
  const user = await requireUser();
  const isSuperadmin = await isCurrentUserSuperadmin();
  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();

  if (workspaceError) throw workspaceError;
  if (!workspace || workspace.kind !== "household") notFound();

  const { data: ownMembership, error: ownMembershipError } = await supabase
    .from("workspace_memberships")
    .select("id")
    .eq("workspace_id", id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (ownMembershipError) throw ownMembershipError;
  if (!ownMembership && !isSuperadmin) notFound();

  const { data: memberships, error: membershipsError } = await supabase
    .from("workspace_memberships")
    .select("id, user_id, role_id, status, joined_at")
    .eq("workspace_id", id)
    .order("created_at", { ascending: true });
  if (membershipsError) throw membershipsError;

  const [rolesResult, permissionResult, activityResult] = await Promise.all([
    supabase
      .from("roles")
      .select("id, code, name")
      .eq("scope", "workspace")
      .eq("workspace_id", id),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "members:manage",
    }),
    supabase
      .from("household_activity")
      .select("id, entity_type, entity_id, actor_name, summary, created_at")
      .eq("workspace_id", id)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  if (rolesResult.error) throw rolesResult.error;
  if (permissionResult.error) throw permissionResult.error;
  if (activityResult.error) throw activityResult.error;

  const userIds = [...new Set(memberships.map((membership) => membership.user_id))];
  const { data: profiles, error: profilesError } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };
  if (profilesError) throw profilesError;

  const profileById = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const roleById = new Map(rolesResult.data.map((role) => [role.id, role.name]));
  const canManageMembers = Boolean(permissionResult.data);

  return (
    <div>
      <Link href="/workspaces" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver a hogares</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Hogar · {workspace.default_currency}</p>
          <h1>{workspace.name}</h1>
          <p>Gestiona tareas, presupuestos, alimentación y miembros del hogar.</p>
        </div>
        {canManageMembers && (
          <Modal
            buttonLabel="Agregar miembro"
            title={`Agregar miembro a ${workspace.name}`}
            buttonClassName="basic-button basic-button-primary"
            icon={<IconUsers size={17} />}
          >
            <MemberForm workspaceId={id} allowAdminRole={isSuperadmin} />
          </Modal>
        )}
      </header>

      <section className="workspace-quick-grid mb-4" aria-label="Módulos del hogar">
        <Link href={`/workspaces/${id}/tasks`} className="workspace-quick-card household">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconTasks size={13} />
              Tareas
            </span>
            <IconArrowUpRight size={16} className="text-[#66756b]" />
          </div>
          <strong>Tareas compartidas</strong>
          <small>Asigna pendientes, prioridades y fechas límite.</small>
        </Link>

        <Link href={`/workspaces/${id}/budgets`} className="workspace-quick-card household">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconChart size={13} />
              Finanzas
            </span>
            <IconArrowUpRight size={16} className="text-[#66756b]" />
          </div>
          <strong>Presupuestos y gastos</strong>
          <small>Gráficos por categoría, ritmo esperado y responsables.</small>
        </Link>

        <Link href={`/workspaces/${id}/food`} className="workspace-quick-card household">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconFood size={13} />
              Alimentación
            </span>
            <IconArrowUpRight size={16} className="text-[#66756b]" />
          </div>
          <strong>Mercado y recetas</strong>
          <small>Lista mensual, recetas y plan de comidas.</small>
        </Link>
      </section>

      <section className="planner-card mb-4">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Actividad compartida</p>
            <h2>Reciente en el hogar</h2>
          </div>
          <span className="planner-pill neutral">{activityResult.data.length}</span>
        </div>
        {activityResult.data.length > 0 ? (
          <ol className="household-activity-list">
            {activityResult.data.map((activity) => (
              <li key={activity.id}>
                <Link
                  href={activity.entity_type === "task" ? `/workspaces/${id}/tasks` : `/workspaces/${id}/budgets`}
                  className="household-activity-item"
                >
                  <span className="household-activity-type">
                    {activity.entity_type === "task" ? "Tarea" : "Movimiento"}
                  </span>
                  <span className="household-activity-copy">
                    <strong>{activity.actor_name}</strong>
                    <span>{activity.summary}</span>
                  </span>
                  <time dateTime={activity.created_at}>
                    {new Intl.DateTimeFormat("es-CO", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "America/Bogota",
                    }).format(new Date(activity.created_at))}
                  </time>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="planner-empty">Todavía no hay actividad reciente que puedas consultar.</p>
        )}
      </section>

      <section className="planner-card">
        <div className="planner-card-header">
          <div>
            <p className="planner-eyebrow">Equipo</p>
            <h2>Miembros y roles</h2>
          </div>
          <span className="planner-pill neutral">{memberships.length}</span>
        </div>
        {isSuperadmin && (
          <p className="mb-2 text-xs leading-5 text-[#68776d]">
            El rol Administrador concede los permisos de gestión del hogar. Desde aquí
            puedes cambiar el rol y activar o suspender el acceso de cada miembro.
          </p>
        )}
        <div className="divide-y divide-[#ecf0ea]">
          {memberships.map((membership) => (
            <div
              key={membership.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <p className="text-sm font-semibold text-[#1b2b21]">
                {profileById.get(membership.user_id) || "Cuenta invitada"}
              </p>
              <div className="flex items-center gap-2">
                <span className="planner-pill">
                  {roleById.get(membership.role_id) || "Rol"}
                </span>
                <span className="planner-pill neutral">{membership.status}</span>
                {isSuperadmin && (
                  <MembershipAccessForm
                    workspaceId={id}
                    membershipId={membership.id}
                    roleCode={rolesResult.data.find((role) => role.id === membership.role_id)?.code || "member"}
                    status={membership.status}
                  />
                )}
              </div>
            </div>
          ))}
          {memberships.length === 0 && (
            <p className="planner-empty py-4">Este hogar aún no tiene miembros.</p>
          )}
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MemberForm } from "../member-form";
import { MembershipAccessForm } from "./membership-access-form";
import { Modal } from "@/components/modal";
import { ViewTabs } from "@/components/view-tabs";
import { EmptyState } from "@/components/form-controls";
import {
  IconArrowLeft,
  IconArrowUpRight,
  IconChart,
  IconFood,
  IconSliders,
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
        <IconArrowLeft size={14} />
        <span>Volver a hogares</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Hogar · {workspace.default_currency}</p>
          <h1>{workspace.name}</h1>
        </div>
        {canManageMembers && (
          <Modal
            buttonLabel="Agregar miembro"
            title={`Agregar miembro`}
            subtitle={`Invita o activa una persona en ${workspace.name}.`}
            buttonClassName="basic-button basic-button-primary"
            icon={<IconUsers size={15} />}
          >
            <MemberForm workspaceId={id} allowAdminRole={isSuperadmin} />
          </Modal>
        )}
      </header>

      <section className="workspace-quick-grid three mb-5" aria-label="Módulos del hogar">
        <Link href={`/workspaces/${id}/tasks`} className="workspace-quick-card household">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconTasks size={12} />
              Tareas
            </span>
            <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
          </div>
          <strong>Tareas compartidas</strong>
          <small>Pendientes, responsables y fechas.</small>
        </Link>

        <Link href={`/workspaces/${id}/budgets`} className="workspace-quick-card household">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconChart size={12} />
              Finanzas
            </span>
            <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
          </div>
          <strong>Presupuestos y gastos</strong>
          <small>Avance mensual y categorías.</small>
        </Link>

        <Link href={`/workspaces/${id}/food`} className="workspace-quick-card household">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconFood size={12} />
              Alimentación
            </span>
            <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
          </div>
          <strong>Mercado y recetas</strong>
          <small>Lista mensual y plan de comidas.</small>
        </Link>
      </section>

      <ViewTabs
        ariaLabel="Secciones del hogar"
        tabs={[
          {
            id: "activity",
            label: "Actividad",
            count: activityResult.data.length,
            content:
              activityResult.data.length > 0 ? (
                <section className="planner-card planner-card-flush">
                  <ol className="household-activity-list">
                    {activityResult.data.map((activity) => (
                      <li key={activity.id}>
                        <Link
                          href={
                            activity.entity_type === "task"
                              ? `/workspaces/${id}/tasks`
                              : `/workspaces/${id}/budgets`
                          }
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
                </section>
              ) : (
                <EmptyState
                  title="Sin actividad reciente"
                  description="Los cambios en tareas y gastos aparecerán aquí."
                />
              ),
          },
          {
            id: "members",
            label: "Miembros",
            count: memberships.length,
            content:
              memberships.length > 0 ? (
                <section className="planner-card planner-card-flush">
                  <div className="p-list">
                    {memberships.map((membership) => {
                      const displayName =
                        profileById.get(membership.user_id) || "Cuenta invitada";
                      const roleCode =
                        rolesResult.data.find((role) => role.id === membership.role_id)?.code ||
                        "member";
                      return (
                        <div key={membership.id} className="p-list-row">
                          <div className="p-list-main">
                            <p className="p-list-title">{displayName}</p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="planner-pill">
                                {roleById.get(membership.role_id) || "Rol"}
                              </span>
                              <span className="planner-pill neutral">{membership.status}</span>
                            </div>
                          </div>
                          {isSuperadmin && (
                            <Modal
                              buttonLabel="Gestionar"
                              title={`Acceso de ${displayName}`}
                              subtitle="Actualiza el rol o estado de esta membresía."
                              buttonClassName="basic-button basic-button-sm"
                              icon={<IconSliders size={13} />}
                              size="sm"
                            >
                              <MembershipAccessForm
                                workspaceId={id}
                                membershipId={membership.id}
                                roleCode={roleCode}
                                status={membership.status}
                              />
                            </Modal>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <EmptyState
                  icon={<IconUsers size={18} />}
                  title="Sin miembros"
                  description="Este hogar aún no tiene personas asignadas."
                />
              ),
          },
        ]}
      />
    </div>
  );
}

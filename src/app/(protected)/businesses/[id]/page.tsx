import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BusinessMemberForm } from "../member-form";
import { Modal } from "@/components/modal";
import { EmptyState } from "@/components/form-controls";
import {
  IconArrowLeft,
  IconArrowUpRight,
  IconChart,
  IconSwap,
  IconTasks,
  IconUsers,
} from "@/components/icons";

type BusinessPageProps = {
  params: Promise<{ id: string }>;
};

export default function BusinessPage({ params }: BusinessPageProps) {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando emprendimiento...</div>}>
      <BusinessDetails params={params} />
    </Suspense>
  );
}

async function BusinessDetails({ params }: BusinessPageProps) {
  const { id } = await params;
  const user = await requireUser();
  const supabase = await createClient();
  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency")
    .eq("id", id)
    .maybeSingle();

  if (businessError) throw businessError;
  if (!business || business.kind !== "business") notFound();

  const { data: ownMembership, error: ownMembershipError } = await supabase
    .from("workspace_memberships")
    .select("id")
    .eq("workspace_id", id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (ownMembershipError) throw ownMembershipError;
  if (!ownMembership) notFound();

  const [membershipsResult, rolesResult, permissionResult] = await Promise.all([
    supabase
      .from("workspace_memberships")
      .select("id, user_id, role_id, status")
      .eq("workspace_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("roles")
      .select("id, code, name")
      .eq("scope", "workspace")
      .eq("workspace_id", id),
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: id,
      p_permission_code: "members:manage",
    }),
  ]);

  if (membershipsResult.error) throw membershipsResult.error;
  if (rolesResult.error) throw rolesResult.error;
  if (permissionResult.error) throw permissionResult.error;

  const memberships = membershipsResult.data ?? [];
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
      <Link href="/businesses" className="planner-back-link">
        <IconArrowLeft size={14} />
        <span>Volver a emprendimientos</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Negocio · {business.default_currency}</p>
          <h1>{business.name}</h1>
        </div>
        {canManageMembers && (
          <Modal
            buttonLabel="Agregar miembro"
            title="Agregar miembro"
            subtitle={`Incorpora una persona al equipo de ${business.name}.`}
            buttonClassName="basic-button basic-button-primary"
            icon={<IconUsers size={15} />}
          >
            <BusinessMemberForm businessId={id} />
          </Modal>
        )}
      </header>

      <section className="workspace-quick-grid three mb-5" aria-label="Módulos del emprendimiento">
        <Link href={`/businesses/${id}/tasks`} className="workspace-quick-card business">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconTasks size={12} />
              Tareas
            </span>
            <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
          </div>
          <strong>Tareas del negocio</strong>
          <small>Pendientes y responsables.</small>
        </Link>

        <Link href={`/businesses/${id}/finance`} className="workspace-quick-card business">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconChart size={12} />
              Finanzas
            </span>
            <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
          </div>
          <strong>Ingresos y gastos</strong>
          <small>Presupuestos y gráficos en {business.default_currency}.</small>
        </Link>

        <Link href={`/businesses/${id}/capital`} className="workspace-quick-card business">
          <div className="workspace-quick-card-top">
            <span className="workspace-quick-badge">
              <IconSwap size={12} />
              Capital
            </span>
            <IconArrowUpRight size={14} style={{ color: "var(--muted)" }} />
          </div>
          <strong>Capital y utilidades</strong>
          <small>Aportes recibidos y retiros.</small>
        </Link>
      </section>

      <section className="planner-card planner-card-flush">
        <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--border-soft)" }}>
          <h2 className="m-0 text-sm font-semibold">Equipo</h2>
          <span className="planner-pill neutral">{memberships.length}</span>
        </div>
        {memberships.length > 0 ? (
          <div className="p-list">
            {memberships.map((membership) => (
              <div key={membership.id} className="p-list-row">
                <p className="p-list-title">
                  {profileById.get(membership.user_id) || "Cuenta invitada"}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="planner-pill">
                    {roleById.get(membership.role_id) || "Rol"}
                  </span>
                  <span className="planner-pill neutral">{membership.status}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<IconUsers size={18} />}
              title="Sin equipo"
              description="Este emprendimiento aún no tiene miembros."
            />
          </div>
        )}
      </section>
    </div>
  );
}

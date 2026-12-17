import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BusinessMemberForm } from "../member-form";
import { Modal } from "@/components/modal";

type BusinessPageProps = {
  params: Promise<{ id: string }>;
};

export default function BusinessPage({ params }: BusinessPageProps) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando emprendimiento...
        </main>
      }
    >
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

  if (businessError) {
    throw businessError;
  }
  if (!business || business.kind !== "business") {
    notFound();
  }

  const { data: ownMembership, error: ownMembershipError } = await supabase
    .from("workspace_memberships")
    .select("id")
    .eq("workspace_id", id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (ownMembershipError) throw ownMembershipError;
  if (!ownMembership) notFound();

  const [membershipsResult, rolesResult, permissionResult] =
    await Promise.all([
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

  if (membershipsResult.error) {
    throw membershipsResult.error;
  }
  if (rolesResult.error) {
    throw rolesResult.error;
  }
  if (permissionResult.error) {
    throw permissionResult.error;
  }

  const memberships = membershipsResult.data ?? [];
  const userIds = [...new Set(memberships.map((membership) => membership.user_id))];
  const { data: profiles, error: profilesError } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, display_name").in("id", userIds)
      : { data: [], error: null };

  if (profilesError) {
    throw profilesError;
  }

  const profileById = new Map(
    profiles.map((profile) => [profile.id, profile.display_name]),
  );
  const roleById = new Map(
    rolesResult.data.map((role) => [role.id, role.name]),
  );
  const canManageMembers = Boolean(permissionResult.data);

  return (
    <main>
      <div>
        <Link
          href="/businesses"
          className="text-sm font-medium text-[#477052] hover:underline"
        >
          ← Volver a emprendimientos
        </Link>
        <header className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
            Emprendimiento · {business.default_currency}
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <h1 className="text-2xl font-semibold tracking-tight">{business.name}</h1>
            {canManageMembers && (
              <Modal
                buttonLabel="Agregar miembro"
                title={`Agregar miembro a ${business.name}`}
                buttonClassName="basic-button basic-button-primary"
              >
                <BusinessMemberForm businessId={id} />
              </Modal>
            )}
          </div>
        </header>

        <nav className="basic-subnav" aria-label="Secciones del emprendimiento">
          <Link href={`/businesses/${id}/tasks`}>Tareas</Link>
          <Link href={`/businesses/${id}/finance`}>Finanzas</Link>
          <Link href={`/businesses/${id}/capital`}>Capital y utilidades</Link>
        </nav>

        <section className="mt-7 rounded-2xl border border-[#e3e9e1] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Equipo y roles</h2>
          <div className="mt-4 divide-y divide-[#edf0ec]">
            {memberships.map((membership) => (
              <div
                key={membership.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <p className="text-sm font-medium text-[#405247]">
                  {profileById.get(membership.user_id) || "Cuenta invitada"}
                </p>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#eff4ef] px-3 py-1 text-xs font-medium text-[#477052]">
                    {roleById.get(membership.role_id) || "Rol"}
                  </span>
                  <span className="text-xs text-[#7a877e]">{membership.status}</span>
                </div>
              </div>
            ))}
            {memberships.length === 0 && (
              <p className="py-4 text-sm text-[#7a877e]">
                Este emprendimiento aún no tiene equipo.
              </p>
            )}
          </div>
        </section>

      </div>
    </main>
  );
}

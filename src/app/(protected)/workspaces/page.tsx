import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { isCurrentUserSuperadmin } from "@/lib/auth";
import { EmptyState } from "@/components/form-controls";
import { IconArrowUpRight, IconHouseholds, IconPlus } from "@/components/icons";

export default function WorkspacesPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando hogares...</div>}>
      <WorkspaceList />
    </Suspense>
  );
}

async function WorkspaceList() {
  const supabase = await createClient();
  const [{ data: workspaces, error }, isSuperadmin] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id, name, kind, default_currency, created_at")
      .eq("kind", "household")
      .order("created_at", { ascending: false }),
    isCurrentUserSuperadmin(),
  ]);

  if (error) throw error;

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Espacios compartidos</p>
          <h1>Hogares</h1>
          <p>Presupuestos, tareas compartidas y alimentación.</p>
        </div>
        {isSuperadmin && (
          <Link href="/admin/households" className="basic-button basic-button-primary">
            <IconPlus size={16} />
            <span>Crear hogar</span>
          </Link>
        )}
      </header>

      {workspaces.length === 0 ? (
        <EmptyState
          icon={<IconHouseholds size={18} />}
          title="Todavía no tienes hogares"
          description={
            isSuperadmin
              ? "Crea un hogar para asignarle su administrador."
              : "Cuando te asignen a un hogar, aparecerá aquí."
          }
        />
      ) : (
        <div className="workspace-quick-grid three">
          {workspaces.map((workspace) => (
            <Link
              key={workspace.id}
              href={`/workspaces/${workspace.id}`}
              className="workspace-quick-card household"
            >
              <div className="workspace-quick-card-top">
                <span className="workspace-quick-badge">
                  <IconHouseholds size={12} />
                  {workspace.default_currency}
                </span>
                <IconArrowUpRight size={15} style={{ color: "var(--muted)" }} />
              </div>
              <strong>{workspace.name}</strong>
              <small>Tareas · Presupuestos · Mercado</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { isCurrentUserSuperadmin } from "@/lib/auth";
import { IconArrowLeft, IconArrowUpRight, IconHouseholds, IconPlus } from "@/components/icons";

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
      <Link href="/" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver al resumen</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Espacios compartidos</p>
          <h1>Hogares</h1>
          <p>Presupuestos, tareas compartidas y alimentación de cada hogar.</p>
        </div>
        {isSuperadmin && (
          <Link href="/admin/households" className="basic-button basic-button-primary">
            <IconPlus size={17} />
            <span>Crear hogar</span>
          </Link>
        )}
      </header>

      {workspaces.length === 0 ? (
        <section className="planner-card border-dashed text-center">
          <p className="font-semibold text-[#3f5246]">Todavía no tienes hogares</p>
          <p className="planner-empty mt-1">
            {isSuperadmin
              ? "Crea un hogar para asignarle su administrador."
              : "Cuando te asignen a un hogar, aparecerá aquí."}
          </p>
        </section>
      ) : (
        <div className="workspace-quick-grid">
          {workspaces.map((workspace) => (
            <Link
              key={workspace.id}
              href={`/workspaces/${workspace.id}`}
              className="workspace-quick-card household"
            >
              <div className="workspace-quick-card-top">
                <span className="workspace-quick-badge">
                  <IconHouseholds size={13} />
                  Hogar · {workspace.default_currency}
                </span>
                <IconArrowUpRight size={17} className="text-[#66756b]" />
              </div>
              <strong className="mt-1 text-lg">{workspace.name}</strong>
              <small>Tareas · Presupuestos · Mercado y recetas</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

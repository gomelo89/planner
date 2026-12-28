import Link from "next/link";
import { Suspense } from "react";
import { isCurrentUserSuperadmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/form-controls";
import { IconArrowUpRight, IconBriefcase, IconPlus } from "@/components/icons";

export default function BusinessesPage() {
  return (
    <Suspense fallback={<div className="planner-loading">Cargando emprendimientos...</div>}>
      <BusinessList />
    </Suspense>
  );
}

async function BusinessList() {
  const supabase = await createClient();
  const [{ data: businesses, error }, isSuperadmin] = await Promise.all([
    supabase
      .from("workspaces")
      .select("id, name, kind, default_currency, created_at")
      .eq("kind", "business")
      .order("created_at", { ascending: false }),
    isCurrentUserSuperadmin(),
  ]);

  if (error) throw error;

  return (
    <div>
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Negocios</p>
          <h1>Emprendimientos</h1>
          <p>Tareas, finanzas operativas y capital independiente.</p>
        </div>
        {isSuperadmin && (
          <Link href="/admin/businesses" className="basic-button basic-button-primary">
            <IconPlus size={16} />
            <span>Crear negocio</span>
          </Link>
        )}
      </header>

      {businesses.length === 0 ? (
        <EmptyState
          icon={<IconBriefcase size={18} />}
          title="Todavía no tienes emprendimientos"
          description={
            isSuperadmin
              ? "Crea un emprendimiento y asigna su administrador."
              : "Cuando te asignen a un negocio, aparecerá aquí."
          }
        />
      ) : (
        <div className="workspace-quick-grid three">
          {businesses.map((business) => (
            <Link
              key={business.id}
              href={`/businesses/${business.id}`}
              className="workspace-quick-card business"
            >
              <div className="workspace-quick-card-top">
                <span className="workspace-quick-badge">
                  <IconBriefcase size={12} />
                  {business.default_currency}
                </span>
                <IconArrowUpRight size={15} style={{ color: "var(--muted)" }} />
              </div>
              <strong>{business.name}</strong>
              <small>Tareas · Finanzas · Capital</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

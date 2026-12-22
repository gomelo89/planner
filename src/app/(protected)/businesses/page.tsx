import Link from "next/link";
import { Suspense } from "react";
import { isCurrentUserSuperadmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { IconArrowLeft, IconArrowUpRight, IconBriefcase, IconPlus } from "@/components/icons";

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
      <Link href="/" className="planner-back-link">
        <IconArrowLeft size={15} />
        <span>Volver al resumen</span>
      </Link>

      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Negocios</p>
          <h1>Emprendimientos</h1>
          <p>Espacios separados con tareas, finanzas y capital propio.</p>
        </div>
        {isSuperadmin && (
          <Link href="/admin/businesses" className="basic-button basic-button-primary">
            <IconPlus size={17} />
            <span>Crear emprendimiento</span>
          </Link>
        )}
      </header>

      {businesses.length === 0 ? (
        <section className="planner-card border-dashed text-center">
          <p className="font-semibold text-[#3f5246]">Todavía no tienes emprendimientos</p>
          <p className="planner-empty mt-1">
            {isSuperadmin
              ? "Crea un emprendimiento y asigna su administrador."
              : "Cuando te asignen a un negocio, aparecerá aquí."}
          </p>
        </section>
      ) : (
        <div className="workspace-quick-grid">
          {businesses.map((business) => (
            <Link
              key={business.id}
              href={`/businesses/${business.id}`}
              className="workspace-quick-card business"
            >
              <div className="workspace-quick-card-top">
                <span className="workspace-quick-badge">
                  <IconBriefcase size={13} />
                  Negocio · {business.default_currency}
                </span>
                <IconArrowUpRight size={17} className="text-[#66756b]" />
              </div>
              <strong className="mt-1 text-lg">{business.name}</strong>
              <small>Tareas · Finanzas · Capital y utilidades</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

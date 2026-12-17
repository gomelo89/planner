import Link from "next/link";
import { Suspense } from "react";
import { isCurrentUserSuperadmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default function BusinessesPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando emprendimientos...
        </main>
      }
    >
      <BusinessList />
    </Suspense>
  );
}

async function BusinessList() {
  const supabase = await createClient();
  const { data: businesses, error } = await supabase
    .from("workspaces")
    .select("id, name, kind, default_currency, created_at")
    .eq("kind", "business")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  const isSuperadmin = await isCurrentUserSuperadmin();

  return (
    <main className="min-h-screen bg-[#f4f6f2] px-5 py-8 text-[#1b2b21] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-sm font-medium text-[#477052] hover:underline">
              ← Volver al resumen
            </Link>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">
              Emprendimientos
            </h1>
            <p className="mt-2 text-sm text-[#68776d]">
              Negocios separados con tareas y finanzas propias.
            </p>
          </div>
          {isSuperadmin && (
            <Link
              href="/admin/businesses"
              className="rounded-xl bg-[#193f30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24533d]"
            >
              Crear emprendimiento
            </Link>
          )}
        </header>

        {businesses.length === 0 ? (
          <section className="mt-7 rounded-2xl border border-dashed border-[#d9e2d8] bg-white px-5 py-10 text-center">
            <p className="font-medium text-[#405247]">Todavía no tienes emprendimientos</p>
            <p className="mt-2 text-sm text-[#7a877e]">
              {isSuperadmin
                ? "Crea un emprendimiento y asigna su administrador."
                : "Cuando te asignen a un negocio, aparecerá aquí."}
            </p>
          </section>
        ) : (
          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            {businesses.map((business) => (
              <Link
                key={business.id}
                href={`/businesses/${business.id}`}
                className="rounded-2xl border border-[#e3e9e1] bg-white p-5 shadow-[0_8px_24px_rgba(27,43,33,0.035)] transition hover:border-[#b8cbb8]"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                  Emprendimiento · {business.default_currency}
                </p>
                <h2 className="mt-2 text-lg font-semibold">{business.name}</h2>
                <p className="mt-3 text-sm font-medium text-[#477052]">
                  Abrir negocio →
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

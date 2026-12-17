import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { isCurrentUserSuperadmin } from "@/lib/auth";

export default function WorkspacesPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#f4f6f2] text-sm text-[#68776d]">
          Cargando hogares...
        </main>
      }
    >
      <WorkspaceList />
    </Suspense>
  );
}

async function WorkspaceList() {
  const supabase = await createClient();
  const { data: workspaces, error } = await supabase
    .from("workspaces")
    .select("id, name, kind, created_at")
    .eq("kind", "household")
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
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">Hogares</h1>
            <p className="mt-2 text-sm text-[#68776d]">
              Espacios compartidos a los que tienes acceso.
            </p>
          </div>
          {isSuperadmin && (
            <Link
              href="/admin/households"
              className="rounded-xl bg-[#193f30] px-4 py-3 text-sm font-semibold text-white hover:bg-[#24533d]"
            >
              Crear hogar
            </Link>
          )}
        </header>

        {workspaces.length === 0 ? (
          <section className="mt-7 rounded-2xl border border-dashed border-[#d9e2d8] bg-white px-5 py-10 text-center">
            <p className="font-medium text-[#405247]">Todavía no tienes hogares</p>
            <p className="mt-2 text-sm text-[#7a877e]">
              {isSuperadmin
                ? "Crea un hogar para asignarle su administrador."
                : "Cuando te asignen a un hogar, aparecerá aquí."}
            </p>
          </section>
        ) : (
          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            {workspaces.map((workspace) => (
              <Link
                key={workspace.id}
                href={`/workspaces/${workspace.id}`}
                className="rounded-2xl border border-[#e3e9e1] bg-white p-5 shadow-[0_8px_24px_rgba(27,43,33,0.035)] transition hover:border-[#b8cbb8]"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#758279]">
                  Hogar · COP
                </p>
                <h2 className="mt-2 text-lg font-semibold">{workspace.name}</h2>
                <p className="mt-3 text-sm font-medium text-[#477052]">Ver miembros →</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

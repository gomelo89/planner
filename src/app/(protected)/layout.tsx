import { Suspense, type ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { isCurrentUserSuperadmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";

export const instant = false;

async function AuthenticatedContent({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  const [membershipsResult, isSuperadmin] = await Promise.all([
    supabase
      .from("workspace_memberships")
      .select("workspace_id")
      .eq("user_id", user.id)
      .eq("status", "active"),
    isCurrentUserSuperadmin(),
  ]);

  if (membershipsResult.error) {
    throw membershipsResult.error;
  }

  const workspaceIds = [
    ...new Set((membershipsResult.data ?? []).map((membership) => membership.workspace_id)),
  ];
  const { data: workspaceRows, error: workspaceError } =
    workspaceIds.length > 0
      ? await supabase
          .from("workspaces")
          .select("id, name, kind")
          .in("id", workspaceIds)
          .in("kind", ["household", "business"])
          .order("name", { ascending: true })
      : { data: [], error: null };
  if (workspaceError) throw workspaceError;

  const workspaces = (workspaceRows ?? []).flatMap((workspace) =>
    workspace.kind === "household" || workspace.kind === "business"
      ? [{ id: workspace.id, name: workspace.name, kind: workspace.kind }]
      : [],
  );

  return (
    <AppShell workspaces={workspaces} isSuperadmin={isSuperadmin}>
      {children}
    </AppShell>
  );
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <main style={{ padding: 24, color: "#68707d" }}>
          Verificando sesión...
        </main>
      }
    >
      <AuthenticatedContent>{children}</AuthenticatedContent>
    </Suspense>
  );
}

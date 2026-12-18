import { Suspense, type ReactNode } from "react";
import { requireUser, isCurrentUserSuperadmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";

export const instant = false;

async function AuthenticatedContent({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();

  const [membershipsResult, isSuperadmin, unreadResult] = await Promise.all([
    supabase
      .from("workspace_memberships")
      .select("workspace_id")
      .eq("user_id", user.id)
      .eq("status", "active"),
    isCurrentUserSuperadmin(),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_user_id", user.id)
      .is("read_at", null),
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
    <AppShell
      workspaces={workspaces}
      isSuperadmin={isSuperadmin}
      unreadNotifications={unreadResult.count ?? 0}
    >
      {children}
    </AppShell>
  );
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="planner-loading">Verificando sesión...</div>}>
      <AuthenticatedContent>{children}</AuthenticatedContent>
    </Suspense>
  );
}

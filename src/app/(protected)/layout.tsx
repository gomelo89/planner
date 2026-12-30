import { Suspense, type ReactNode } from "react";
import { requireUser, isCurrentUserSuperadmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { ToastProvider } from "@/components/toast-provider";
import { ProfileCompletionNotice } from "@/components/profile-completion-notice";

export const instant = false;

async function AuthenticatedContent({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();

  const [membershipsResult, isSuperadmin, unreadResult, profileResult] = await Promise.all([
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
    supabase.from("profiles").select("display_name, first_name, last_name, avatar_path, profile_completed").eq("id", user.id).maybeSingle(),
  ]);

  if (membershipsResult.error) {
    throw membershipsResult.error;
  }
  if (profileResult.error) throw profileResult.error;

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
  const emailLocalPart = user.email?.split("@")[0]?.trim().toLocaleLowerCase();
  const candidateNames = [
    user.user_metadata?.display_name,
    user.user_metadata?.full_name,
    user.user_metadata?.name,
    profileResult.data?.display_name,
  ];
  const userName =
    candidateNames
      .filter((name): name is string => typeof name === "string")
      .map((name) => name.trim())
      .find((name) => name.length > 0 && name.toLocaleLowerCase() !== emailLocalPart) ||
    "bienvenida";
  const avatarUrl = profileResult.data?.avatar_path
    ? (await supabase.storage.from("profile-avatars").createSignedUrl(profileResult.data.avatar_path, 3600)).data?.signedUrl ?? null
    : null;

  return (
    <ToastProvider userId={user.id} userName={userName}>
      <AppShell
        workspaces={workspaces}
        isSuperadmin={isSuperadmin}
        unreadNotifications={unreadResult.count ?? 0}
        profile={{
          name: userName,
          avatarUrl,
          complete: profileResult.data?.profile_completed ?? true,
        }}
      >
        {!profileResult.data?.profile_completed && <ProfileCompletionNotice />}
        {children}
      </AppShell>
    </ToastProvider>
  );
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="planner-loading">Verificando sesión...</div>}>
      <AuthenticatedContent>{children}</AuthenticatedContent>
    </Suspense>
  );
}

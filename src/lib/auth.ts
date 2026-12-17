import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error && error.name !== "AuthSessionMissingError") {
    throw error;
  }

  if (!user) {
    redirect("/login");
  }

  return user;
}

async function hasSuperadminRole(userId: string) {
  const supabase = await createClient();
  const { data: role, error: roleError } = await supabase
    .from("roles")
    .select("id")
    .eq("scope", "global")
    .eq("code", "superadmin")
    .maybeSingle();

  if (roleError) {
    throw roleError;
  }

  if (!role) {
    throw new Error("No se encontró el rol global superadmin en la base de datos.");
  }

  const { data: assignments, error: assignmentError } = await supabase
    .from("user_global_roles")
    .select("role_id")
    .eq("user_id", userId);

  if (assignmentError) {
    throw assignmentError;
  }

  return assignments.some((assignment) => assignment.role_id === role.id);
}

export async function isCurrentUserSuperadmin() {
  const user = await requireUser();
  return hasSuperadminRole(user.id);
}

export async function requireSuperadmin() {
  const user = await requireUser();

  if (!(await hasSuperadminRole(user.id))) {
    redirect("/");
  }

  return user;
}

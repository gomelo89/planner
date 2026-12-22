"use server";

import { revalidatePath } from "next/cache";
import { isCurrentUserSuperadmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAuthUserByEmail } from "@/lib/supabase/admin-users";
import { createClient } from "@/lib/supabase/server";

export type MemberFormState = {
  status: "idle" | "success" | "error";
  message: string;
};

export type MembershipAccessState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function updateHouseholdMembershipAccess(
  workspaceId: string,
  membershipId: string,
  _previousState: MembershipAccessState,
  formData: FormData,
): Promise<MembershipAccessState> {
  await requireUser();
  if (!(await isCurrentUserSuperadmin())) {
    return { status: "error", message: "Solo el superadministrador puede cambiar estos permisos." };
  }

  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(workspaceId) || !uuidPattern.test(membershipId)) {
    return { status: "error", message: "El identificador no es válido." };
  }

  const roleCode = String(formData.get("roleCode") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!(["admin", "member"] as const).includes(roleCode as "admin" | "member")) {
    return { status: "error", message: "Selecciona un rol válido." };
  }
  if (!(["active", "suspended", "revoked"] as const).includes(status as "active" | "suspended" | "revoked")) {
    return { status: "error", message: "Selecciona un estado válido." };
  }

  const supabase = await createClient();
  const { data: role, error: roleError } = await supabase
    .from("roles")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("scope", "workspace")
    .eq("code", roleCode)
    .maybeSingle();
  if (roleError) return { status: "error", message: roleError.message };
  if (!role) return { status: "error", message: "No se encontró ese rol para el hogar." };

  const { data: updatedMembership, error: updateError } = await supabase
    .from("workspace_memberships")
    .update({
      role_id: role.id,
      status,
    })
    .eq("id", membershipId)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (updateError) return { status: "error", message: updateError.message };
  if (!updatedMembership) return { status: "error", message: "No se encontró la membresía del hogar." };

  revalidatePath(`/workspaces/${workspaceId}`);
  revalidatePath("/workspaces");
  return { status: "success", message: "Permisos del miembro actualizados." };
}

export async function addHouseholdMember(
  workspaceId: string,
  _previousState: MemberFormState,
  formData: FormData,
): Promise<MemberFormState> {
  await requireUser();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId)) {
    return { status: "error", message: "El identificador del hogar no es válido." };
  }

  const displayName = String(formData.get("displayName") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const passwordConfirmation = String(formData.get("passwordConfirmation") ?? "");
  const roleCode = String(formData.get("roleCode") ?? "");

  if (!displayName || displayName.length > 120) {
    return {
      status: "error",
      message: "El nombre debe tener entre 1 y 120 caracteres.",
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Escribe un correo válido." };
  }

  if (roleCode !== "admin" && roleCode !== "member") {
    return { status: "error", message: "Selecciona un rol válido." };
  }

  const supabase = await createClient();
  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("kind")
    .eq("id", workspaceId)
    .maybeSingle();

  if (workspaceError) {
    return { status: "error", message: workspaceError.message };
  }
  if (!workspace || workspace.kind !== "household") {
    return { status: "error", message: "No se encontró el hogar." };
  }

  const [permissionResult, isSuperadmin] = await Promise.all([
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: workspaceId,
      p_permission_code: "members:manage",
    }),
    isCurrentUserSuperadmin(),
  ]);

  if (permissionResult.error) {
    return { status: "error", message: permissionResult.error.message };
  }
  if (!permissionResult.data) {
    return {
      status: "error",
      message: "No tienes permiso para agregar personas a este hogar.",
    };
  }
  if (roleCode === "admin" && !isSuperadmin) {
    return {
      status: "error",
      message: "Solo el superadministrador puede asignar el rol de administrador.",
    };
  }

  const adminClient = createAdminClient();
  const lookup = await findAuthUserByEmail(adminClient, email);

  if (lookup.error) {
    return { status: "error", message: lookup.error.message };
  }

  if (lookup.user) {
    const { data: existingMembership, error: membershipCheckError } = await supabase
      .from("workspace_memberships")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", lookup.user.id)
      .maybeSingle();

    if (membershipCheckError) {
      return { status: "error", message: membershipCheckError.message };
    }
    if (existingMembership) {
      return {
        status: "error",
        message: "Esta cuenta ya pertenece al hogar.",
      };
    }
  }

  const isExistingConfirmedUser = Boolean(lookup.user?.email_confirmed_at);
  let accountMessage: string;

  if (isExistingConfirmedUser) {
    accountMessage = "La cuenta ya estaba activa; se conservó su contraseña actual.";
  } else {
    if (password.length < 12) {
      return {
        status: "error",
        message: "La contraseña inicial debe tener al menos 12 caracteres.",
      };
    }

    if (password !== passwordConfirmation) {
      return { status: "error", message: "Las contraseñas no coinciden." };
    }

    if (lookup.user) {
      const { error: updateError } = await adminClient.auth.admin.updateUserById(
        lookup.user.id,
        {
          password,
          email_confirm: true,
          user_metadata: {
            ...lookup.user.user_metadata,
            display_name: displayName,
          },
        },
      );

      if (updateError) {
        return { status: "error", message: updateError.message };
      }

      accountMessage = "La cuenta pendiente se activó y recibió una contraseña inicial.";
    } else {
      const { error: createError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      });

      if (createError) {
        return { status: "error", message: createError.message };
      }

      accountMessage = "La cuenta se creó y confirmó sin enviar correo.";
    }
  }

  const { error } = await supabase.rpc("add_household_member_by_email", {
    p_workspace_id: workspaceId,
    p_email: email,
    p_role_code: roleCode,
  });

  if (error) {
    return {
      status: "error",
      message: `${accountMessage} No se pudo asignar al hogar: ${error.message} Puedes volver a intentar agregar la cuenta.`,
    };
  }

  revalidatePath(`/workspaces/${workspaceId}`);
  return {
    status: "success",
    message: `${accountMessage} La persona se agregó al hogar. Comparte la contraseña por un canal seguro.`,
  };
}

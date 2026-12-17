"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAuthUserByEmail } from "@/lib/supabase/admin-users";
import { createClient } from "@/lib/supabase/server";

export type BusinessMemberState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function addBusinessMember(
  businessId: string,
  _previousState: BusinessMemberState,
  formData: FormData,
): Promise<BusinessMemberState> {
  await requireUser();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(businessId)) {
    return { status: "error", message: "El identificador del emprendimiento no es válido." };
  }

  const displayName = String(formData.get("displayName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const passwordConfirmation = String(formData.get("passwordConfirmation") ?? "");

  if (!displayName || displayName.length > 120) {
    return { status: "error", message: "El nombre debe tener entre 1 y 120 caracteres." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Escribe un correo válido." };
  }

  const supabase = await createClient();
  const { data: business, error: businessError } = await supabase
    .from("workspaces")
    .select("kind")
    .eq("id", businessId)
    .maybeSingle();

  if (businessError) {
    return { status: "error", message: businessError.message };
  }
  if (!business || business.kind !== "business") {
    return { status: "error", message: "No se encontró el emprendimiento." };
  }

  const [permissionResult] = await Promise.all([
    supabase.rpc("has_workspace_permission", {
      p_workspace_id: businessId,
      p_permission_code: "members:manage",
    }),
  ]);

  if (permissionResult.error) {
    return { status: "error", message: permissionResult.error.message };
  }
  if (!permissionResult.data) {
    return {
      status: "error",
      message: "No tienes permiso para agregar personas al emprendimiento.",
    };
  }

  const adminClient = createAdminClient();
  const lookup = await findAuthUserByEmail(adminClient, email);
  if (lookup.error) {
    return { status: "error", message: lookup.error.message };
  }

  let accountMessage = "";
  if (!lookup.user) {
    if (password.length < 12) {
      return {
        status: "error",
        message: "La contraseña inicial debe tener al menos 12 caracteres.",
      };
    }
    if (password !== passwordConfirmation) {
      return { status: "error", message: "Las contraseñas no coinciden." };
    }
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
  } else if (!lookup.user.email_confirmed_at) {
    if (password.length < 12) {
      return {
        status: "error",
        message: "La contraseña inicial debe tener al menos 12 caracteres.",
      };
    }
    if (password !== passwordConfirmation) {
      return { status: "error", message: "Las contraseñas no coinciden." };
    }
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
    accountMessage = "La cuenta pendiente se activó.";
  } else {
    accountMessage = "La cuenta ya estaba activa.";
  }

  const { error } = await supabase.rpc("add_business_member_by_email", {
    p_workspace_id: businessId,
    p_email: email,
  });

  if (error) {
    return {
      status: "error",
      message: `${accountMessage} No se pudo asignar al emprendimiento: ${error.message}`,
    };
  }

  revalidatePath(`/businesses/${businessId}`);
  revalidatePath("/businesses");
  return {
    status: "success",
    message: `${accountMessage} La persona se agregó como miembro. Comparte la contraseña por un canal seguro si se creó o cambió.`,
  };
}

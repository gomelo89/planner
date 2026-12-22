"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAuthUserByEmail } from "@/lib/supabase/admin-users";

export type ActivateUserState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function activateExistingUser(
  _previousState: ActivateUserState,
  formData: FormData,
): Promise<ActivateUserState> {
  await requireSuperadmin();

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const passwordConfirmation = String(formData.get("passwordConfirmation") ?? "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Escribe un correo válido." };
  }

  if (password.length < 12) {
    return {
      status: "error",
      message: "La contraseña debe tener al menos 12 caracteres.",
    };
  }

  if (password !== passwordConfirmation) {
    return { status: "error", message: "Las contraseñas no coinciden." };
  }

  const adminClient = createAdminClient();
  const lookup = await findAuthUserByEmail(adminClient, email);

  if (lookup.error) {
    return { status: "error", message: lookup.error.message };
  }

  if (!lookup.user) {
    return {
      status: "error",
      message: "No existe una cuenta con ese correo en Supabase Authentication.",
    };
  }

  if (lookup.user.email_confirmed_at) {
    return {
      status: "error",
      message:
        "Esta cuenta ya está confirmada. No se modificó su contraseña; asígnale el hogar y usa su contraseña actual.",
    };
  }

  const { error } = await adminClient.auth.admin.updateUserById(lookup.user.id, {
    password,
    email_confirm: true,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/admin/users");
  return {
    status: "success",
    message:
      "Cuenta activada y contraseña establecida. No se envió ningún correo; comunica la contraseña al usuario por un canal seguro.",
  };
}

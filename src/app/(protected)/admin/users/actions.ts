"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type InviteUserState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function inviteUser(
  _previousState: InviteUserState,
  formData: FormData,
): Promise<InviteUserState> {
  await requireSuperadmin();

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Escribe un correo electrónico válido." };
  }

  if (!displayName || displayName.length > 120) {
    return {
      status: "error",
      message: "Escribe un nombre de hasta 120 caracteres.",
    };
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) {
    return {
      status: "error",
      message: "Configura NEXT_PUBLIC_SITE_URL antes de enviar invitaciones.",
    };
  }

  if (!process.env.SUPABASE_SECRET_KEY) {
    return {
      status: "error",
      message: "Configura SUPABASE_SECRET_KEY en el servidor para enviar invitaciones.",
    };
  }

  const redirectTo = new URL(
    "/auth/callback?next=/set-password",
    siteUrl,
  ).toString();
  const supabase = createAdminClient();
  const { error } = await supabase.auth.admin.inviteUserByEmail(email, {
    data: { display_name: displayName },
    redirectTo,
  });

  if (error) {
    return { status: "error", message: error.message };
  }

  revalidatePath("/admin/users");
  return {
    status: "success",
    message: `Invitación enviada a ${email}.`,
  };
}

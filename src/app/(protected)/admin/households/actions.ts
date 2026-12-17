"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAuthUserByEmail } from "@/lib/supabase/admin-users";
import { createClient } from "@/lib/supabase/server";

export type HouseholdFormState = {
  status: "idle" | "success" | "error";
  message: string;
  householdId?: string;
  inviteSent?: boolean;
};

export async function createHousehold(
  _previousState: HouseholdFormState,
  formData: FormData,
): Promise<HouseholdFormState> {
  await requireSuperadmin();

  const name = String(formData.get("name") ?? "").trim();
  const adminName = String(formData.get("adminName") ?? "").trim();
  const adminEmail = String(formData.get("adminEmail") ?? "")
    .trim()
    .toLowerCase();

  if (!name || name.length > 120) {
    return {
      status: "error",
      message: "El nombre del hogar debe tener entre 1 y 120 caracteres.",
    };
  }

  if (!adminName || adminName.length > 120) {
    return {
      status: "error",
      message: "El nombre del administrador debe tener entre 1 y 120 caracteres.",
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    return { status: "error", message: "Escribe un correo válido para el administrador." };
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
      message: "Configura SUPABASE_SECRET_KEY en el servidor para invitar usuarios.",
    };
  }

  let redirectTo: string;
  try {
    redirectTo = new URL("/auth/callback?next=/set-password", siteUrl).toString();
  } catch {
    return {
      status: "error",
      message: "NEXT_PUBLIC_SITE_URL no es una URL válida.",
    };
  }

  const adminClient = createAdminClient();
  const userLookup = await findAuthUserByEmail(adminClient, adminEmail);

  if (userLookup.error) {
    return { status: "error", message: userLookup.error.message };
  }

  let existingUser = userLookup.user;
  let inviteSent = false;

  if (!existingUser) {
    const { error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      adminEmail,
      {
        data: { display_name: adminName },
        redirectTo,
      },
    );

    if (inviteError) {
      if (inviteError.code !== "email_exists") {
        return { status: "error", message: inviteError.message };
      }

      const retryLookup = await findAuthUserByEmail(adminClient, adminEmail);
      if (retryLookup.error) {
        return { status: "error", message: retryLookup.error.message };
      }
      if (!retryLookup.user) {
        return { status: "error", message: inviteError.message };
      }

      existingUser = retryLookup.user;
    } else {
      inviteSent = true;
    }
  }

  const supabase = await createClient();
  const { data: householdId, error } = await supabase.rpc(
    "create_household_with_admin",
    {
      p_name: name,
      p_admin_email: adminEmail,
    },
  );

  if (error) {
    return {
      status: "error",
      message: inviteSent
        ? `La invitación se envió, pero no se pudo crear el hogar: ${error.message}`
        : error.message,
      inviteSent,
    };
  }

  if (!householdId) {
    throw new Error("Supabase no devolvió el identificador del hogar creado.");
  }

  revalidatePath("/admin/households");
  revalidatePath("/workspaces");
  const message = inviteSent
    ? `Invitación enviada a ${adminEmail}; hogar creado y administrador asignado.`
    : existingUser?.email_confirmed_at
      ? `La cuenta de ${adminEmail} ya existe; hogar creado y administrador asignado. No se envió otra invitación.`
      : `Hogar creado y asignado a ${adminEmail}. Esa cuenta ya existe, pero no se envió otra invitación. Si el enlace anterior venció, la persona necesitará un enlace vigente para activar su cuenta.`;

  return {
    status: "success",
    message,
    householdId,
    inviteSent,
  };
}

"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { findAuthUserByEmail } from "@/lib/supabase/admin-users";
import { createClient } from "@/lib/supabase/server";

export type BusinessFormState = {
  status: "idle" | "success" | "error";
  message: string;
  businessId?: string;
  inviteSent?: boolean;
};

export async function createBusiness(
  _previousState: BusinessFormState,
  formData: FormData,
): Promise<BusinessFormState> {
  await requireSuperadmin();

  const name = String(formData.get("name") ?? "").trim();
  const adminName = String(formData.get("adminName") ?? "").trim();
  const adminEmail = String(formData.get("adminEmail") ?? "")
    .trim()
    .toLowerCase();
  const currencyCode = String(formData.get("currencyCode") ?? "");

  if (!name || name.length > 120) {
    return { status: "error", message: "El nombre debe tener entre 1 y 120 caracteres." };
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
  if (currencyCode !== "COP" && currencyCode !== "USD") {
    return { status: "error", message: "Selecciona COP o USD." };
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
  const lookup = await findAuthUserByEmail(adminClient, adminEmail);
  if (lookup.error) {
    return { status: "error", message: lookup.error.message };
  }

  let inviteSent = false;
  if (!lookup.user) {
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
    } else {
      inviteSent = true;
    }
  }

  const supabase = await createClient();
  const { data: businessId, error } = await supabase.rpc(
    "create_business_with_admin",
    {
      p_name: name,
      p_admin_email: adminEmail,
      p_currency_code: currencyCode,
    },
  );

  if (error) {
    return {
      status: "error",
      message: inviteSent
        ? `La invitación se envió, pero no se pudo crear el emprendimiento: ${error.message}`
        : error.message,
      inviteSent,
    };
  }
  if (!businessId) {
    throw new Error("Supabase no devolvió el identificador del emprendimiento.");
  }

  revalidatePath("/admin/businesses");
  revalidatePath("/businesses");
  revalidatePath("/");

  return {
    status: "success",
    message: inviteSent
      ? `Invitación enviada a ${adminEmail}; emprendimiento creado y administrador asignado.`
      : `La cuenta de ${adminEmail} ya existe; emprendimiento creado y administrador asignado.`,
    businessId,
    inviteSent,
  };
}

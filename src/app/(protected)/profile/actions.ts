"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const allowedImageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export type ProfileActionResult = { error?: string; ok?: boolean };

export async function saveProfile(formData: FormData): Promise<ProfileActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const firstName = String(formData.get("first_name") ?? "").trim();
  const lastName = String(formData.get("last_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const avatar = formData.get("avatar");

  if (!firstName || !lastName) {
    return { error: "Escribe tu nombre y apellido para continuar." };
  }
  if (phone.length > 40 || city.length > 80) {
    return { error: "Revisa la longitud de tus datos personales." };
  }

  const displayName = `${firstName} ${lastName}`.trim();
  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", user.id)
    .maybeSingle();
  let avatarPath = currentProfile?.avatar_path ?? null;

  if (avatar instanceof File && avatar.size > 0) {
    const extension = allowedImageTypes.get(avatar.type);
    if (!extension) return { error: "La foto debe ser JPG, PNG o WebP." };
    if (avatar.size > 2 * 1024 * 1024) return { error: "La foto no puede superar 2 MB." };

    avatarPath = `${user.id}/${randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("profile-avatars")
      .upload(avatarPath, avatar, { contentType: avatar.type, upsert: false });
    if (uploadError) return { error: "No se pudo subir la foto. Inténtalo de nuevo." };

    if (currentProfile?.avatar_path) {
      await supabase.storage.from("profile-avatars").remove([currentProfile.avatar_path]);
    }
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName,
      first_name: firstName,
      last_name: lastName,
      phone: phone || null,
      city: city || null,
      avatar_path: avatarPath,
      profile_completed: true,
      profile_completed_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) return { error: "No se pudo guardar el perfil. Inténtalo de nuevo." };

  revalidatePath("/", "layout");
  revalidatePath("/profile");
  return { ok: true };
}

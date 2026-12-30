import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";

export default async function ProfilePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, phone, city, avatar_path, profile_completed")
    .eq("id", user.id)
    .maybeSingle();
  const avatarUrl = profile?.avatar_path
    ? (await supabase.storage.from("profile-avatars").createSignedUrl(profile.avatar_path, 3600)).data?.signedUrl ?? null
    : null;

  return (
    <div className="max-w-xl">
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Cuenta</p>
          <h1>Mi perfil</h1>
          <p>Consulta y actualiza la información con la que Planner te identifica.</p>
        </div>
      </header>
      <section className="planner-card">
        <p className="p-hint mb-4">{user.email}</p>
        <ProfileForm
          firstName={profile?.first_name ?? ""}
          lastName={profile?.last_name ?? ""}
          phone={profile?.phone ?? ""}
          city={profile?.city ?? ""}
          avatarUrl={avatarUrl}
        />
      </section>
    </div>
  );
}

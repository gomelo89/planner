import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "../profile-form";

export default async function ProfileSetupPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("first_name, last_name, phone, city, avatar_path").eq("id", user.id).maybeSingle();
  const avatarUrl = profile?.avatar_path
    ? (await supabase.storage.from("profile-avatars").createSignedUrl(profile.avatar_path, 3600)).data?.signedUrl ?? null
    : null;

  return (
    <div className="max-w-xl">
      <header className="planner-page-header">
        <div>
          <p className="planner-eyebrow">Primer ingreso</p>
          <h1>Cuéntanos un poco de ti</h1>
          <p>Estos datos ayudan a personalizar tu experiencia. Puedes omitirlo y completarlo después.</p>
        </div>
      </header>
      <section className="planner-card">
        <ProfileForm setup firstName={profile?.first_name ?? ""} lastName={profile?.last_name ?? ""} phone={profile?.phone ?? ""} city={profile?.city ?? ""} avatarUrl={avatarUrl} />
      </section>
    </div>
  );
}

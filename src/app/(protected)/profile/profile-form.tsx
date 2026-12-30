"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { saveProfile } from "./actions";

type ProfileFormProps = {
  firstName: string;
  lastName: string;
  phone: string;
  city: string;
  avatarUrl: string | null;
  setup?: boolean;
};

export function ProfileForm(props: ProfileFormProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(props.avatarUrl);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setPending(true);
    const result = await saveProfile(new FormData(event.currentTarget));
    setPending(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    router.push("/");
    router.refresh();
  }

  function handleAvatarChange() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
  }

  return (
    <form className="p-form profile-form" onSubmit={handleSubmit}>
      <div className="profile-form-identity">
        <button
          type="button"
          className="profile-avatar profile-avatar-large"
          onClick={() => fileRef.current?.click()}
          aria-label="Cambiar foto de perfil"
        >
          {preview ? <Image src={preview} alt="Vista previa de la foto de perfil" width={76} height={76} unoptimized /> : "P"}
        </button>
        <div>
          <strong>{props.setup ? "Completa tu perfil" : "Tu información personal"}</strong>
          <p className="p-hint">Puedes agregar una foto ahora o hacerlo más adelante.</p>
          <button type="button" className="basic-button basic-button-ghost basic-button-sm" onClick={() => fileRef.current?.click()}>
            Elegir foto
          </button>
          <input ref={fileRef} name="avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarChange} hidden />
        </div>
      </div>

      <div className="profile-form-grid">
        <label className="p-field"><span>Nombre</span><input name="first_name" defaultValue={props.firstName} required autoComplete="given-name" /></label>
        <label className="p-field"><span>Apellido</span><input name="last_name" defaultValue={props.lastName} required autoComplete="family-name" /></label>
        <label className="p-field"><span>Teléfono <small>(opcional)</small></span><input name="phone" defaultValue={props.phone} autoComplete="tel" inputMode="tel" /></label>
        <label className="p-field"><span>Ciudad <small>(opcional)</small></span><input name="city" defaultValue={props.city} autoComplete="address-level2" /></label>
      </div>

      {message && <p role="alert" className="p-form-error">{message}</p>}
      <div className="p-form-actions">
        {props.setup && <Link className="basic-button basic-button-ghost" href="/">Ahora no</Link>}
        <button className="p-submit" disabled={pending} type="submit">{pending ? "Guardando..." : "Guardar perfil"}</button>
      </div>
    </form>
  );
}

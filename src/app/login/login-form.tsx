"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { IconEye, IconEyeOff } from "@/components/icons";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const configured = isSupabaseConfigured();

  const callbackError = searchParams.get("error");
  const callbackMessage =
    callbackError === "google_oauth"
      ? "No se pudo iniciar sesion con Google. Verifica la configuracion del proveedor en Supabase."
      : callbackError === "auth_callback"
        ? "No se pudo completar la autenticacion. Intentalo de nuevo."
        : callbackError === "invite"
          ? "No se pudo validar la invitacion. Solicita al administrador que envie otra."
          : "";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    const { error } = await createClient().auth.signInWithPassword({
      email,
      password,
    });

    setIsSubmitting(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    router.replace("/");
    router.refresh();
  }

  async function handleGoogleSignIn() {
    setMessage("");
    setIsGoogleSubmitting(true);

    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setIsGoogleSubmitting(false);
      setMessage(error.message);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {!configured && (
        <p role="status" className="p-note warn">
          Configura las variables de Supabase copiando <code>.env.example</code> a{" "}
          <code>.env.local</code> y reinicia la aplicacion.
        </p>
      )}
      {searchParams.get("setup") === "missing" && configured && (
        <p role="status" className="p-note warn">
          La configuracion de Supabase no estaba disponible. Recarga la pagina.
        </p>
      )}
      {callbackMessage && !message && (
        <p role="alert" className="p-form-error">
          {callbackMessage}
        </p>
      )}
      <label>
        <span>Correo electronico</span>
        <input
          autoComplete="email"
          disabled={!configured || isSubmitting || isGoogleSubmitting}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="tu@correo.com"
          required
          type="email"
          value={email}
        />
      </label>
      <label>
        <span>Contrasena</span>
        <div className="password-field-wrap">
          <input
            autoComplete="current-password"
            disabled={!configured || isSubmitting || isGoogleSubmitting}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            required
            type={showPassword ? "text" : "password"}
            value={password}
          />
          <button
            type="button"
            className="password-toggle-btn"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ocultar contrasena" : "Mostrar contrasena"}
          >
            {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </button>
        </div>
      </label>
      {message && (
        <p role="alert" className="p-form-error">
          {message}
        </p>
      )}
      <button disabled={!configured || isSubmitting || isGoogleSubmitting} type="submit">
        {isSubmitting ? "Ingresando..." : "Ingresar"}
      </button>
      <div className="login-divider" aria-hidden="true"><span>o</span></div>
      <button
        className="login-google-button"
        disabled={!configured || isSubmitting || isGoogleSubmitting}
        onClick={handleGoogleSignIn}
        type="button"
      >
        {isGoogleSubmitting ? "Conectando con Google..." : "Continuar con Google"}
      </button>
    </form>
  );
}

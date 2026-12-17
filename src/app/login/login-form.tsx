"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const configured = isSupabaseConfigured();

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

  return (
    <form onSubmit={handleSubmit}>
      {!configured && (
        <p
          role="status"
          className="rounded-xl border border-[#e5dfc9] bg-[#fbf8ed] px-4 py-3 text-sm leading-6 text-[#705c2f]"
        >
          Configura las variables de Supabase copiando <code>.env.example</code> a{" "}
          <code>.env.local</code> y reinicia la aplicación.
        </p>
      )}
      {searchParams.get("setup") === "missing" && configured && (
        <p role="status" className="rounded-xl bg-[#fbf8ed] px-4 py-3 text-sm text-[#705c2f]">
          La configuración de Supabase no estaba disponible. Recarga la página para
          comprobarla.
        </p>
      )}
      {searchParams.get("error") === "invite" && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          No se pudo validar la invitación. Solicita al administrador que envíe otra.
        </p>
      )}
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Correo electrónico</span>
        <input
          autoComplete="email"
          disabled={!configured || isSubmitting}
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-[#405247]">Contraseña</span>
        <input
          autoComplete="current-password"
          className="mt-2 w-full rounded-xl border border-[#dce4da] bg-[#fcfdfb] px-3.5 py-3 text-sm outline-none transition focus:border-[#568463] focus:ring-4 focus:ring-[#eaf1eb]"
          disabled={!configured || isSubmitting}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </label>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
      <button
        className="w-full rounded-xl bg-[#193f30] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#24533d] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={!configured || isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Ingresando..." : "Ingresar"}
      </button>
    </form>
  );
}

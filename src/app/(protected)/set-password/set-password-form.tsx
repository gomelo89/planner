"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/toast-provider";
import { FormError } from "@/components/form-controls";
import { IconEye, IconEyeOff } from "@/components/icons";

export function SetPasswordForm() {
  const router = useRouter();
  const pushToast = useToast();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (password !== confirmation) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }

    setIsSubmitting(true);
    const { error } = await createClient().auth.updateUser({ password });
    setIsSubmitting(false);

    if (error) {
      setMessage(error.message);
      pushToast?.("Error", error.message, "error");
      return;
    }

    pushToast?.("Contraseña guardada", "Ya puedes usar tu cuenta con normalidad.", "success");
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="p-form">
      <label className="p-field">
        <span>Nueva contraseña</span>
        <div className="password-field-wrap">
          <input
            autoComplete="new-password"
            disabled={isSubmitting}
            minLength={8}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Mínimo 8 caracteres"
            required
            type={showPassword ? "text" : "password"}
            value={password}
          />
          <button
            type="button"
            className="password-toggle-btn"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </button>
        </div>
      </label>
      <label className="p-field">
        <span>Confirmar contraseña</span>
        <input
          autoComplete="new-password"
          disabled={isSubmitting}
          onChange={(event) => setConfirmation(event.target.value)}
          placeholder="Repite la contraseña"
          required
          type={showPassword ? "text" : "password"}
          value={confirmation}
        />
      </label>
      <FormError state={{ status: message ? "error" : "idle", message }} />
      <div className="p-form-actions">
        <button className="p-submit w-full" disabled={isSubmitting} type="submit">
          {isSubmitting && <span className="p-spinner" aria-hidden="true" />}
          <span>{isSubmitting ? "Guardando..." : "Guardar contraseña"}</span>
        </button>
      </div>
    </form>
  );
}

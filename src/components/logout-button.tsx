"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { IconLogout } from "@/components/icons";

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setErrorMessage("");
    setPending(true);
    const { error } = await createClient().auth.signOut();

    if (error) {
      setErrorMessage(error.message);
      setPending(false);
      return;
    }

    sessionStorage.removeItem("planner-welcome-shown");
    setPending(false);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleLogout}
        disabled={pending}
        className="logout-btn"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
      >
        <IconLogout size={16} />
        {!compact && <span>{pending ? "Saliendo..." : "Cerrar sesión"}</span>}
      </button>
      {errorMessage && (
        <p role="alert" className="p-hint" style={{ color: "var(--danger)" }}>
          {errorMessage}
        </p>
      )}
    </div>
  );
}

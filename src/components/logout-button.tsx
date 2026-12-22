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
        className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#5b6a60] transition hover:bg-[#eaf2ec] hover:text-[#193f30] disabled:opacity-60 ${
          compact ? "border border-[#dfe6dc] bg-white" : ""
        }`}
      >
        <IconLogout size={17} />
        <span>{pending ? "Saliendo..." : "Cerrar sesión"}</span>
      </button>
      {errorMessage && (
        <p role="alert" className="mt-1 max-w-48 text-xs text-red-700">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

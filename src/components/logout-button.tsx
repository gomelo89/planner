"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function LogoutButton() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogout() {
    setErrorMessage("");
    const { error } = await createClient().auth.signOut();

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleLogout}
        className="rounded-lg px-3 py-2 text-sm font-medium text-[#64736a] hover:bg-[#eaf1eb] hover:text-[#214b37]"
      >
        Cerrar sesión
      </button>
      {errorMessage && (
        <p role="alert" className="mt-1 max-w-48 text-xs text-red-700">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const dismissedKey = "planner_profile_notice_dismissed_at";
const reminderWindow = 7 * 24 * 60 * 60 * 1000;

export function ProfileCompletionNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const dismissedAt = Number(window.localStorage.getItem(dismissedKey) ?? 0);
      setVisible(!dismissedAt || Date.now() - dismissedAt > reminderWindow);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <aside className="profile-completion-notice" role="status">
      <div>
        <strong>Tu perfil está incompleto</strong>
        <span>Agrega tus datos y una foto cuando tengas un momento.</span>
      </div>
      <Link href="/profile">Completar perfil</Link>
      <button type="button" onClick={() => { window.localStorage.setItem(dismissedKey, String(Date.now())); setVisible(false); }} aria-label="Ocultar aviso">
        Ahora no
      </button>
    </aside>
  );
}

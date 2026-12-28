"use client";

import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { IconMoon, IconSun } from "@/components/icons";

const STORAGE_KEY = "planner-appearance";
const COLORS = [
  { name: "Verde", value: "#187252" },
  { name: "Azul", value: "#2563eb" },
  { name: "Violeta", value: "#7c3aed" },
  { name: "Rosa", value: "#db2777" },
  { name: "Ámbar", value: "#d97706" },
  { name: "Grafito", value: "#334155" },
];

type Appearance = { theme: "light" | "dark"; accent: string };
const DEFAULT_APPEARANCE: Appearance = { theme: "light", accent: "#187252" };
const DEFAULT_SNAPSHOT = JSON.stringify(DEFAULT_APPEARANCE);
const CHANGE_EVENT = "planner-appearance-change";
let memorySnapshot = DEFAULT_SNAPSHOT;

function getSnapshot() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memorySnapshot;
  } catch {
    return memorySnapshot;
  }
}

function getServerSnapshot() {
  return DEFAULT_SNAPSHOT;
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function parseAppearance(snapshot: string): Appearance {
  try {
    const parsed = JSON.parse(snapshot) as Partial<Appearance>;
    return {
      theme: parsed.theme === "dark" ? "dark" : "light",
      accent:
        typeof parsed.accent === "string" && /^#[\da-f]{6}$/i.test(parsed.accent)
          ? parsed.accent
          : DEFAULT_APPEARANCE.accent,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function applyAppearance(appearance: Appearance) {
  const root = document.documentElement;
  root.dataset.theme = appearance.theme;
  const isDark = appearance.theme === "dark";
  root.style.setProperty("--primary-accent", appearance.accent);
  root.style.setProperty(
    "--primary",
    isDark
      ? `color-mix(in srgb, ${appearance.accent} 78%, #ffffff)`
      : `color-mix(in srgb, ${appearance.accent} 86%, #0c1712)`,
  );
  root.style.setProperty(
    "--primary-hover",
    isDark
      ? `color-mix(in srgb, ${appearance.accent} 66%, #ffffff)`
      : `color-mix(in srgb, ${appearance.accent} 78%, #000000)`,
  );
  root.style.setProperty(
    "--primary-soft",
    `color-mix(in srgb, ${appearance.accent} ${isDark ? "16%" : "10%"}, var(--surface))`,
  );
  root.style.setProperty("--primary-fg", isDark ? "#08140f" : "#ffffff");
}

export function ThemeSettings() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const appearance = parseAppearance(snapshot);

  useEffect(() => {
    applyAppearance(parseAppearance(snapshot));
  }, [snapshot]);

  function update(next: Appearance) {
    memorySnapshot = JSON.stringify(next);
    try {
      localStorage.setItem(STORAGE_KEY, memorySnapshot);
    } catch {
      // Ignore storage restrictions.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  return (
    <details className="theme-settings">
      <summary
        className="app-icon-btn theme-settings-trigger"
        aria-label="Apariencia"
        title="Apariencia"
      >
        {appearance.theme === "dark" ? <IconMoon size={17} /> : <IconSun size={17} />}
      </summary>
      <div className="theme-settings-panel">
        <strong>Apariencia</strong>
        <span className="theme-settings-label">Modo</span>
        <div className="theme-settings-toggle" role="group" aria-label="Modo de tema">
          <button
            type="button"
            aria-pressed={appearance.theme === "light"}
            onClick={() => update({ ...appearance, theme: "light" })}
          >
            <IconSun size={13} />
            Claro
          </button>
          <button
            type="button"
            aria-pressed={appearance.theme === "dark"}
            onClick={() => update({ ...appearance, theme: "dark" })}
          >
            <IconMoon size={13} />
            Oscuro
          </button>
        </div>
        <span className="theme-settings-label">Acento</span>
        <div className="theme-settings-colors" role="group" aria-label="Colores de acento">
          {COLORS.map((color) => (
            <button
              key={color.value}
              type="button"
              className="theme-color-swatch"
              style={{ "--swatch": color.value } as CSSProperties}
              aria-label={color.name}
              aria-pressed={appearance.accent.toLowerCase() === color.value}
              onClick={() => update({ ...appearance, accent: color.value })}
            />
          ))}
          <label className="theme-color-custom" title="Color personalizado">
            <input
              type="color"
              value={appearance.accent}
              aria-label="Elegir color personalizado"
              onChange={(event) => update({ ...appearance, accent: event.target.value })}
            />
            <span aria-hidden="true">+</span>
          </label>
        </div>
      </div>
    </details>
  );
}

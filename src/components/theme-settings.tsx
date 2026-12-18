"use client";

import { useEffect, useState, type CSSProperties } from "react";

const STORAGE_KEY = "planner-appearance";
const COLORS = [
  { name: "Verde", value: "#1f6f54" },
  { name: "Azul", value: "#2563eb" },
  { name: "Violeta", value: "#7c3aed" },
  { name: "Rosa", value: "#db2777" },
  { name: "Naranja", value: "#d97706" },
  { name: "Rojo", value: "#dc2626" },
];

type Appearance = { theme: "light" | "dark"; accent: string };
const DEFAULT_APPEARANCE: Appearance = { theme: "light", accent: "#1f6f54" };

function applyAppearance(appearance: Appearance) {
  const root = document.documentElement;
  root.dataset.theme = appearance.theme;
  const primaryText = appearance.theme === "dark" ? "#edf3ee" : "#10251b";
  const primaryHoverText = appearance.theme === "dark" ? "#ffffff" : "#10251b";
  root.style.setProperty("--primary-accent", appearance.accent);
  root.style.setProperty("--primary", `color-mix(in srgb, ${appearance.accent} 72%, ${primaryText})`);
  root.style.setProperty("--primary-hover", `color-mix(in srgb, ${appearance.accent} 82%, ${primaryHoverText})`);
  root.style.setProperty("--primary-soft", `color-mix(in srgb, ${appearance.accent} 11%, var(--surface))`);
}

export function ThemeSettings() {
  const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<Appearance>;
        const next = {
          theme: parsed.theme === "dark" ? "dark" : "light",
          accent: typeof parsed.accent === "string" && /^#[\da-f]{6}$/i.test(parsed.accent)
            ? parsed.accent
            : DEFAULT_APPEARANCE.accent,
        } as Appearance;
        setAppearance(next);
        applyAppearance(next);
      }
    } catch {
      // Keep the default appearance if saved preferences cannot be read.
    }
    setReady(true);
  }, []);

  function update(next: Appearance) {
    setAppearance(next);
    applyAppearance(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The current selection still applies if browser storage is unavailable.
    }
  }

  return (
    <details className="theme-settings">
      <summary className="app-icon-link theme-settings-trigger" aria-label="Apariencia" title="Apariencia">
        <span aria-hidden="true">◐</span>
      </summary>
      <div className="theme-settings-panel">
        <strong>Apariencia</strong>
        <label className="theme-settings-label" htmlFor="planner-theme">Tema</label>
        <select
          id="planner-theme"
          value={appearance.theme}
          disabled={!ready}
          onChange={(event) => update({ ...appearance, theme: event.target.value as Appearance["theme"] })}
        >
          <option value="light">Claro</option>
          <option value="dark">Oscuro</option>
        </select>
        <span className="theme-settings-label">Color secundario</span>
        <div className="theme-settings-colors" role="group" aria-label="Colores secundarios">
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
          <label className="theme-color-custom" title="Elegir otro color">
            <input
              type="color"
              value={appearance.accent}
              aria-label="Elegir color secundario personalizado"
              onChange={(event) => update({ ...appearance, accent: event.target.value })}
            />
            <span aria-hidden="true">＋</span>
          </label>
        </div>
      </div>
    </details>
  );
}

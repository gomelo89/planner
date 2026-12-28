"use client";

import type { ReactNode } from "react";
import { useModalClose } from "@/components/modal";

export function FormError({ state }: { state: { status: string; message: string } }) {
  if (!state.message || state.status !== "error") return null;
  return (
    <p role="alert" className="p-form-error">
      {state.message}
    </p>
  );
}

export function FormActions({
  isPending,
  submitLabel,
  pendingLabel = "Guardando...",
  disabled = false,
  showCancel = true,
}: {
  isPending: boolean;
  submitLabel: string;
  pendingLabel?: string;
  disabled?: boolean;
  showCancel?: boolean;
}) {
  const closeModal = useModalClose();

  return (
    <div className="p-form-actions">
      {showCancel && closeModal && (
        <button
          type="button"
          className="basic-button basic-button-ghost"
          onClick={closeModal}
          disabled={isPending}
        >
          Cancelar
        </button>
      )}
      <button type="submit" className="p-submit" disabled={isPending || disabled}>
        {isPending && <span className="p-spinner" aria-hidden="true" />}
        <span>{isPending ? pendingLabel : submitLabel}</span>
      </button>
    </div>
  );
}

export function SegmentedChoice<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string; toneClass?: string }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="p-segmented" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={option.toneClass}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="p-empty-state">
      {icon && <div className="p-empty-icon">{icon}</div>}
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action && <div style={{ marginTop: 4 }}>{action}</div>}
    </div>
  );
}

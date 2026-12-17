"use client";

import { useRef, type ReactNode } from "react";

type ModalProps = {
  buttonLabel: string;
  title: string;
  children: ReactNode;
  buttonClassName?: string;
};

export function Modal({
  buttonLabel,
  title,
  children,
  buttonClassName = "basic-button",
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  function openModal() {
    dialogRef.current?.showModal();
  }

  function closeModal() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button type="button" className={buttonClassName} onClick={openModal}>
        {buttonLabel}
      </button>
      <dialog
        ref={dialogRef}
        className="basic-modal"
        onClose={() => undefined}
      >
        <div className="basic-modal-header">
          <h2>{title}</h2>
          <button
            type="button"
            className="basic-modal-close"
            onClick={closeModal}
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>
        <div className="basic-modal-body">{children}</div>
      </dialog>
    </>
  );
}

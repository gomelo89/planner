"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { IconClose } from "@/components/icons";

const ModalCloseContext = createContext<(() => void) | null>(null);

export function useModalClose() {
  return useContext(ModalCloseContext);
}

type ModalProps = {
  buttonLabel: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  buttonClassName?: string;
  buttonAriaLabel?: string;
  icon?: ReactNode;
  size?: "sm" | "md" | "lg";
  hideButtonLabel?: boolean;
};

let supportsDisplayTransition: boolean | undefined;

function canTransitionDisplay() {
  if (typeof window === "undefined") return false;
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return (
    typeof window !== "undefined" &&
    Boolean(window.CSS?.supports?.("overlay", "auto")) &&
    canTransitionDisplay()
  );
}

async function closeTopLayer(dialog: HTMLDialogElement) {
  if (!dialog.open) return;

  if (!supportsTopLayerExit()) {
    dialog.setAttribute("data-closing", "");
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise((resolve) => setTimeout(resolve, 300)),
      ]);
    }
    if (!dialog.hasAttribute("data-closing")) return;
    dialog.removeAttribute("data-closing");
  }

  dialog.close();
}

export function Modal({
  buttonLabel,
  title,
  subtitle,
  children,
  buttonClassName = "basic-button",
  buttonAriaLabel,
  icon,
  size = "md",
  hideButtonLabel = false,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const closeModal = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    void closeTopLayer(dialog);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    function handleCancel(event: Event) {
      if (!dialog) return;
      if (event.cancelable) {
        event.preventDefault();
        void closeTopLayer(dialog);
      }
    }

    function handleBackdropClick(event: MouseEvent) {
      if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        void closeTopLayer(dialog);
      }
    }

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("click", handleBackdropClick);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("click", handleBackdropClick);
    };
  }, []);

  function openModal() {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.removeAttribute("data-closing");
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  const sizeClass = size === "sm" ? "modal-sm" : size === "lg" ? "modal-lg" : "";

  return (
    <>
      <button
        type="button"
        className={buttonClassName}
        onClick={openModal}
        aria-label={buttonAriaLabel}
        title={hideButtonLabel ? buttonLabel : undefined}
      >
        {icon}
        {!hideButtonLabel && <span>{buttonLabel}</span>}
      </button>
      <dialog
        ref={dialogRef}
        className={`basic-modal ${sizeClass}`.trim()}
        aria-labelledby={titleId}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="basic-modal-grabber" aria-hidden="true" />
        <div className="basic-modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p className="basic-modal-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="basic-modal-close"
            onClick={closeModal}
            aria-label="Cerrar ventana"
          >
            <IconClose size={16} />
          </button>
        </div>
        <div className="basic-modal-body">
          <ModalCloseContext.Provider value={closeModal}>
            {children}
          </ModalCloseContext.Provider>
        </div>
      </dialog>
    </>
  );
}

"use client";

import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { IconAlert, IconCheck, IconClose, IconInfo, IconSparkles } from "@/components/icons";
import { useModalClose } from "@/components/modal";

export type ToastKind = "success" | "error" | "warning" | "info" | "welcome";

type ToastItem = {
  id: number;
  title: string;
  message: string;
  kind: ToastKind;
  duration: number;
};

type ToastContextValue = (
  title: string,
  message: string,
  kind?: ToastKind,
  duration?: number,
) => void;

type ActionState = { status: string; message: string };

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  return useContext(ToastContext);
}

function ToastIcon({ kind }: { kind: ToastKind }) {
  switch (kind) {
    case "error":
    case "warning":
      return <IconAlert size={15} />;
    case "info":
      return <IconInfo size={15} />;
    case "welcome":
      return <IconSparkles size={15} />;
    default:
      return <IconCheck size={15} />;
  }
}

export function ToastProvider({
  children,
  userId,
  userName,
}: {
  children: ReactNode;
  userId: string;
  userName: string;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const regionRef = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback<ToastContextValue>(
    (title, message, kind = "success", duration = kind === "error" ? 5500 : 3800) => {
      const id = ++nextId.current;
      setToasts((current) => [...current.slice(-3), { id, title, message, kind, duration }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
    },
    [dismiss],
  );

  // Keep toast region promoted in the top layer via Popover API so toasts stay visible above open <dialog> modals
  useEffect(() => {
    const region = regionRef.current;
    if (!region || typeof region.showPopover !== "function") return;
    try {
      if (toasts.length > 0 && !region.matches(":popover-open")) {
        region.showPopover();
      } else if (toasts.length === 0 && region.matches(":popover-open")) {
        region.hidePopover();
      }
    } catch {
      // Fallback safely if browser blocks popover toggle during unmount
    }
  }, [toasts.length]);

  useEffect(() => {
    const key = "planner-welcome-shown";
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, userId);
    const timer = setTimeout(() => {
      pushToast(
        `¡Hola, ${userName}!`,
        "Qué bueno tenerte de vuelta. ¿Qué organizamos hoy?",
        "welcome",
        4200,
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [pushToast, userId, userName]);

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );

  return (
    <ToastContext.Provider value={pushToast}>
      {children}
      <div
        ref={regionRef}
        className="planner-toast-region"
        aria-live="polite"
        aria-relevant="additions text"
        {...({ popover: "manual" } as Record<string, string>)}
      >
        {toasts.map((toast) => (
          <section
            className={`planner-toast ${toast.kind}`}
            key={toast.id}
            role={toast.kind === "error" ? "alert" : "status"}
          >
            <span className="planner-toast-icon" aria-hidden="true">
              <ToastIcon kind={toast.kind} />
            </span>
            <div className="planner-toast-copy">
              <strong>{toast.title}</strong>
              <p>{toast.message}</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar notificación"
              onClick={() => dismiss(toast.id)}
            >
              <IconClose size={14} />
            </button>
            <span
              className="planner-toast-progress"
              style={{ animationDuration: `${toast.duration}ms` }}
              aria-hidden="true"
            />
          </section>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

type ToastActionOptions = {
  closeOnSuccess?: boolean;
  successTitle?: string;
  errorTitle?: string;
  showErrorToast?: boolean;
};

export function useToastActionState<State extends ActionState, Payload>(
  action: (previousState: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  permalinkOrOptions?: string | ToastActionOptions,
  maybeOptions?: ToastActionOptions,
) {
  const permalink =
    typeof permalinkOrOptions === "string" ? permalinkOrOptions : undefined;
  const options =
    typeof permalinkOrOptions === "object" ? permalinkOrOptions : maybeOptions;

  const pushToast = useContext(ToastContext);
  const closeModal = useModalClose();

  const closeOnSuccess = options?.closeOnSuccess ?? true;
  const successTitle = options?.successTitle ?? "Guardado";
  const errorTitle = options?.errorTitle ?? "Revisa el formulario";
  const showErrorToast = options?.showErrorToast ?? true;

  const toastAction = useCallback(
    async (previousState: Awaited<State>, payload: Payload) => {
      const nextState = await action(previousState, payload);
      if (nextState.status === "success") {
        if (closeOnSuccess && closeModal) {
          closeModal();
        }
        pushToast?.(
          successTitle,
          nextState.message || "Cambios guardados correctamente.",
          "success",
        );
      } else if (nextState.status === "error" && showErrorToast && nextState.message) {
        pushToast?.(errorTitle, nextState.message, "error", 5200);
      }
      return nextState;
    },
    [action, closeModal, closeOnSuccess, errorTitle, pushToast, showErrorToast, successTitle],
  );

  return useActionState(toastAction, initialState, permalink);
}

"use client";

import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";

type ToastKind = "success" | "welcome";
type ToastItem = { id: number; title: string; message: string; kind: ToastKind };
type ToastContextValue = (title: string, message: string, kind?: ToastKind, duration?: number) => void;
type ActionState = { status: string; message: string };

const ToastContext = createContext<ToastContextValue | null>(null);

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

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback<ToastContextValue>(
    (title, message, kind = "success", duration = 4000) => {
      const id = ++nextId.current;
      setToasts((current) => [...current.slice(-2), { id, title, message, kind }]);
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
    },
    [dismiss],
  );

  useEffect(() => {
    const key = "planner-welcome-shown";
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, userId);
    pushToast(`¡Hola, ${userName}!`, "Qué bueno tenerte de vuelta. ¿Qué vamos a organizar hoy?", "welcome", 5000);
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
      <div className="planner-toast-region" aria-live="polite" aria-relevant="additions text">
        {toasts.map((toast) => (
          <section
            className={`planner-toast ${toast.kind === "welcome" ? "welcome" : "success"}`}
            key={toast.id}
            role="status"
          >
            <span className="planner-toast-icon" aria-hidden="true">{toast.kind === "welcome" ? "✦" : "✓"}</span>
            <div className="planner-toast-copy">
              <strong>{toast.title}</strong>
              <p>{toast.message}</p>
            </div>
            <button type="button" aria-label="Cerrar notificación" onClick={() => dismiss(toast.id)}>×</button>
          </section>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToastActionState<State extends ActionState, Payload>(
  action: (previousState: Awaited<State>, payload: Payload) => State | Promise<State>,
  initialState: Awaited<State>,
  permalink?: string,
) {
  const pushToast = useContext(ToastContext);
  const toastAction = useCallback(
    async (previousState: Awaited<State>, payload: Payload) => {
      const nextState = await action(previousState, payload);
      if (nextState.status === "success" && nextState.message) {
        pushToast?.("Listo", nextState.message, "success");
      }
      return nextState;
    },
    [action, pushToast],
  );

  return useActionState(toastAction, initialState, permalink);
}

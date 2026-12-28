import { SetPasswordForm } from "./set-password-form";

export default function SetPasswordPage() {
  return (
    <main
      className="grid min-h-screen place-items-center px-5 py-10"
      style={{ background: "var(--background)", color: "var(--text)" }}
    >
      <section
        className="w-full max-w-md rounded-2xl border p-7 sm:p-8"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <p className="planner-eyebrow">Invitación aceptada</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Crea tu contraseña</h1>
        <p className="p-hint mt-1">Elige una contraseña segura para ingresar a Planner.</p>
        <div className="mt-6">
          <SetPasswordForm />
        </div>
      </section>
    </main>
  );
}

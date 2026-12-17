import { SetPasswordForm } from "./set-password-form";

export default function SetPasswordPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f6f2] px-5 py-10 text-[#1b2b21]">
      <section className="w-full max-w-md rounded-[28px] border border-[#e3e9e1] bg-white p-7 shadow-[0_16px_48px_rgba(27,43,33,0.07)] sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#758279]">
          Invitación aceptada
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Crea tu contraseña</h1>
        <p className="mt-2 text-sm leading-6 text-[#68776d]">
          Elige una contraseña para ingresar a Planner.
        </p>
        <div className="mt-7">
          <SetPasswordForm />
        </div>
      </section>
    </main>
  );
}

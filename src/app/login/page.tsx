import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="login-page">
      <section className="login-visual" aria-label="Planner, organiza tu día">
        <div className="login-brand">
          <span className="login-brand-mark" aria-hidden="true">P</span>
          <span>Planner</span>
        </div>
        <div className="login-visual-copy">
          <span>Un paso a la vez</span>
          <h2>Haz espacio para lo importante.</h2>
          <p>Tus tareas, tus planes y tus finanzas, en un solo lugar.</p>
        </div>
        <a
          className="login-photo-credit"
          href="https://unsplash.com/photos/a-large-body-of-water-surrounded-by-a-forest-RtuajeurbYY"
          target="_blank"
          rel="noreferrer"
        >
          Foto de Mehdi Ben en Unsplash
        </a>
      </section>

      <section className="login-content" aria-labelledby="login-title">
        <div className="login-card">
          <span className="login-eyebrow">Bienvenido de nuevo</span>
          <h1 id="login-title">Inicia sesión</h1>
          <p className="login-intro">Continúa organizando lo que más importa.</p>
          <Suspense fallback={<p className="login-loading">Cargando acceso...</p>}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="login-note">Tu espacio personal para planear con claridad.</p>
      </section>
    </main>
  );
}

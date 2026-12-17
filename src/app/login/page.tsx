import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="login-page">
      <section className="login-card">
        <h1>Planner</h1>
        <p>Inicia sesión en tu cuenta.</p>
        <Suspense fallback={<p>Cargando...</p>}>
          <LoginForm />
        </Suspense>
      </section>
      <style>{`
        .login-page {
          min-height: 100vh;
          display: grid;
          place-items: center;
          padding: 24px;
          background: #f6f7f8;
        }

        .login-card {
          width: 100%;
          max-width: 390px;
          border: 1px solid #e5e7eb;
          border-radius: 12px;
          background: #ffffff;
          padding: 28px;
        }

        .login-card h1 {
          margin: 0;
          font-size: 24px;
        }

        .login-card > p {
          margin: 8px 0 20px;
          color: #68707d;
          font-size: 14px;
        }

        .login-card form {
          display: grid;
          gap: 14px;
        }

        .login-card label {
          display: grid;
          gap: 6px;
          font-size: 14px;
          font-weight: 600;
        }

        .login-card input {
          width: 100%;
          height: 42px;
          border: 1px solid #dfe3e8;
          border-radius: 8px;
          background: #ffffff;
          padding: 0 10px;
        }

        .login-card button {
          height: 42px;
          border: 0;
          border-radius: 8px;
          background: #1f6f54;
          color: #ffffff;
          cursor: pointer;
          font-weight: 700;
        }

        .login-card button:disabled {
          cursor: not-allowed;
          opacity: 0.6;
        }
      `}</style>
    </main>
  );
}

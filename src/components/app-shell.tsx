"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";

type WorkspaceOption = {
  id: string;
  name: string;
  kind: "household" | "business";
};

export function AppShell({
  children,
  workspaces,
  isSuperadmin,
}: {
  children: ReactNode;
  workspaces: WorkspaceOption[];
  isSuperadmin: boolean;
}) {
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Resumen" },
    { href: "/workspaces", label: "Hogares" },
    { href: "/businesses", label: "Emprendimientos" },
    { href: "/personal/tasks", label: "Mis tareas" },
    { href: "/personal/finance", label: "Mis finanzas" },
    { href: "/notifications", label: "Notificaciones" },
  ];

  return (
    <div className="basic-app">
      <header className="basic-header">
        <Link href="/" className="basic-brand">
          Planner
        </Link>
        <nav className="basic-nav" aria-label="Navegación principal">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={pathname === link.href || pathname.startsWith(`${link.href}/`) ? "active" : ""}
            >
              {link.label}
            </Link>
          ))}
          {isSuperadmin && (
            <Link
              href="/admin/users"
              className={pathname.startsWith("/admin") ? "active" : ""}
            >
              Administración
            </Link>
          )}
        </nav>
        <LogoutButton />
      </header>

      {workspaces.length > 0 && (
        <nav className="basic-workspaces" aria-label="Espacios">
          <Link href="/" className={pathname === "/" ? "active" : ""}>
            Todos
          </Link>
          {workspaces.map((workspace) => {
            const href =
              workspace.kind === "household"
                ? `/workspaces/${workspace.id}`
                : `/businesses/${workspace.id}`;
            return (
              <Link
                key={workspace.id}
                href={href}
                className={pathname.startsWith(href) ? "active" : ""}
              >
                {workspace.name}
              </Link>
            );
          })}
        </nav>
      )}

      <main className="basic-content">{children}</main>

      <style jsx global>{`
        .basic-app {
          min-height: 100vh;
        }

        .basic-header {
          min-height: 64px;
          display: flex;
          align-items: center;
          gap: 24px;
          padding: 10px 24px;
          border-bottom: 1px solid var(--border);
          background: var(--surface);
        }

        .basic-brand {
          flex: none;
          color: var(--text);
          font-size: 18px;
          font-weight: 700;
          text-decoration: none;
        }

        .basic-nav {
          display: flex;
          align-items: center;
          gap: 4px;
          flex: 1;
          overflow-x: auto;
        }

        .basic-nav a,
        .basic-workspaces a {
          white-space: nowrap;
          border-radius: 8px;
          color: var(--muted);
          padding: 8px 10px;
          text-decoration: none;
          font-size: 14px;
        }

        .basic-nav a:hover,
        .basic-nav a.active,
        .basic-workspaces a:hover,
        .basic-workspaces a.active {
          background: #edf4f1;
          color: var(--primary);
        }

        .basic-workspaces {
          display: flex;
          gap: 4px;
          overflow-x: auto;
          border-bottom: 1px solid var(--border);
          background: #fbfbfc;
          padding: 8px 24px;
        }

        .basic-content {
          max-width: 1120px;
          margin: 0 auto;
          padding: 32px 24px 48px;
        }

        .basic-content > main {
          min-height: auto !important;
          background: transparent !important;
          padding: 0 !important;
        }

        @media (max-width: 760px) {
          .basic-header {
            align-items: flex-start;
            flex-wrap: wrap;
            gap: 8px;
            padding: 10px 12px;
          }

          .basic-nav {
            order: 3;
            width: 100%;
            flex-basis: 100%;
          }

          .basic-header > :last-child {
            margin-left: auto;
          }

          .basic-workspaces {
            padding: 8px 12px;
          }

          .basic-content {
            padding: 20px 12px 40px;
          }
        }
      `}</style>
    </div>
  );
}

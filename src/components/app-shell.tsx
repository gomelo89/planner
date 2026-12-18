"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { ThemeSettings } from "@/components/theme-settings";
import {
  IconBell,
  IconBriefcase,
  IconClose,
  IconHome,
  IconHouseholds,
  IconMenu,
  IconShield,
  IconSwap,
  IconTasks,
  IconWallet,
} from "@/components/icons";

type WorkspaceOption = {
  id: string;
  name: string;
  kind: "household" | "business";
};

function isActiveRoute(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  children,
  workspaces,
  isSuperadmin,
  unreadNotifications = 0,
}: {
  children: ReactNode;
  workspaces: WorkspaceOption[];
  isSuperadmin: boolean;
  unreadNotifications?: number;
}) {
  const pathname = usePathname();
  const drawerId = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const households = workspaces.filter((workspace) => workspace.kind === "household");
  const businesses = workspaces.filter((workspace) => workspace.kind === "business");

  const primaryLinks = [
    { href: "/", label: "Resumen", icon: IconHome },
    { href: "/workspaces", label: "Hogares", icon: IconHouseholds },
    { href: "/businesses", label: "Negocios", icon: IconBriefcase },
    { href: "/personal/tasks", label: "Mis tareas", icon: IconTasks },
    { href: "/personal/finance", label: "Mis finanzas", icon: IconWallet },
  ];

  const closeDrawer = useCallback(() => {
    const scroller = scrollerRef.current;
    const drawer = drawerRef.current;
    if (!drawer?.open || !scroller) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
  }, []);

  const openDrawer = useCallback(async () => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !scroller || drawer.open) return;

    drawer.showModal();

    if (
      typeof window !== "undefined" &&
      !window.CSS?.supports?.("scroll-initial-target", "nearest")
    ) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    }

    scroller.scrollTo({ left: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 1);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio < visibleThreshold && drawer.open) {
          drawer.close();
          setDrawerOpen(false);
        }
        if (entry.intersectionRatio >= 0.99) {
          setDrawerOpen(true);
        }
      },
      { root: drawer, threshold: [visibleThreshold, 1] },
    );
    observer.observe(sheet);

    // Fallback backdrop fade when scroll-driven animations aren't supported
    const needsScrollFallback = !window.CSS?.supports?.("animation-timeline: scroll()");
    function handleScroll() {
      if (!drawer || !scroller || !sheet) return;
      const ratio = Math.min(1, Math.max(0, 1 - scroller.scrollLeft / Math.max(sheet.offsetWidth, 1)));
      drawer.style.setProperty("--drawer-backdrop", String(ratio));
    }
    if (needsScrollFallback) {
      scroller.addEventListener("scroll", handleScroll, { passive: true });
    }

    function handleBackdropClick(event: MouseEvent) {
      if (!sheet) return;
      if (!sheet.contains(event.target as Node)) {
        closeDrawer();
      }
    }

    function handleCancel(event: Event) {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    }

    drawer.addEventListener("click", handleBackdropClick);
    drawer.addEventListener("cancel", handleCancel);

    return () => {
      observer.disconnect();
      if (needsScrollFallback) {
        scroller.removeEventListener("scroll", handleScroll);
      }
      drawer.removeEventListener("click", handleBackdropClick);
      drawer.removeEventListener("cancel", handleCancel);
    };
  }, [closeDrawer]);

  // Close drawer after route navigation
  useEffect(() => {
    if (drawerRef.current?.open) {
      closeDrawer();
    }
  }, [pathname, closeDrawer]);

  const badgeLabel = unreadNotifications > 99 ? "99+" : String(unreadNotifications);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <button
            type="button"
            className="app-menu-button"
            onClick={() => void openDrawer()}
            aria-label="Abrir menú de navegación"
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
          >
            <IconMenu size={22} />
          </button>

          <Link href="/" className="app-brand">
            <span className="app-brand-mark" aria-hidden="true">
              P
            </span>
            <span>Planner</span>
          </Link>

          <nav className="app-desktop-nav" aria-label="Navegación principal">
            {primaryLinks.map((link) => {
              const Icon = link.icon;
              const active = isActiveRoute(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={17} />
                  <span>{link.label}</span>
                </Link>
              );
            })}
            {isSuperadmin && (
              <Link
                href="/admin/users"
                aria-current={isActiveRoute(pathname, "/admin") ? "page" : undefined}
              >
                <IconShield size={17} />
                <span>Admin</span>
              </Link>
            )}
          </nav>

          <div className="app-header-actions">
            <ThemeSettings />
            <Link
              href="/notifications"
              className="app-icon-link"
              aria-label={
                unreadNotifications > 0
                  ? `Notificaciones, ${unreadNotifications} sin leer`
                  : "Notificaciones"
              }
            >
              <IconBell size={20} />
              {unreadNotifications > 0 && (
                <span className="app-notif-badge" aria-hidden="true">
                  {badgeLabel}
                </span>
              )}
            </Link>
            <div className="app-logout-desktop">
              <LogoutButton compact />
            </div>
          </div>
        </div>

        {workspaces.length > 0 && (
          <div className="app-workspaces-strip">
            <nav className="app-workspaces-strip-inner" aria-label="Tus espacios">
              <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>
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
                    aria-current={isActiveRoute(pathname, href) ? "page" : undefined}
                  >
                    <span
                      className={`app-workspace-dot ${workspace.kind}`}
                      aria-hidden="true"
                    />
                    <span>{workspace.name}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </header>

      {/* Mobile Swipeable Navigation Drawer */}
      <dialog
        ref={drawerRef}
        id={drawerId}
        className="Drawer"
        aria-label="Menú de navegación"
      >
        <div ref={scrollerRef} className="Drawer-scroller">
          <nav ref={sheetRef} className="Drawer-sheet">
            <div className="drawer-header">
              <Link href="/" className="app-brand" onClick={closeDrawer}>
                <span className="app-brand-mark" aria-hidden="true">
                  P
                </span>
                <span>Planner</span>
              </Link>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={closeDrawer}
                aria-label="Cerrar menú"
                autoFocus
              >
                <IconClose size={19} />
              </button>
            </div>

            <div className="drawer-section">
              <p className="drawer-section-label">Principal</p>
              <ul className="drawer-nav-list">
                {primaryLinks.map((link) => {
                  const Icon = link.icon;
                  const active = isActiveRoute(pathname, link.href);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="drawer-nav-link"
                        aria-current={active ? "page" : undefined}
                        onClick={closeDrawer}
                      >
                        <Icon size={19} />
                        <span>{link.label}</span>
                      </Link>
                    </li>
                  );
                })}
                <li>
                  <Link
                    href="/personal/investments"
                    className="drawer-nav-link"
                    aria-current={
                      isActiveRoute(pathname, "/personal/investments") ? "page" : undefined
                    }
                    onClick={closeDrawer}
                  >
                    <IconSwap size={19} />
                    <span>Aportes y retiros</span>
                  </Link>
                </li>
                <li>
                  <Link
                    href="/notifications"
                    className="drawer-nav-link"
                    aria-current={isActiveRoute(pathname, "/notifications") ? "page" : undefined}
                    onClick={closeDrawer}
                  >
                    <IconBell size={19} />
                    <span>Notificaciones</span>
                    {unreadNotifications > 0 && (
                      <span className="drawer-badge">{badgeLabel}</span>
                    )}
                  </Link>
                </li>
              </ul>
            </div>

            {households.length > 0 && (
              <div className="drawer-section">
                <p className="drawer-section-label">Hogares</p>
                <ul className="drawer-nav-list">
                  {households.map((workspace) => {
                    const href = `/workspaces/${workspace.id}`;
                    return (
                      <li key={workspace.id}>
                        <Link
                          href={href}
                          className="drawer-nav-link"
                          aria-current={isActiveRoute(pathname, href) ? "page" : undefined}
                          onClick={closeDrawer}
                        >
                          <span
                            className="app-workspace-dot household"
                            aria-hidden="true"
                          />
                          <span>{workspace.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {businesses.length > 0 && (
              <div className="drawer-section">
                <p className="drawer-section-label">Emprendimientos</p>
                <ul className="drawer-nav-list">
                  {businesses.map((workspace) => {
                    const href = `/businesses/${workspace.id}`;
                    return (
                      <li key={workspace.id}>
                        <Link
                          href={href}
                          className="drawer-nav-link"
                          aria-current={isActiveRoute(pathname, href) ? "page" : undefined}
                          onClick={closeDrawer}
                        >
                          <span
                            className="app-workspace-dot business"
                            aria-hidden="true"
                          />
                          <span>{workspace.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {isSuperadmin && (
              <div className="drawer-section">
                <p className="drawer-section-label">Administración</p>
                <ul className="drawer-nav-list">
                  <li>
                    <Link
                      href="/admin/users"
                      className="drawer-nav-link"
                      aria-current={isActiveRoute(pathname, "/admin/users") ? "page" : undefined}
                      onClick={closeDrawer}
                    >
                      <IconShield size={19} />
                      <span>Usuarios</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/households"
                      className="drawer-nav-link"
                      aria-current={
                        isActiveRoute(pathname, "/admin/households") ? "page" : undefined
                      }
                      onClick={closeDrawer}
                    >
                      <IconHouseholds size={19} />
                      <span>Crear hogar</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/admin/businesses"
                      className="drawer-nav-link"
                      aria-current={
                        isActiveRoute(pathname, "/admin/businesses") ? "page" : undefined
                      }
                      onClick={closeDrawer}
                    >
                      <IconBriefcase size={19} />
                      <span>Crear negocio</span>
                    </Link>
                  </li>
                </ul>
              </div>
            )}

            <div className="drawer-footer">
              <LogoutButton />
            </div>
          </nav>
        </div>
      </dialog>

      <main className="app-main">{children}</main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="app-bottom-nav" aria-label="Accesos rápidos">
        <Link
          href="/"
          className="app-bottom-item"
          aria-current={pathname === "/" ? "page" : undefined}
        >
          <IconHome size={20} />
          <span>Inicio</span>
        </Link>
        <Link
          href="/personal/tasks"
          className="app-bottom-item"
          aria-current={isActiveRoute(pathname, "/personal/tasks") ? "page" : undefined}
        >
          <IconTasks size={20} />
          <span>Tareas</span>
        </Link>
        <Link
          href="/personal/finance"
          className="app-bottom-item"
          aria-current={isActiveRoute(pathname, "/personal/finance") ? "page" : undefined}
        >
          <IconWallet size={20} />
          <span>Finanzas</span>
        </Link>
        <Link
          href="/workspaces"
          className="app-bottom-item"
          aria-current={isActiveRoute(pathname, "/workspaces") ? "page" : undefined}
        >
          <IconHouseholds size={20} />
          <span>Hogares</span>
        </Link>
        <button
          type="button"
          className={`app-bottom-item ${drawerOpen ? "active" : ""}`}
          onClick={() => void openDrawer()}
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
        >
          <IconMenu size={20} />
          <span>Menú</span>
        </button>
      </nav>
    </div>
  );
}

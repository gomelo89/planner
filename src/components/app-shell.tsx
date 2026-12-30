"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { LogoutButton } from "@/components/logout-button";
import { ThemeSettings } from "@/components/theme-settings";
import {
  IconBell,
  IconBriefcase,
  IconCalendar,
  IconClose,
  IconHome,
  IconHouseholds,
  IconMenu,
  IconShield,
  IconSwap,
  IconTasks,
  IconTarget,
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
  profile,
}: {
  children: ReactNode;
  workspaces: WorkspaceOption[];
  isSuperadmin: boolean;
  unreadNotifications?: number;
  profile: { name: string; avatarUrl: string | null; complete: boolean };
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
    { href: "/personal/tasks", label: "Mis tareas", icon: IconTasks },
    { href: "/personal/goals", label: "Mis metas", icon: IconTarget },
    { href: "/personal/finance", label: "Mis finanzas", icon: IconWallet },
    { href: "/personal/investments", label: "Capital", icon: IconSwap },
    { href: "/workspaces", label: "Hogares", icon: IconHouseholds },
    { href: "/businesses", label: "Negocios", icon: IconBriefcase },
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

    const needsScrollFallback = !window.CSS?.supports?.("animation-timeline: scroll()");
    function handleScroll() {
      if (!drawer || !scroller || !sheet) return;
      const ratio = Math.min(
        1,
        Math.max(0, 1 - scroller.scrollLeft / Math.max(sheet.offsetWidth, 1)),
      );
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

  useEffect(() => {
    if (drawerRef.current?.open) {
      closeDrawer();
    }
  }, [pathname, closeDrawer]);

  const badgeLabel = unreadNotifications > 99 ? "99+" : String(unreadNotifications);

  return (
    <div className="app-shell">
      {/* Desktop Minimalist Sidebar */}
      <aside className="app-sidebar" aria-label="Menú lateral">
        <div className="sidebar-header">
          <Link href="/" className="app-brand">
            <span className="app-brand-mark" aria-hidden="true">
              P
            </span>
            <span>Planner</span>
          </Link>
          <Link
            href="/notifications"
            className="app-icon-btn"
            aria-label={
              unreadNotifications > 0
                ? `Notificaciones, ${unreadNotifications} sin leer`
                : "Notificaciones"
            }
          >
            <IconBell size={17} />
            {unreadNotifications > 0 && (
              <span className="app-notif-badge" aria-hidden="true">
                {badgeLabel}
              </span>
            )}
          </Link>
        </div>

        <nav aria-label="Navegación principal">
          <div className="sidebar-section">
            <p className="sidebar-section-label">General</p>
            <ul className="sidebar-nav">
              {primaryLinks.map((link) => {
                const Icon = link.icon;
                const active = isActiveRoute(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="sidebar-link"
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon size={16} />
                      <span className="sidebar-label">{link.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          {households.length > 0 && (
            <div className="sidebar-section">
              <p className="sidebar-section-label">Hogares</p>
              <ul className="sidebar-nav">
                {households.map((workspace) => {
                  const href = `/workspaces/${workspace.id}`;
                  return (
                    <li key={workspace.id}>
                      <Link
                        href={href}
                        className="sidebar-link"
                        aria-current={isActiveRoute(pathname, href) ? "page" : undefined}
                      >
                        <span className="app-workspace-dot household" aria-hidden="true" />
                        <span className="sidebar-label">{workspace.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {businesses.length > 0 && (
            <div className="sidebar-section">
              <p className="sidebar-section-label">Emprendimientos</p>
              <ul className="sidebar-nav">
                {businesses.map((workspace) => {
                  const href = `/businesses/${workspace.id}`;
                  return (
                    <li key={workspace.id}>
                      <Link
                        href={href}
                        className="sidebar-link"
                        aria-current={isActiveRoute(pathname, href) ? "page" : undefined}
                      >
                        <span className="app-workspace-dot business" aria-hidden="true" />
                        <span className="sidebar-label">{workspace.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="sidebar-section">
            <p className="sidebar-section-label">Sistema</p>
            <ul className="sidebar-nav">
              <li>
                <Link
                  href="/settings/integrations"
                  className="sidebar-link"
                  aria-current={
                    isActiveRoute(pathname, "/settings/integrations") ? "page" : undefined
                  }
                >
                  <IconCalendar size={16} />
                  <span className="sidebar-label">Integraciones</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/notifications"
                  className="sidebar-link"
                  aria-current={isActiveRoute(pathname, "/notifications") ? "page" : undefined}
                >
                  <IconBell size={16} />
                  <span className="sidebar-label">Notificaciones</span>
                  {unreadNotifications > 0 && (
                    <span className="sidebar-badge">{badgeLabel}</span>
                  )}
                </Link>
              </li>
              {isSuperadmin && (
                <li>
                  <Link
                    href="/admin/users"
                    className="sidebar-link"
                    aria-current={isActiveRoute(pathname, "/admin") ? "page" : undefined}
                  >
                    <IconShield size={16} />
                    <span className="sidebar-label">Administración</span>
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </nav>

        <div className="sidebar-footer">
          <Link href="/profile" className="profile-sidebar-link">
            <span className="profile-avatar">{profile.avatarUrl ? <Image src={profile.avatarUrl} alt="" width={30} height={30} unoptimized /> : profile.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{profile.name}</strong><small>{profile.complete ? "Mi perfil" : "Perfil incompleto"}</small></span>
          </Link>
          <div className="sidebar-footer-row">
            <LogoutButton />
            <ThemeSettings />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="app-main-wrap">
        {/* Mobile Minimal Topbar */}
        <header className="app-topbar">
          <button
            type="button"
            className="app-menu-button"
            onClick={() => void openDrawer()}
            aria-label="Abrir menú de navegación"
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
          >
            <IconMenu size={19} />
          </button>

          <Link href="/" className="app-brand">
            <span className="app-brand-mark" aria-hidden="true">
              P
            </span>
            <span>Planner</span>
          </Link>

          <div className="app-topbar-actions">
            <ThemeSettings />
            <Link href="/profile" className="profile-chip" aria-label="Ver mi perfil">
              <span className="profile-avatar">{profile.avatarUrl ? <Image src={profile.avatarUrl} alt="" width={30} height={30} unoptimized /> : profile.name.slice(0, 1).toUpperCase()}</span>
              <span className="profile-chip-name">{profile.name}</span>
            </Link>
            <Link
              href="/notifications"
              className="app-icon-btn"
              aria-label={
                unreadNotifications > 0
                  ? `Notificaciones, ${unreadNotifications} sin leer`
                  : "Notificaciones"
              }
            >
              <IconBell size={18} />
              {unreadNotifications > 0 && (
                <span className="app-notif-badge" aria-hidden="true">
                  {badgeLabel}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="app-main">{children}</main>
      </div>

      {/* Mobile Swipeable Navigation Drawer */}
      <dialog ref={drawerRef} id={drawerId} className="Drawer" aria-label="Menú de navegación">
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
                <IconClose size={17} />
              </button>
            </div>

            <div className="drawer-section">
              <p className="drawer-section-label">General</p>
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
                        <Icon size={17} />
                        <span>{link.label}</span>
                      </Link>
                    </li>
                  );
                })}
                <li>
                  <Link
                    href="/settings/integrations"
                    className="drawer-nav-link"
                    aria-current={
                      isActiveRoute(pathname, "/settings/integrations") ? "page" : undefined
                    }
                    onClick={closeDrawer}
                  >
                    <IconCalendar size={17} />
                    <span>Integraciones</span>
                  </Link>
                </li>
                <li>
                  <Link
                    href="/notifications"
                    className="drawer-nav-link"
                    aria-current={isActiveRoute(pathname, "/notifications") ? "page" : undefined}
                    onClick={closeDrawer}
                  >
                    <IconBell size={17} />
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
                          <span className="app-workspace-dot household" aria-hidden="true" />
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
                          <span className="app-workspace-dot business" aria-hidden="true" />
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
                      <IconShield size={17} />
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
                      <IconHouseholds size={17} />
                      <span>Hogares</span>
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
                      <IconBriefcase size={17} />
                      <span>Negocios</span>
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

      {/* Mobile Bottom Navigation */}
      <nav className="app-bottom-nav" aria-label="Accesos rápidos">
        <Link
          href="/"
          className="app-bottom-item"
          aria-current={pathname === "/" ? "page" : undefined}
        >
          <IconHome size={19} />
          <span>Inicio</span>
        </Link>
        <Link
          href="/personal/tasks"
          className="app-bottom-item"
          aria-current={isActiveRoute(pathname, "/personal/tasks") ? "page" : undefined}
        >
          <IconTasks size={19} />
          <span>Tareas</span>
        </Link>
        <Link
          href="/personal/finance"
          className="app-bottom-item"
          aria-current={isActiveRoute(pathname, "/personal/finance") ? "page" : undefined}
        >
          <IconWallet size={19} />
          <span>Finanzas</span>
        </Link>
        <Link
          href="/workspaces"
          className="app-bottom-item"
          aria-current={isActiveRoute(pathname, "/workspaces") ? "page" : undefined}
        >
          <IconHouseholds size={19} />
          <span>Hogares</span>
        </Link>
        <button
          type="button"
          className={`app-bottom-item ${drawerOpen ? "active" : ""}`}
          onClick={() => void openDrawer()}
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
        >
          <IconMenu size={19} />
          <span>Más</span>
        </button>
      </nav>
    </div>
  );
}

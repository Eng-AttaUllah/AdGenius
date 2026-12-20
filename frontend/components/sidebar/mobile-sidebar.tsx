"use client";

import { useEffect, useRef } from "react";

import { SidebarContent } from "@/components/sidebar/sidebar-content";
import { useSidebar } from "@/components/sidebar/sidebar-context";
import type { HealthState } from "@/components/sidebar/use-health";

export function MobileSidebar({ pathname, health }: { pathname: string; health: HealthState }) {
  const { mobileOpen, closeMobile } = useSidebar();
  const drawerRef = useRef<HTMLDivElement>(null);
  const previousPathname = useRef(pathname);

  // Navigating from the drawer (or any link) closes it automatically.
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    if (mobileOpen) closeMobile();
  }, [pathname, mobileOpen, closeMobile]);

  useEffect(() => {
    if (!mobileOpen) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const drawer = drawerRef.current;
    const getFocusable = () =>
      Array.from(
        drawer?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.offsetParent !== null);

    const focusTimer = window.requestAnimationFrame(() => {
      const closeButton = drawer?.querySelector<HTMLElement>("[data-sidebar-close]");
      (closeButton || drawer)?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobile();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (!focusable.length) {
        event.preventDefault();
        drawer?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === drawer) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus();
      }
    };
  }, [mobileOpen, closeMobile]);

  if (!mobileOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation menu"
    >
      <div
        className="absolute inset-0 animate-fade-in bg-ink/75 backdrop-blur-sm"
        onClick={closeMobile}
        aria-hidden="true"
      />
      <div
        ref={drawerRef}
        id="mobile-sidebar"
        tabIndex={-1}
        className="absolute inset-y-0 left-0 w-[min(20.5rem,88vw)] animate-sidebar-in overflow-hidden shadow-[24px_0_70px_-20px_rgba(2,6,23,0.7)] outline-none"
      >
        <SidebarContent
          pathname={pathname}
          health={health}
          mobile
          onClose={closeMobile}
          onNavigate={closeMobile}
        />
      </div>
    </div>
  );
}

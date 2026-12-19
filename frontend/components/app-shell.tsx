"use client";

import { AlertTriangle, FolderKanban, LayoutDashboard, Menu, Plus, Wand2, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui";
import { ApiError, api } from "@/services/api";
import type { HealthStatus } from "@/types";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon; match: (pathname: string) => boolean };

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    match: (pathname) => pathname === "/dashboard",
  },
  {
    href: "/projects",
    label: "Projects",
    icon: FolderKanban,
    match: (pathname) => pathname === "/projects" || /^\/projects\/[^/]+$/.test(pathname) || pathname.startsWith("/ads/"),
  },
  {
    href: "/create",
    label: "Create Advertisement",
    icon: Wand2,
    match: (pathname) => pathname === "/create",
  },
];

type HealthState = {
  loading: boolean;
  data: HealthStatus | null;
  offline: boolean;
};

function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ loading: true, data: null, offline: false });

  const load = useCallback(async () => {
    try {
      const data = await api.health();
      setState({ loading: false, data, offline: false });
    } catch {
      setState({ loading: false, data: null, offline: true });
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  return state;
}

function HealthPanel({ health, dark = true }: { health: HealthState; dark?: boolean }) {
  if (health.loading) {
    return (
      <div className="flex items-center gap-2.5 text-sm text-slate-400">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-500" aria-hidden="true" />
        Checking AI engine…
      </div>
    );
  }

  if (health.offline) {
    return (
      <div>
        <div className="flex items-center gap-2.5 text-sm font-semibold text-rose-300">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400" />
          </span>
          Backend offline
        </div>
        <p className={cn("mt-1.5 text-xs leading-relaxed", dark ? "text-slate-400" : "text-slate-500")}>
          The dashboard is running, but the FastAPI server could not be reached.
        </p>
      </div>
    );
  }

  if (health.data && !health.data.ai_configured) {
    return (
      <div>
        <div className="flex items-center gap-2.5 text-sm font-semibold text-amber-300">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          AI key needed
        </div>
        <p className={cn("mt-1.5 text-xs leading-relaxed", dark ? "text-slate-400" : "text-slate-500")}>
          Add <code className="rounded bg-white/10 px-1 py-0.5 text-[11px] text-amber-200">OPENAI_API_KEY</code> to the
          backend <code className="rounded bg-white/10 px-1 py-0.5 text-[11px] text-amber-200">.env</code> and restart
          the API.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-300">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        AI engine connected
      </div>
      {health.data ? (
        <p className={cn("mt-1.5 truncate text-xs", dark ? "text-slate-400" : "text-slate-500")}>
          Copy · {health.data.text_model} · Images · {health.data.image_model}
        </p>
      ) : null}
    </div>
  );
}

function SidebarContent({
  pathname,
  health,
  onNavigate,
  onClose,
}: {
  pathname: string;
  health: HealthState;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-ink text-white">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-brand-600/25 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative flex h-18 items-center justify-between px-5">
        <Logo dark href="/dashboard" />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="relative flex-1 overflow-y-auto px-4 pb-4 pt-3">
        <Link
          href="/create"
          onClick={onNavigate}
          className={buttonClass(
            "primary",
            "md",
            "mb-6 w-full from-brand-500 to-sky-400 shadow-[0_12px_30px_-12px_rgba(56,189,248,0.65)] hover:from-brand-500 hover:to-sky-400",
          )}
        >
          <Plus className="h-4.5 w-4.5" aria-hidden="true" />
          New Advertisement
        </Link>

        <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</p>
        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                {active ? (
                  <span
                    className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-sky-400"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon
                  className={cn("h-4.5 w-4.5", active ? "text-sky-300" : "text-slate-500")}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">Workflow</p>
          <ol className="mt-3 space-y-2.5 text-[13px] text-slate-400">
            {["Describe your business", "Review the AI strategy", "Generate ad variations", "Customize & export"].map(
              (step, index) => (
                <li key={step} className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-sky-300">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ),
            )}
          </ol>
        </div>
      </div>

      <div className="relative border-t border-white/10 p-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">System status</p>
          <HealthPanel health={health} />
        </div>
        <p className="mt-3 px-1 text-[11px] text-slate-500">AdGenius AI · Local workspace</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const health = useHealth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-mist">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        <SidebarContent pathname={pathname} health={health} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div
            className="absolute inset-0 animate-fade-in bg-ink/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 w-[min(20rem,88vw)] animate-fade-in shadow-2xl">
            <SidebarContent
              pathname={pathname}
              health={health}
              onClose={() => setMobileOpen(false)}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md lg:hidden">
          <Logo href="/dashboard" />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 pb-20 pt-6 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
      </div>
    </div>
  );
}

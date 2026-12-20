"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { AccountProvider } from "@/components/account/account-context";
import { Logo } from "@/components/logo";
import { DesktopSidebar } from "@/components/sidebar/desktop-sidebar";
import { MobileSidebar } from "@/components/sidebar/mobile-sidebar";
import { SidebarProvider, useSidebar } from "@/components/sidebar/sidebar-context";
import { useHealth } from "@/components/sidebar/use-health";
import { cn } from "@/lib/utils";

function AppShellLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const health = useHealth();
  const { collapsed, motionReady, mobileOpen, openMobile } = useSidebar();

  return (
    <div className="min-h-screen bg-mist">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-brand-700 focus:shadow-lift"
      >
        Skip to content
      </a>

      <DesktopSidebar pathname={pathname} health={health} />
      <MobileSidebar pathname={pathname} health={health} />

      <div
        className={cn(
          "min-h-screen",
          motionReady && "transition-[padding-left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          collapsed ? "lg:pl-[4.75rem]" : "lg:pl-72",
        )}
      >
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md lg:hidden">
          <Logo href="/dashboard" />
          <button
            type="button"
            onClick={openMobile}
            aria-label="Open navigation menu"
            aria-haspopup="dialog"
            aria-expanded={mobileOpen}
            aria-controls="mobile-sidebar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:scale-95"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1400px] px-4 pb-20 pt-6 sm:px-6 lg:px-10 lg:pt-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AccountProvider>
      <SidebarProvider>
        <AppShellLayout>{children}</AppShellLayout>
      </SidebarProvider>
    </AccountProvider>
  );
}

"use client";

import { SidebarFooter } from "@/components/sidebar/sidebar-footer";
import { SidebarHeader } from "@/components/sidebar/sidebar-header";
import { SidebarNavigation } from "@/components/sidebar/sidebar-navigation";
import type { HealthState } from "@/components/sidebar/use-health";
import { cn } from "@/lib/utils";

export function SidebarContent({
  pathname,
  health,
  collapsed = false,
  mobile = false,
  onClose,
  onNavigate,
}: {
  pathname: string;
  health: HealthState;
  collapsed?: boolean;
  mobile?: boolean;
  onClose?: () => void;
  onNavigate?: () => void;
}) {
  const compact = collapsed && !mobile;

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-ink text-white">
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(13,23,48,0.35)_0%,rgba(7,13,27,0)_38%,rgba(7,13,27,0.45)_100%)]"
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-40" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-brand-600/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -right-16 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl"
        aria-hidden="true"
      />

      <SidebarHeader collapsed={compact} mobile={mobile} onClose={onClose} onNavigate={onNavigate} />

      <div
        className={cn(
          "sidebar-scroll relative flex-1 overflow-y-auto overflow-x-hidden",
          compact ? "px-2 py-4" : "px-3.5 py-4",
        )}
      >
        <SidebarNavigation pathname={pathname} collapsed={compact} onNavigate={onNavigate} />
      </div>

      <div
        className={cn(
          "relative shrink-0 border-t border-white/[0.07] bg-ink/95 backdrop-blur",
          compact ? "px-2 py-3" : "px-3.5 py-3.5",
        )}
      >
        <SidebarFooter
          pathname={pathname}
          health={health}
          collapsed={compact}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );
}

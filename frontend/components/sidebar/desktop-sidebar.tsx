"use client";

import { SidebarContent } from "@/components/sidebar/sidebar-content";
import { useSidebar } from "@/components/sidebar/sidebar-context";
import type { HealthState } from "@/components/sidebar/use-health";
import { cn } from "@/lib/utils";

export function DesktopSidebar({ pathname, health }: { pathname: string; health: HealthState }) {
  const { collapsed, motionReady } = useSidebar();

  return (
    <aside
      aria-label="Sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden overflow-hidden shadow-[12px_0_40px_-24px_rgba(2,6,23,0.6)] lg:block",
        motionReady && "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        collapsed ? "w-[4.75rem]" : "w-72",
      )}
    >
      <div className="h-full w-full">
        <SidebarContent pathname={pathname} health={health} collapsed={collapsed} />
      </div>
    </aside>
  );
}

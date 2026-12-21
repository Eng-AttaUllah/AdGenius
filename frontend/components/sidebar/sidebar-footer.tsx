"use client";

import { SIDEBAR_BOTTOM_ITEMS } from "@/components/sidebar/nav-config";
import { SidebarHealth } from "@/components/sidebar/sidebar-health";
import { SidebarItem } from "@/components/sidebar/sidebar-item";
import type { HealthState } from "@/components/sidebar/use-health";
import { UserProfileMenu } from "@/components/sidebar/user-profile-menu";
import { cn } from "@/lib/utils";

export function SidebarFooter({
  pathname,
  health,
  collapsed = false,
  onNavigate,
}: {
  pathname: string;
  health: HealthState;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div className={cn("space-y-2.5", collapsed && "space-y-2")}>
      <nav aria-label="Workspace tools">
        <ul className={cn("space-y-0.5", collapsed && "space-y-1")}>
          {SIDEBAR_BOTTOM_ITEMS.map((item) => (
            <SidebarItem
              key={item.id}
              item={item}
              active={item.match(pathname)}
              collapsed={collapsed}
              utility
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      </nav>

      <SidebarHealth health={health} collapsed={collapsed} />

      <div
        className={cn("border-t border-white/[0.07]", collapsed && "mx-auto w-8")}
        aria-hidden="true"
      />

      <UserProfileMenu collapsed={collapsed} onNavigate={onNavigate} />

      {!collapsed ? (
        <p className="px-1 text-center text-[10px] font-medium tracking-wide text-slate-600">
          AdGenius AI · Secure workspace
        </p>
      ) : null}
    </div>
  );
}

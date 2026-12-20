"use client";

import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

import { Logo } from "@/components/logo";
import { useSidebar } from "@/components/sidebar/sidebar-context";
import { cn } from "@/lib/utils";

export function SidebarHeader({
  collapsed = false,
  mobile = false,
  onClose,
  onNavigate,
}: {
  collapsed?: boolean;
  mobile?: boolean;
  onClose?: () => void;
  onNavigate?: () => void;
}) {
  const { toggleCollapsed } = useSidebar();

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center border-b border-white/[0.06]",
        mobile
          ? "h-[72px] justify-between px-5"
          : collapsed
            ? "min-h-[72px] flex-col justify-center gap-2.5 px-2 py-3"
            : "h-[72px] justify-between px-4",
      )}
    >
      <Logo dark href="/dashboard" compact={collapsed && !mobile} onClick={onNavigate} />

      {mobile && onClose ? (
        <button
          type="button"
          data-sidebar-close
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-sky-300"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={toggleCollapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors duration-200 hover:bg-white/[0.08] hover:text-white focus-visible:outline-sky-300",
            collapsed ? "h-8 w-8" : "h-9 w-9",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}

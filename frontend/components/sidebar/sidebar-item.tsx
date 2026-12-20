"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import type { SidebarNavItem } from "@/components/sidebar/nav-config";
import { SidebarTooltip } from "@/components/sidebar/sidebar-tooltip";
import { cn } from "@/lib/utils";

export function SidebarItem({
  item,
  active,
  collapsed = false,
  utility = false,
  onNavigate,
}: {
  item: SidebarNavItem;
  active: boolean;
  collapsed?: boolean;
  utility?: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const primary = item.emphasis === "primary";

  if (primary) {
    const link = (
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={cn(
          "group relative flex items-center bg-gradient-to-r from-brand-500 via-brand-500 to-sky-400 font-semibold text-white shadow-[0_12px_28px_-14px_rgba(56,189,248,0.9)] transition-all duration-200 hover:from-brand-500 hover:to-sky-300 hover:shadow-[0_14px_30px_-12px_rgba(56,189,248,0.95)] focus-visible:outline-sky-300 active:scale-[0.985]",
          collapsed
            ? "mx-auto h-11 w-11 justify-center rounded-xl"
            : "mb-1.5 w-full gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px]",
          active && "ring-2 ring-sky-200/50 ring-offset-2 ring-offset-ink",
        )}
      >
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/15",
            collapsed ? "h-8 w-8" : "h-7 w-7",
          )}
        >
          <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        </span>
        {!collapsed ? (
          <>
            <span className="flex-1 truncate">{item.label}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-white/75" aria-hidden="true" />
          </>
        ) : null}
      </Link>
    );

    return (
      <li>
        {collapsed ? (
          <SidebarTooltip label={item.label} description={item.description} className="w-fit mx-auto">
            {link}
          </SidebarTooltip>
        ) : (
          link
        )}
      </li>
    );
  }

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "group relative flex items-center rounded-xl font-medium transition-all duration-200 focus-visible:outline-sky-300",
        collapsed
          ? "mx-auto h-11 w-11 justify-center"
          : utility
            ? "w-full gap-2.5 px-3 py-2 text-[13px]"
            : "w-full gap-3 px-3 py-2.5 text-[13.5px]",
        active
          ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
          : "text-slate-400 hover:bg-white/[0.055] hover:text-white",
      )}
    >
      {active ? (
        <span
          className={cn(
            "absolute left-0 w-[3px] rounded-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.75)]",
            collapsed ? "inset-y-2.5" : "inset-y-2",
          )}
          aria-hidden="true"
        />
      ) : null}
      <Icon
        className={cn(
          "shrink-0 transition-colors duration-200",
          utility && !collapsed ? "h-4 w-4" : "h-[18px] w-[18px]",
          active ? "text-sky-300" : "text-slate-500 group-hover:text-slate-200",
        )}
        aria-hidden="true"
      />
      {!collapsed ? <span className="truncate">{item.label}</span> : null}
    </Link>
  );

  return (
    <li>
      {collapsed ? (
        <SidebarTooltip label={item.label} description={item.description} className="w-fit mx-auto">
          {link}
        </SidebarTooltip>
      ) : (
        link
      )}
    </li>
  );
}

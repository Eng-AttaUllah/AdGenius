"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SidebarSection({
  id,
  title,
  collapsed = false,
  divided = false,
  children,
}: {
  id: string;
  title: string;
  collapsed?: boolean;
  divided?: boolean;
  children: ReactNode;
}) {
  const headingId = `sidebar-section-${id}`;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(collapsed && divided && "border-t border-white/[0.07] pt-4")}
    >
      <h2
        id={headingId}
        className={
          collapsed
            ? "sr-only"
            : "mb-2 px-3 text-[10.5px] font-bold uppercase tracking-[0.18em] text-slate-500"
        }
      >
        {title}
      </h2>
      <ul className="space-y-1">{children}</ul>
    </section>
  );
}

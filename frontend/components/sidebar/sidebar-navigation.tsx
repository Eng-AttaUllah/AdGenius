"use client";

import { SIDEBAR_SECTIONS } from "@/components/sidebar/nav-config";
import { SidebarItem } from "@/components/sidebar/sidebar-item";
import { SidebarSection } from "@/components/sidebar/sidebar-section";
import { cn } from "@/lib/utils";

export function SidebarNavigation({
  pathname,
  collapsed = false,
  onNavigate,
}: {
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Main navigation" className={cn("space-y-5", collapsed && "space-y-4")}>
      {SIDEBAR_SECTIONS.map((section, index) => (
        <SidebarSection
          key={section.id}
          id={section.id}
          title={section.label}
          collapsed={collapsed}
          divided={index > 0}
        >
          {section.items.map((item) => (
            <SidebarItem
              key={item.id}
              item={item}
              active={item.match(pathname)}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </SidebarSection>
      ))}
    </nav>
  );
}

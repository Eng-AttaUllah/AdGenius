"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

type TooltipPosition = { top: number; left: number };

/**
 * Tooltips are rendered in a portal so the sidebar's scroll container cannot
 * clip them. They open on hover and keyboard focus, and close on Escape.
 */
export function SidebarTooltip({
  label,
  description,
  children,
  className,
  disabled = false,
}: {
  label: string;
  description?: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>({ top: 0, left: 0 });

  const hide = useCallback(() => setOpen(false), []);

  const show = useCallback(() => {
    if (disabled) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition({
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
    setOpen(true);
  }, [disabled]);

  useEffect(() => {
    if (disabled) hide();
  }, [disabled, hide]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open, hide]);

  const handleBlur = (event: FocusEvent<HTMLSpanElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide();
  };

  return (
    <>
      <span
        ref={triggerRef}
        className={cn("block", className)}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={handleBlur}
        onMouseDown={() => {
          // A click usually opens a menu or navigates; don't leave a stale tip.
          hide();
        }}
      >
        {children}
      </span>
      {open && !disabled && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              style={{ top: position.top, left: position.left }}
              className="pointer-events-none fixed z-[220] max-w-[240px] -translate-y-1/2 animate-fade-in rounded-xl border border-white/10 bg-slate-950/95 px-3 py-2 text-left shadow-[0_18px_36px_-12px_rgba(2,6,23,0.65)] backdrop-blur-md"
            >
              <span className="block text-[12.5px] font-semibold leading-snug text-white">{label}</span>
              {description ? (
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">{description}</span>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

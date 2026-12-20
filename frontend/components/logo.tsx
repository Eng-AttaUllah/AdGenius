import { Sparkles } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export function Logo({
  dark = false,
  href = "/",
  compact = false,
  className,
  onClick,
}: {
  dark?: boolean;
  href?: string;
  compact?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="AdGenius AI home"
      className={cn("group inline-flex shrink-0 items-center gap-2.5", className)}
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 via-brand-600 to-sky-400 shadow-[0_8px_20px_-6px_rgba(37,99,235,0.65)] transition-transform duration-200 group-hover:scale-105">
        <Sparkles className="h-4.5 w-4.5 text-white" strokeWidth={2.2} aria-hidden="true" />
      </span>
      {!compact ? (
        <span
          className={cn(
            "inline-flex items-baseline font-display text-[19px] font-extrabold tracking-tight",
            dark ? "text-white" : "text-slate-900",
          )}
        >
          AdGenius
          <span
            className={cn(
              "ml-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]",
              dark ? "bg-white/10 text-sky-300" : "bg-brand-50 text-brand-600",
            )}
          >
            AI
          </span>
        </span>
      ) : null}
    </Link>
  );
}

import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "dark" | "danger" | "subtle";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-brand-600 to-sky-500 text-white shadow-[0_10px_28px_-12px_rgba(37,99,235,0.75)] hover:from-brand-700 hover:to-sky-600 hover:shadow-[0_14px_32px_-12px_rgba(37,99,235,0.85)] active:translate-y-px",
  secondary:
    "border border-slate-200 bg-white text-slate-800 shadow-sm hover:border-slate-300 hover:bg-slate-50 active:translate-y-px",
  ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
  outline: "border border-white/20 bg-white/5 text-white backdrop-blur hover:border-white/35 hover:bg-white/10",
  dark: "bg-ink text-white shadow-sm hover:bg-ink-800 active:translate-y-px",
  danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700 active:translate-y-px",
  subtle: "bg-brand-50 text-brand-700 hover:bg-brand-100 active:translate-y-px",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px]",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[15px] sm:h-14 sm:px-8 sm:text-base",
  icon: "h-9 w-9",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className);
}

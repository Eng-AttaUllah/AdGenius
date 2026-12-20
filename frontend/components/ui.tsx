"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Info,
  Loader2,
  Plus,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

import { buttonClass, type ButtonSize, type ButtonVariant } from "@/lib/styles";
import { cn, isValidHex } from "@/lib/utils";

export { buttonClass };
export type { ButtonSize, ButtonVariant };

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: LucideIcon;
  rightIcon?: LucideIcon;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : LeftIcon ? (
        <LeftIcon className="h-4 w-4" aria-hidden="true" />
      ) : null}
      {children}
      {!loading && RightIcon ? <RightIcon className="h-4 w-4" aria-hidden="true" /> : null}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                            */
/* ------------------------------------------------------------------ */

export function Card({
  children,
  className,
  as: Tag = "div",
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article" | "aside";
  id?: string;
}) {
  // `cn` is a plain class joiner (no tailwind-merge), so drop the default
  // surface/background when callers override it — e.g. dark hero cards pass
  // `bg-ink text-white` and would otherwise stay white behind white text.
  const tokens = (className ?? "").split(/\s+/).filter(Boolean);
  const hasBackground = tokens.some((token) => token.startsWith("bg-"));
  const borderUtility =
    /^border-(?:\d+|x(?:-\d+)?|y(?:-\d+)?|[trblse](?:-\d+)?|solid|dashed|dotted|double|none|collapse|separate|hidden)$/;
  const hasBorderColor = tokens.some((token) => token.startsWith("border-") && !borderUtility.test(token));
  return (
    <Tag
      id={id}
      className={cn(
        "rounded-2xl border shadow-card",
        !hasBorderColor && "border-slate-200/80",
        !hasBackground && "bg-white",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  dark = false,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow ? (
        <p
          className={cn(
            "mb-3 text-xs font-bold uppercase tracking-[0.18em]",
            dark ? "text-sky-300" : "text-brand-600",
          )}
        >
          {eyebrow}
        </p>
      ) : null}
      <h2
        className={cn(
          "font-display text-3xl font-extrabold tracking-tight text-balance sm:text-4xl",
          dark ? "text-white" : "text-slate-900",
        )}
      >
        {title}
      </h2>
      {description ? (
        <p className={cn("mt-4 text-base leading-relaxed sm:text-lg", dark ? "text-slate-300" : "text-slate-600")}>
          {description}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */

const CONTROL_BASE =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 aria-[invalid=true]:border-rose-300 aria-[invalid=true]:focus:ring-rose-500/10";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL_BASE, "h-11", className)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(CONTROL_BASE, "py-3 leading-relaxed", className)} {...props} />;
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  wrapperClassName?: string;
};

export function Select({ className, wrapperClassName, children, ...props }: SelectProps) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <select className={cn(CONTROL_BASE, "h-11 cursor-pointer appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  required,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-800">
          {label}
          {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
          {optional ? <span className="ml-1.5 text-xs font-normal text-slate-400">Optional</span> : null}
        </label>
        {hint ? <span className="shrink-0 text-xs text-slate-400">{hint}</span> : null}
      </div>
      {children}
      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
    </div>
  );
}

export function TagInput({
  id,
  value,
  onChange,
  placeholder = "Type and press Enter",
  suggestions = [],
  maxItems = 20,
  disabled = false,
}: {
  id?: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  maxItems?: number;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");

  const addMany = (rawItems: string[]) => {
    if (disabled) return;
    const next = [...value];
    for (const raw of rawItems) {
      const item = raw.replace(/\s+/g, " ").trim().slice(0, 80);
      if (!item) continue;
      if (next.length >= maxItems) break;
      if (next.some((existing) => existing.toLowerCase() === item.toLowerCase())) continue;
      next.push(item);
    }
    if (next.length !== value.length) onChange(next);
  };

  const commit = () => {
    addMany(draft.split(/[,\n]/));
    setDraft("");
  };

  const remove = (index: number) => {
    if (disabled) return;
    onChange(value.filter((_, i) => i !== index));
  };
  const availableSuggestions = suggestions.filter(
    (suggestion) => !value.some((item) => item.toLowerCase() === suggestion.toLowerCase()),
  );

  return (
    <div>
      <div
        className={cn(
          CONTROL_BASE,
          "flex min-h-11 flex-wrap items-center gap-1.5 px-2.5 py-1.5 focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/10",
          disabled && "cursor-not-allowed bg-slate-50 opacity-75",
        )}
      >
        {value.map((item, index) => (
          <span
            key={`${item}-${index}`}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-brand-50 py-1 pl-2.5 pr-1 text-[13px] font-medium text-brand-800 ring-1 ring-inset ring-brand-100"
          >
            <span className="min-w-0 max-w-full break-all line-clamp-1">{item}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => remove(index)}
              className="rounded-md p-0.5 text-brand-500 transition hover:bg-brand-100 hover:text-brand-800 disabled:pointer-events-none"
              aria-label={`Remove ${item}`}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
        {value.length < maxItems && !disabled ? (
          <input
            id={id}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === ",") {
                event.preventDefault();
                commit();
              } else if (event.key === "Backspace" && !draft && value.length > 0) {
                remove(value.length - 1);
              }
            }}
            onBlur={commit}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text");
              if (/[,\n]/.test(pasted)) {
                event.preventDefault();
                addMany(pasted.split(/[,\n]/));
              }
            }}
            placeholder={value.length === 0 ? placeholder : "Add another…"}
            className="h-7 min-w-[140px] flex-1 bg-transparent px-1.5 text-sm outline-none placeholder:text-slate-400"
          />
        ) : null}
        {disabled && value.length === 0 ? (
          <span className="px-1.5 py-1 text-sm text-slate-400">No items</span>
        ) : null}
      </div>
      {!disabled && availableSuggestions.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400">Suggestions:</span>
          {availableSuggestions.slice(0, 6).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addMany([suggestion])}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ColorField({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel: string;
}) {
  const [text, setText] = useState(value.toUpperCase());

  useEffect(() => {
    setText(value.toUpperCase());
  }, [value]);

  const swatchValue = isValidHex(text) ? text.toLowerCase() : (isValidHex(value) ? value.toLowerCase() : "#000000");

  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={swatchValue}
        onChange={(event) => {
          const next = event.target.value.toUpperCase();
          setText(next);
          onChange(next);
        }}
        className="h-10 w-11 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 shadow-sm"
        aria-label={`${ariaLabel} picker`}
      />
      <input
        type="text"
        value={text}
        onChange={(event) => {
          const raw = event.target.value.toUpperCase();
          setText(raw.slice(0, 7));
          const candidate = raw.startsWith("#") ? raw : `#${raw}`;
          if (isValidHex(candidate)) onChange(candidate.toUpperCase());
        }}
        onBlur={() => {
          if (!isValidHex(text)) setText(value.toUpperCase());
        }}
        maxLength={7}
        spellCheck={false}
        className={cn(CONTROL_BASE, "h-10 w-[104px] font-mono text-[13px] uppercase")}
        aria-label={`${ariaLabel} hex code`}
      />
    </div>
  );
}

export function RangeField({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
}: {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-slate-800">
          {label}
        </label>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
          {format ? format(value) : value}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-brand-600"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback                                                            */
/* ------------------------------------------------------------------ */

const TONES = {
  slate: { badge: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" },
  blue: { badge: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500" },
  green: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  amber: { badge: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  red: { badge: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
  violet: { badge: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  cyan: { badge: "bg-cyan-50 text-cyan-700 ring-cyan-200", dot: "bg-cyan-500" },
} as const;

export function Badge({
  children,
  tone = "slate",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof TONES;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
        TONES[tone].badge,
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", TONES[tone].dot)} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-brand-600", className)} aria-hidden="true" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer rounded-xl", className)} aria-hidden="true" />;
}

const ALERT_STYLES = {
  info: { box: "border-sky-200 bg-sky-50 text-sky-900", icon: Info, iconClass: "text-sky-500" },
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-900", icon: CheckCircle2, iconClass: "text-emerald-500" },
  warning: { box: "border-amber-200 bg-amber-50 text-amber-900", icon: AlertTriangle, iconClass: "text-amber-500" },
  error: { box: "border-rose-200 bg-rose-50 text-rose-900", icon: AlertCircle, iconClass: "text-rose-500" },
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof ALERT_STYLES;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const style = ALERT_STYLES[tone];
  const Icon = style.icon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", style.box, className)}
    >
      <Icon className={cn("mt-0.5 h-4.5 w-4.5 shrink-0", style.iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title ? "mt-0.5" : false, "opacity-90")}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-14 text-center",
        className,
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-card ring-1 ring-slate-200/70">
        <Icon className="h-5.5 w-5.5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-lg font-bold text-slate-900">{title}</h3>
      {description ? <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal & tabs                                                        */
/* ------------------------------------------------------------------ */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-5xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === "string" ? title : "Dialog"}
    >
      <div className="absolute inset-0 animate-fade-in bg-ink/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        className={cn(
          "relative z-10 flex max-h-[92vh] w-full animate-fade-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-lift sm:rounded-3xl",
          maxWidth,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">{title}</h2>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  className,
  ariaLabel,
  fullWidth = false,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  ariaLabel?: string;
  fullWidth?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        fullWidth ? "flex w-full flex-nowrap" : "inline-flex flex-wrap",
        "gap-1 rounded-2xl bg-slate-100 p-1.5",
        className,
      )}
    >
      {options.map((option) => {
        const Icon = option.icon;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm",
              fullWidth && "min-w-0 flex-1 gap-1 px-2 sm:gap-2 sm:px-4",
              active
                ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80"
                : "text-slate-500 hover:text-slate-800",
            )}
          >
            {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80", className)} role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
      <div
        className="h-full rounded-full bg-gradient-to-r from-brand-600 to-sky-400 transition-all duration-500"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

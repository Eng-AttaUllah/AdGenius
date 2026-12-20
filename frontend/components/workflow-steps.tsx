import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

const STEPS = [
  { number: 1, label: "Business profile" },
  { number: 2, label: "Create ads" },
  { number: 3, label: "Your ads" },
];

/**
 * Compact workflow indicator used on project pages.
 * `current` is 1-based. For the customize page pass `current={3}` with `extraLabel`.
 */
export function WorkflowSteps({
  current,
  className,
  links,
}: {
  current: number;
  className?: string;
  links?: Partial<Record<number, string>>;
}) {
  return (
    <nav aria-label="Workflow progress" className={cn("w-full min-w-0 max-w-full overflow-x-auto no-scrollbar sm:w-auto", className)}>
      <ol className="flex min-w-max items-center gap-1.5 sm:w-auto sm:gap-2">
        {STEPS.map((step, index) => {
          const state = step.number < current ? "done" : step.number === current ? "current" : "upcoming";
          const content = (
            <>
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors",
                  state === "done" && "bg-emerald-500 text-white",
                  state === "current" && "bg-brand-600 text-white shadow-[0_0_0_4px_rgba(37,99,235,0.15)]",
                  state === "upcoming" && "bg-slate-100 text-slate-400",
                )}
                aria-hidden="true"
              >
                {state === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : step.number}
              </span>
              <span
                className={cn(
                  "text-xs font-semibold whitespace-nowrap sm:text-[13px]",
                  state === "current" ? "text-slate-900" : state === "done" ? "text-slate-600" : "text-slate-400",
                )}
              >
                {step.label}
              </span>
            </>
          );
          return (
            <li key={step.number} className="flex items-center gap-1.5 sm:gap-2">
              {links?.[step.number] ? (
                <a
                  href={links[step.number]}
                  className="flex items-center gap-1 rounded-lg px-1 py-1 transition hover:bg-slate-100 sm:gap-2 sm:px-1.5"
                  aria-current={state === "current" ? "step" : undefined}
                >
                  {content}
                </a>
              ) : (
                <span
                  className="flex items-center gap-1 px-1 py-1 sm:gap-2 sm:px-1.5"
                  aria-current={state === "current" ? "step" : undefined}
                >
                  {content}
                </span>
              )}
              {index < STEPS.length - 1 ? (
                <span className="h-px w-1.5 bg-slate-200 sm:w-10" aria-hidden="true" />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

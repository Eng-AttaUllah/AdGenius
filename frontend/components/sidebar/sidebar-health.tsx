"use client";

import { SidebarTooltip } from "@/components/sidebar/sidebar-tooltip";
import type { HealthState } from "@/components/sidebar/use-health";
import { cn } from "@/lib/utils";

type HealthSummary = {
  label: string;
  detail: string;
  tone: "slate" | "emerald" | "rose";
};

function summarize(health: HealthState): HealthSummary {
  if (health.status === "checking") {
    return {
      label: "Checking API connection...",
      detail: "Contacting the AdGenius API.",
      tone: "slate",
    };
  }
  if (health.status === "disconnected") {
    return {
      label: "API Unavailable",
      detail:
        health.error || "We couldn't reach the AdGenius API. Check your connection and try again.",
      tone: "rose",
    };
  }
  return {
    label: "API Connected",
    detail: health.data?.ai_configured
      ? `Copy: ${health.data.text_model} · Images: ${health.data.image_model}`
      : "API reachable. AI features need server configuration.",
    tone: "emerald",
  };
}

const DOT_TONE: Record<HealthSummary["tone"], string> = {
  slate: "bg-slate-500",
  emerald: "bg-emerald-400",
  rose: "bg-rose-400",
};

const TEXT_TONE: Record<HealthSummary["tone"], string> = {
  slate: "text-slate-400",
  emerald: "text-emerald-300",
  rose: "text-rose-300",
};

export function SidebarHealth({ health, collapsed = false }: { health: HealthState; collapsed?: boolean }) {
  const summary = summarize(health);
  const retryHint = health.status === "disconnected" ? " Click to retry." : "";

  if (collapsed) {
    return (
      <SidebarTooltip
        label={`System status · ${summary.label}`}
        description={`${summary.detail}${retryHint}`}
        className="mx-auto w-fit"
      >
        <button
          type="button"
          onClick={health.retry}
          aria-label={
            health.status === "disconnected"
              ? "API unavailable. Retry connection."
              : `System status: ${summary.label}`
          }
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035] transition hover:border-white/15 hover:bg-white/[0.06]"
        >
          {health.status === "checking" ? (
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-600 border-t-slate-300"
              aria-hidden="true"
            />
          ) : (
            <span className="relative flex h-2 w-2" aria-hidden="true">
              {summary.tone !== "rose" ? (
                <span
                  className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-50", DOT_TONE[summary.tone])}
                />
              ) : null}
              <span className={cn("relative inline-flex h-2 w-2 rounded-full", DOT_TONE[summary.tone])} />
            </span>
          )}
        </button>
      </SidebarTooltip>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-white/[0.07] bg-white/[0.035] px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">System</span>
        <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-semibold", TEXT_TONE[summary.tone])}>
          {health.status === "checking" ? (
            <span
              className="h-3 w-3 animate-spin rounded-full border-2 border-slate-600 border-t-slate-300"
              aria-hidden="true"
            />
          ) : (
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              {summary.tone !== "rose" ? (
                <span
                  className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-50", DOT_TONE[summary.tone])}
                />
              ) : null}
              <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", DOT_TONE[summary.tone])} />
            </span>
          )}
          {summary.label}
        </span>
      </div>
      <p className="mt-1.5 truncate text-[11px] leading-snug text-slate-400" title={summary.detail}>
        {summary.detail}
      </p>
      {health.status === "disconnected" ? (
        <button
          type="button"
          onClick={health.retry}
          className="mt-1.5 text-[11px] font-semibold text-rose-300 underline underline-offset-2 transition hover:text-rose-200"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

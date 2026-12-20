"use client";

import { AlertTriangle } from "lucide-react";

import { SidebarTooltip } from "@/components/sidebar/sidebar-tooltip";
import type { HealthState } from "@/components/sidebar/use-health";
import { cn } from "@/lib/utils";

type HealthSummary = {
  label: string;
  detail: string;
  tone: "slate" | "emerald" | "rose" | "amber";
};

function summarize(health: HealthState): HealthSummary {
  if (health.loading) {
    return { label: "Checking…", detail: "Checking the connection to your API server.", tone: "slate" };
  }
  if (health.offline) {
    return {
      label: "Server offline",
      detail: "The API server isn't responding. Check that it's running and reachable.",
      tone: "rose",
    };
  }
  if (health.data && !health.data.ai_configured) {
    return {
      label: "API key needed",
      detail: "Add OPENAI_API_KEY to backend/.env and restart the API server.",
      tone: "amber",
    };
  }
  return {
    label: "Connected",
    detail: health.data
      ? `Copy: ${health.data.text_model} · Images: ${health.data.image_model}`
      : "Your API server is connected.",
    tone: "emerald",
  };
}

const DOT_TONE: Record<HealthSummary["tone"], string> = {
  slate: "bg-slate-500",
  emerald: "bg-emerald-400",
  rose: "bg-rose-400",
  amber: "bg-amber-400",
};

const TEXT_TONE: Record<HealthSummary["tone"], string> = {
  slate: "text-slate-400",
  emerald: "text-emerald-300",
  rose: "text-rose-300",
  amber: "text-amber-300",
};

export function SidebarHealth({ health, collapsed = false }: { health: HealthState; collapsed?: boolean }) {
  const summary = summarize(health);

  if (collapsed) {
    return (
      <SidebarTooltip
        label={`System status · ${summary.label}`}
        description={summary.detail}
        className="mx-auto w-fit"
      >
        <div
          role="status"
          aria-live="polite"
          aria-label={`System status: ${summary.label}`}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035]"
        >
          {health.loading ? (
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-600 border-t-slate-300"
              aria-hidden="true"
            />
          ) : summary.tone === "amber" ? (
            <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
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
        </div>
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
          {health.loading ? (
            <span
              className="h-3 w-3 animate-spin rounded-full border-2 border-slate-600 border-t-slate-300"
              aria-hidden="true"
            />
          ) : summary.tone === "amber" ? (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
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
    </div>
  );
}

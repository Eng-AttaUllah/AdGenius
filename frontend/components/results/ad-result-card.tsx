"use client";

import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  Download,
  FolderOpen,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Link from "next/link";

import { Badge, Button, ProgressBar, buttonClass } from "@/components/ui";
import { adStatusMeta, cn, isAdInProgress } from "@/lib/utils";
import { api } from "@/services/api";
import type { Ad } from "@/types";

export type AdBusyAction = "save" | "regenerate" | "delete" | null;

export function AdResultCard({
  ad,
  busyAction,
  compareChecked = false,
  compareDisabled = false,
  onToggleCompare,
  onSave,
  onRegenerate,
  onDelete,
  anyBusy = false,
  showCompare = true,
  projectLabel,
  projectHref,
}: {
  ad: Ad;
  busyAction: AdBusyAction;
  compareChecked?: boolean;
  compareDisabled?: boolean;
  onToggleCompare?: () => void;
  onSave: () => void;
  onRegenerate: () => void;
  onDelete: () => void;
  anyBusy?: boolean;
  showCompare?: boolean;
  projectLabel?: string;
  projectHref?: string;
}) {
  const status = adStatusMeta(ad.status);
  const inProgress = isAdInProgress(ad.status);
  const completed = ad.status === "completed";
  const failed = ad.status === "failed";
  const headline = ad.copy.headline || ad.title;
  const hashtags = (ad.copy.hashtags || []).slice(0, 6);

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card transition-shadow hover:shadow-lift">
      {/* Preview */}
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden border-b border-slate-100 bg-slate-100">
        {completed && ad.image_url ? (
          <Link
            href={`/ads/${ad.id}/edit`}
            className="group relative flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-50 to-slate-200/60"
            aria-label={`Edit ad: ${headline}`}
          >
            <img
              src={ad.image_url}
              alt={`Ad preview: ${headline}`}
              className="max-h-full max-w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.015]"
            />
            <span className="pointer-events-none absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 translate-y-2 items-center gap-1.5 rounded-full bg-ink/85 px-3.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg backdrop-blur transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit design
            </span>
          </Link>
        ) : inProgress ? (
          <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-ink via-ink-700 to-brand-800 px-7 text-center text-white">
            <div className="absolute inset-0 bg-grid opacity-30" aria-hidden="true" />
            <div
              className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky-400/25 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur">
              <span className="absolute inset-0 animate-spin rounded-2xl border-2 border-transparent border-t-sky-300" aria-hidden="true" />
              <span className="font-display text-sm font-extrabold tracking-wide">{ad.progress}%</span>
            </div>
            <p className="relative mt-4 text-sm font-semibold">{ad.status_message || "Creating your ad…"}</p>
            <p className="relative mt-1 text-xs text-slate-300">
              {inProgress && ad.status === "queued"
                ? "Waiting for its turn. This updates on its own."
                : "We're creating the visual now. This usually takes under a minute."}
            </p>
            <div className="relative mt-4 w-full max-w-[220px]">
              <ProgressBar value={ad.progress} className="bg-white/15" />
            </div>
            <span className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-sky-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" aria-hidden="true" />
              {status.label}
            </span>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-rose-50/70 px-7 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3.5 text-sm font-bold text-rose-900">This ad didn&apos;t finish</p>
            <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-rose-700/90">
              {ad.error || "We couldn't create the image. You can try again without losing your copy."}
            </p>
          </div>
        )}

        {/* Status badge */}
        <div className="pointer-events-none absolute left-3 top-3 z-10">
          <Badge tone={status.tone} dot className="bg-white/95 shadow-sm backdrop-blur">
            {status.label}
          </Badge>
        </div>
        {showCompare && completed && !failed ? (
          <div className="absolute right-3 top-3 z-10">
            <label
              className={cn(
                "flex cursor-pointer select-none items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/70 backdrop-blur transition hover:bg-white",
                compareChecked && "bg-brand-600 text-white ring-brand-600 hover:bg-brand-600",
                compareDisabled && !compareChecked && "cursor-not-allowed opacity-50",
              )}
              title={compareDisabled && !compareChecked ? "You can compare up to 3 ads at once" : "Select to compare"}
            >
              <span
                className={cn(
                  "flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors",
                  compareChecked ? "border-white bg-white text-brand-700" : "border-slate-300 bg-white",
                )}
                aria-hidden="true"
              >
                {compareChecked ? <Check className="h-2.5 w-2.5" strokeWidth={4} /> : null}
              </span>
              <input
                type="checkbox"
                className="sr-only"
                checked={compareChecked}
                disabled={compareDisabled && !compareChecked}
                onChange={() => onToggleCompare?.()}
                aria-label={`Select ${headline} for comparison`}
              />
              Compare
            </label>
          </div>
        ) : null}
        {ad.is_saved && completed ? (
          <span className="pointer-events-none absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            <BookmarkCheck className="h-3 w-3" aria-hidden="true" />
            Saved
          </span>
        ) : null}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <span className="rounded-md bg-slate-100 px-2 py-0.5">{ad.ad_type}</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5">{ad.platform}</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono">
            {ad.width}×{ad.height}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5">{ad.visual_style}</span>
        </div>

        {projectLabel ? (
          <div className="mt-3">
            {projectHref ? (
              <Link
                href={projectHref}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-100 transition hover:bg-brand-100"
              >
                <FolderOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{projectLabel}</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                <FolderOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{projectLabel}</span>
              </span>
            )}
          </div>
        ) : null}

        <h2 className="mt-3.5 font-display text-lg font-bold leading-snug text-slate-900">{headline}</h2>
        {ad.copy.secondary_headline ? (
          <p className="mt-1.5 text-sm font-medium leading-snug text-slate-700">{ad.copy.secondary_headline}</p>
        ) : null}
        {ad.copy.description ? (
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">{ad.copy.description}</p>
        ) : null}

        {(ad.copy.cta || ad.copy.tagline) && (
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {ad.copy.cta ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-white">
                {ad.copy.cta}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : null}
            {ad.copy.tagline ? (
              <span className="text-xs font-medium italic text-slate-500">{ad.copy.tagline}</span>
            ) : null}
          </div>
        )}

        {ad.copy.caption ? (
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Suggested caption</p>
            <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-slate-600" title={ad.copy.caption}>
              {ad.copy.caption}
            </p>
            {hashtags.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {hashtags.map((tag) => (
                  <span key={tag} className="text-[11px] font-medium text-brand-700">
                    {tag.startsWith("#") ? tag : `#${tag}`}
                  </span>
                ))}
                {ad.copy.hashtags.length > 6 ? (
                  <span className="text-[11px] text-slate-400">+{ad.copy.hashtags.length - 6} more</span>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {failed ? (
          <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700">
            Your copy is safe. Use <span className="font-semibold">Try again</span> to create a new visual for this
            ad.
          </p>
        ) : null}

        {/* Actions */}
        <div className="mt-auto space-y-2.5 border-t border-slate-100 pt-4">
          {completed ? (
            <>
              <div className="flex items-center gap-2">
                <a
                  href={api.downloadUrl(ad.id, "png")}
                  className={buttonClass("secondary", "sm", "flex-1")}
                  title="Download PNG"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download PNG
                </a>
                <a
                  href={api.downloadUrl(ad.id, "jpg")}
                  className={buttonClass("secondary", "sm", "px-3")}
                  title="Download JPG"
                >
                  JPG
                </a>
                <Button
                  variant={ad.is_saved ? "subtle" : "secondary"}
                  size="icon"
                  onClick={onSave}
                  loading={busyAction === "save"}
                  disabled={anyBusy && busyAction !== "save"}
                  aria-pressed={ad.is_saved}
                  aria-label={ad.is_saved ? "Remove from saved" : "Save ad"}
                  title={ad.is_saved ? "Saved. Click to remove" : "Save ad"}
                >
                  {busyAction === "save" ? undefined : ad.is_saved ? (
                    <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onDelete}
                  loading={busyAction === "delete"}
                  disabled={anyBusy && busyAction !== "delete"}
                  className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Move ad to Trash"
                  title="Move to Trash"
                >
                  {busyAction === "delete" ? undefined : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/ads/${ad.id}/edit`} className={buttonClass("secondary", "sm", "flex-1")}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit design
                </Link>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={onRegenerate}
                  loading={busyAction === "regenerate"}
                  disabled={anyBusy && busyAction !== "regenerate"}
                  leftIcon={busyAction === "regenerate" ? undefined : RefreshCw}
                  className="flex-1"
                  title="Create a new background with the same copy"
                >
                  {busyAction === "regenerate" ? "Creating…" : "New background"}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              {inProgress ? (
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" aria-hidden="true" />
                  Creating this ad…
                </div>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={onRegenerate}
                  loading={busyAction === "regenerate"}
                  disabled={anyBusy && busyAction !== "regenerate"}
                  leftIcon={busyAction === "regenerate" ? undefined : RefreshCw}
                  className="flex-1"
                >
                  {busyAction === "regenerate" ? "Trying again…" : "Try again"}
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={onDelete}
                loading={busyAction === "delete"}
                disabled={anyBusy && busyAction !== "delete"}
                className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Move ad to Trash"
                title="Move to Trash"
              >
                {busyAction === "delete" ? undefined : <Trash2 className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

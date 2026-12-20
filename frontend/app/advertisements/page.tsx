"use client";

import { CheckCircle2, Images, Plus, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { AdResultCard, type AdBusyAction } from "@/components/results/ad-result-card";
import { Alert, Button, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { cn, isAdInProgress } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { Ad } from "@/types";

type LibraryAd = {
  ad: Ad;
  projectId: string;
  projectName: string;
  businessName: string | null;
};

type FilterKey = "all" | "ready" | "progress" | "failed" | "saved";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All ads" },
  { key: "ready", label: "Ready" },
  { key: "progress", label: "Creating" },
  { key: "failed", label: "Needs attention" },
  { key: "saved", label: "Saved" },
];

function adTitle(ad: Ad): string {
  return ad.copy.headline || ad.title || "this advertisement";
}

function sortByUpdated(items: LibraryAd[]): LibraryAd[] {
  return items.sort((a, b) => new Date(b.ad.updated_at).getTime() - new Date(a.ad.updated_at).getTime());
}

export default function AdvertisementsPage() {
  const [items, setItems] = useState<LibraryAd[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ adId: string; action: Exclude<AdBusyAction, null> } | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (silent = false): Promise<void> => {
    if (!silent) setLoading(true);
    try {
      const projectList = await api.listProjects();
      const withAds = projectList.filter((project) => project.ad_count > 0);
      const details = await Promise.allSettled(withAds.map((project) => api.getProject(project.id)));
      const next: LibraryAd[] = [];
      let failures = 0;
      details.forEach((result) => {
        if (result.status === "rejected") {
          failures += 1;
          return;
        }
        const detail = result.value;
        const businessName = detail.profile?.business_name || detail.business_name || null;
        detail.ads.forEach((ad) => {
          next.push({
            ad,
            projectId: detail.id,
            projectName: detail.name,
            businessName,
          });
        });
      });
      setItems(sortByUpdated(next));
      setLoadError(
        failures > 0
          ? `Some project ads couldn't be loaded${failures === 1 ? "" : " (a few projects were unavailable)"}. Try refreshing.`
          : null,
      );
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "We couldn't load your advertisements. Please try again.",
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hasActive = useMemo(() => (items ?? []).some((item) => isAdInProgress(item.ad.status)), [items]);

  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      void load(true);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [hasActive, load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const replaceAd = (updated: Ad) => {
    setItems((current) =>
      current?.map((item) => (item.ad.id === updated.id ? { ...item, ad: updated } : item)) ?? current,
    );
  };

  const handleSave = async (ad: Ad) => {
    setBusy({ adId: ad.id, action: "save" });
    setActionError(null);
    try {
      const updated = await api.saveAd(ad.id, !ad.is_saved);
      replaceAd(updated);
      setNotice(updated.is_saved ? "Saved to Favorites." : "Removed from Favorites.");
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't update that saved ad. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handleRegenerate = async (ad: Ad) => {
    const confirmed = window.confirm(
      `Create a new background for this ad?\n\nWe'll use the same copy and settings. Your current design is saved as a version you can restore later.`,
    );
    if (!confirmed) return;
    setBusy({ adId: ad.id, action: "regenerate" });
    setActionError(null);
    try {
      const updated = await api.regenerateAd(ad.id);
      replaceAd(updated);
      setNotice("A new background is being created.");
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't create a new background. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (ad: Ad) => {
    const confirmed = window.confirm(
      `Move this ad to Trash?\n\n"${adTitle(ad)}" and its design will move to Trash. You can restore it later, or delete it permanently from Trash.`,
    );
    if (!confirmed) return;
    setBusy({ adId: ad.id, action: "delete" });
    setActionError(null);
    try {
      await api.deleteAd(ad.id);
      setItems((current) => current?.filter((item) => item.ad.id !== ad.id) ?? current);
      setNotice("Ad moved to Trash. You can restore it from Trash anytime.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "We couldn't move that ad to Trash. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const counts = useMemo(() => {
    const list = items ?? [];
    return {
      all: list.length,
      ready: list.filter((item) => item.ad.status === "completed").length,
      progress: list.filter((item) => isAdInProgress(item.ad.status)).length,
      failed: list.filter((item) => item.ad.status === "failed").length,
      saved: list.filter((item) => item.ad.is_saved).length,
    } as Record<FilterKey, number>;
  }, [items]);

  const filtered = useMemo(() => {
    let list = items ?? [];
    if (filter === "ready") list = list.filter((item) => item.ad.status === "completed");
    else if (filter === "progress") list = list.filter((item) => isAdInProgress(item.ad.status));
    else if (filter === "failed") list = list.filter((item) => item.ad.status === "failed");
    else if (filter === "saved") list = list.filter((item) => item.ad.is_saved);
    const needle = query.trim().toLowerCase();
    if (needle) {
      list = list.filter((item) => {
        const haystack = [
          item.ad.copy.headline,
          item.ad.copy.secondary_headline,
          item.ad.copy.description,
          item.ad.title,
          item.ad.ad_type,
          item.ad.platform,
          item.projectName,
          item.businessName || "",
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(needle);
      });
    }
    return list;
  }, [items, filter, query]);

  const hasAnyFilters = filter !== "all" || query.trim().length > 0;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
              <Images className="h-3.5 w-3.5" aria-hidden="true" />
              Workspace
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              My Advertisements
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Every ad across all your business profiles in one library. Save the keepers, create a new background,
              edit the design or move ads you no longer need to Trash.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => void handleManualRefresh()}
              loading={refreshing}
              leftIcon={refreshing ? undefined : RefreshCw}
            >
              Refresh
            </Button>
            <Link href="/create" className={buttonClass("primary", "md")}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create New Ad
            </Link>
          </div>
        </div>

        {notice ? (
          <Alert
            tone="success"
            title={notice}
            action={
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="rounded-lg p-1.5 text-emerald-700/70 transition hover:bg-emerald-100 hover:text-emerald-900"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            }
          />
        ) : null}

        {actionError ? (
          <Alert
            tone="error"
            title="That action didn't go through"
            action={
              <Button variant="secondary" size="sm" onClick={() => setActionError(null)}>
                Dismiss
              </Button>
            }
          >
            {actionError}
          </Alert>
        ) : null}

        {loadError && items ? (
          <Alert
            tone="warning"
            title="Some ads may be missing"
            action={
              <Button variant="secondary" size="sm" onClick={() => void handleManualRefresh()}>
                Try again
              </Button>
            }
          >
            {loadError}
          </Alert>
        ) : null}

        {loading && !items ? (
          <div className="space-y-5">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
                  <Skeleton className="aspect-[4/3] w-full" />
                  <Skeleton className="mt-4 h-5 w-3/4" />
                  <Skeleton className="mt-2 h-4 w-1/2" />
                  <Skeleton className="mt-4 h-9 w-full rounded-xl" />
                </div>
              ))}
            </div>
          </div>
        ) : loadError && !items ? (
          <Alert
            tone="error"
            title="We couldn't load your advertisements"
            action={
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            {loadError}
          </Alert>
        ) : !items || items.length === 0 ? (
          <EmptyState
            icon={Images}
            title="No advertisements yet"
            description="Create a business profile and generate your first ad. Everything you make will appear here across every project."
            action={
              <Link href="/create" className={buttonClass("primary", "md")}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create your first ad
              </Link>
            }
            className="bg-white py-16"
          />
        ) : (
          <>
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter advertisements">
                {FILTERS.map((item) => {
                  const active = filter === item.key;
                  const count = counts[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(item.key)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition",
                        active
                          ? "bg-ink text-white shadow-sm"
                          : "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
                      )}
                    >
                      {item.label}
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="relative sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search ads…"
                  aria-label="Search advertisements"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
                />
              </div>
            </div>

            {hasActive ? (
              <p className="flex items-center gap-2 text-xs font-medium text-brand-700">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Ads are being created right now — this page updates on its own.
              </p>
            ) : null}

            {filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title="No ads match these filters"
                description="Try a different search term or filter to find what you're looking for."
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setFilter("all");
                      setQuery("");
                    }}
                  >
                    Clear filters
                  </Button>
                }
                className="bg-white py-14"
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {filtered.map((item) => (
                  <AdResultCard
                    key={item.ad.id}
                    ad={item.ad}
                    busyAction={busy?.adId === item.ad.id ? busy.action : null}
                    anyBusy={busy?.adId === item.ad.id}
                    showCompare={false}
                    projectLabel={item.businessName || item.projectName}
                    projectHref={`/projects/${item.projectId}`}
                    onSave={() => void handleSave(item.ad)}
                    onRegenerate={() => void handleRegenerate(item.ad)}
                    onDelete={() => void handleDelete(item.ad)}
                  />
                ))}
              </div>
            )}

            {filtered.length > 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Showing {filtered.length} of {counts.all} {counts.all === 1 ? "advertisement" : "advertisements"}. Ads
                in Trash are not included here.
              </p>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}

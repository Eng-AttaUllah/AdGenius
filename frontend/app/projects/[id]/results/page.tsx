"use client";

import {
  ArrowLeft,
  Download,
  GitCompareArrows,
  Images,
  Pencil,
  RefreshCw,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { AdResultCard, type AdBusyAction } from "@/components/results/ad-result-card";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Modal,
  ProgressBar,
  Skeleton,
  buttonClass,
} from "@/components/ui";
import { WorkflowSteps } from "@/components/workflow-steps";
import { asString, cn, isAdInProgress, pluralize, projectStatusMeta } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { Ad, ProjectDetail } from "@/types";

type FilterKey = "all" | "ready" | "progress" | "failed";

export default function ResultsPage() {
  const params = useParams();
  const projectId = typeof params?.id === "string" ? params.id : "";

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionErrorAdId, setActionErrorAdId] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ adId: string; action: Exclude<AdBusyAction, null> } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!projectId) return;
      if (!silent) setLoading(true);
      try {
        const detail = await api.getProject(projectId);
        setProject(detail);
        setLoadError(null);
      } catch (err) {
        if (!silent) {
          setLoadError(err instanceof ApiError ? err : new ApiError("We could not load these results. Please try again.", "ERROR", 0));
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const ads = project?.ads ?? [];
  const hasActive = ads.some((ad) => isAdInProgress(ad.status));
  const shouldPoll = hasActive || project?.status === "generating";

  /* Live polling while any visual is queued, generating or composing. */
  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => {
      load(true);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [shouldPoll, load]);

  /* Drop compare selections that are no longer completed advertisements. */
  useEffect(() => {
    if (!project) return;
    const available = new Set(project.ads.filter((ad) => ad.status === "completed").map((ad) => ad.id));
    setCompareIds((previous) => {
      const next = previous.filter((id) => available.has(id));
      return next.length === previous.length ? previous : next;
    });
  }, [project]);

  /* Auto-dismiss transient notices. */
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const completed = useMemo(() => ads.filter((ad) => ad.status === "completed"), [ads]);
  const inProgress = useMemo(() => ads.filter((ad) => isAdInProgress(ad.status)), [ads]);
  const failed = useMemo(() => ads.filter((ad) => ad.status === "failed"), [ads]);

  const filteredAds = useMemo(() => {
    if (filter === "ready") return completed;
    if (filter === "progress") return inProgress;
    if (filter === "failed") return failed;
    return ads;
  }, [ads, completed, inProgress, failed, filter]);

  const selectedForCompare = useMemo(
    () =>
      compareIds
        .map((id) => ads.find((ad) => ad.id === id && ad.status === "completed"))
        .filter((ad): ad is Ad => Boolean(ad)),
    [ads, compareIds],
  );

  const overallProgress =
    ads.length === 0
      ? 0
      : Math.round(
          ads.reduce((sum, ad) => sum + (ad.status === "completed" ? 100 : ad.status === "failed" ? 100 : ad.progress), 0) /
            ads.length,
        );

  const updateAdInState = (updated: Ad) => {
    setProject((current) =>
      current ? { ...current, ads: current.ads.map((ad) => (ad.id === updated.id ? updated : ad)) } : current,
    );
  };

  const handleSave = async (ad: Ad) => {
    setBusy({ adId: ad.id, action: "save" });
    setActionError(null);
    setActionErrorAdId(null);
    try {
      const updated = await api.saveAd(ad.id, !ad.is_saved);
      updateAdInState(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "We couldn't update the saved state. Please try again.");
      setActionErrorAdId(ad.id);
    } finally {
      setBusy(null);
    }
  };

  const handleRegenerate = async (ad: Ad) => {
    const confirmed = window.confirm(
      `Regenerate this advertisement?\n\nA new AI background will be created with the same copy and settings, and the current design is saved as a restorable version.`,
    );
    if (!confirmed) return;
    setBusy({ adId: ad.id, action: "regenerate" });
    setActionError(null);
    setActionErrorAdId(null);
    try {
      const updated = await api.regenerateAd(ad.id);
      setCompareIds((previous) => previous.filter((id) => id !== ad.id));
      setProject((current) =>
        current
          ? {
              ...current,
              status: "generating",
              ads: current.ads.map((item) => (item.id === updated.id ? updated : item)),
            }
          : current,
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "We couldn't start regeneration. Please try again.");
      setActionErrorAdId(ad.id);
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (ad: Ad) => {
    const confirmed = window.confirm(
      `Delete this advertisement?\n\n"${ad.copy.headline || ad.title}" and its design, background and versions will be permanently removed.`,
    );
    if (!confirmed) return;
    setBusy({ adId: ad.id, action: "delete" });
    setActionError(null);
    setActionErrorAdId(null);
    setCompareIds((previous) => previous.filter((id) => id !== ad.id));
    try {
      await api.deleteAd(ad.id);
      setProject((current) =>
        current
          ? {
              ...current,
              ads: current.ads.filter((item) => item.id !== ad.id),
              ad_count: Math.max(0, current.ad_count - 1),
              completed_ads: Math.max(0, current.completed_ads - (ad.status === "completed" ? 1 : 0)),
            }
          : current,
      );
      await load(true);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "We couldn't delete this advertisement. Please try again.");
      setActionErrorAdId(ad.id);
    } finally {
      setBusy(null);
    }
  };

  const toggleCompare = (adId: string) => {
    if (compareIds.includes(adId)) {
      setCompareIds(compareIds.filter((id) => id !== adId));
      return;
    }
    if (compareIds.length >= 3) {
      setNotice("You can compare up to 3 advertisements at a time.");
      return;
    }
    setCompareIds([...compareIds, adId]);
  };

  const openCompare = () => {
    if (selectedForCompare.length < 2) {
      setNotice("Select at least 2 completed advertisements to compare them.");
      return;
    }
    setCompareOpen(true);
  };

  /* ----------------------------- Loading ----------------------------- */
  if (loading && !project) {
    return (
      <AppShell>
        <div className="space-y-7">
          <Skeleton className="h-8 w-56" />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-10 w-72 max-w-full" />
              <Skeleton className="h-4 w-56" />
            </div>
            <Skeleton className="h-11 w-44 rounded-xl" />
          </div>
          <Skeleton className="h-16 w-full rounded-2xl" />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
                <Skeleton className="aspect-[4/3] w-full rounded-none" />
                <div className="space-y-3 p-5">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="mt-4 h-10 w-full rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  /* ---------------------------- Load error --------------------------- */
  if (loadError || !project) {
    const notFound = loadError?.code === "NOT_FOUND" || loadError?.status === 404;
    return (
      <AppShell>
        <div className="mx-auto max-w-xl py-10">
          <EmptyState
            icon={notFound ? Images : RefreshCw}
            title={notFound ? "Project not found" : "We couldn't load these results"}
            description={
              notFound
                ? "This project may have been deleted, or the link is incorrect."
                : loadError?.message || "Something went wrong while loading your advertisements."
            }
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                {!notFound ? (
                  <Button variant="secondary" onClick={() => load()} leftIcon={RefreshCw}>
                    Try again
                  </Button>
                ) : null}
                <Link href="/projects" className={buttonClass("primary", "md")}>
                  Back to projects
                </Link>
              </div>
            }
            className="bg-white"
          />
        </div>
      </AppShell>
    );
  }

  const status = projectStatusMeta(project.status);
  const filters: { key: FilterKey; label: string; count: number }[] = [
    { key: "all", label: "All", count: ads.length },
    { key: "ready", label: "Ready", count: completed.length },
    { key: "progress", label: "Generating", count: inProgress.length },
    { key: "failed", label: "Failed", count: failed.length },
  ];

  return (
    <AppShell>
      <div className="space-y-7">
        {/* Top navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/projects/${project.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to business profile
          </Link>
          <WorkflowSteps current={3} />
        </div>

        {/* Header */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Advertisement Results</p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Your advertisements
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              {project.profile ? (
                <>
                  Designed for <span className="font-semibold text-slate-800">{project.profile.business_name}</span>.
                </>
              ) : null}{" "}
              Preview each variation, download it, refine it in the editor, or generate a fresh visual.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
              {ads.length > 0 ? (
                <>
                  <Badge tone="green">{completed.length} ready</Badge>
                  {inProgress.length > 0 ? <Badge tone="amber">{inProgress.length} generating</Badge> : null}
                  {failed.length > 0 ? <Badge tone="red">{failed.length} failed</Badge> : null}
                </>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={handleManualRefresh}
              loading={refreshing}
              leftIcon={refreshing ? undefined : RefreshCw}
            >
              Refresh
            </Button>
            <Link href={`/projects/${project.id}/generate`} className={buttonClass("primary", "md")}>
              <Wand2 className="h-4.5 w-4.5" aria-hidden="true" />
              Generate more
            </Link>
          </div>
        </div>

        {/* Live generation status */}
        {hasActive ? (
          <Alert tone="info">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span
                  className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sky-200 border-t-sky-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-sky-900">
                    Generating {inProgress.length} of {pluralize(ads.length, "advertisement")}…
                  </p>
                  <p className="mt-0.5 text-[13px] text-sky-800/80">
                    AI backgrounds are being created and composed with your copy. This page updates automatically —
                    keep it open.
                  </p>
                </div>
              </div>
              <div className="w-full shrink-0 sm:w-44">
                <ProgressBar value={overallProgress} className="bg-sky-200/70" />
                <p className="mt-1.5 text-right text-xs font-semibold tabular-nums text-sky-800">{overallProgress}%</p>
              </div>
            </div>
          </Alert>
        ) : null}

        {project.error && !hasActive ? (
          <Alert tone="warning" title="Some advertisements need attention">
            {project.error}
          </Alert>
        ) : null}

        {actionError ? (
          <Alert
            tone="error"
            title="Action failed"
            action={
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setActionErrorAdId(null);
                }}
                className="text-xs font-semibold underline underline-offset-2"
              >
                Dismiss
              </button>
            }
          >
            {actionError}
          </Alert>
        ) : null}

        {/* Empty project states */}
        {ads.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title={project.profile ? "No advertisements yet" : "This project needs a business profile first"}
            description={
              project.profile
                ? "Your profile and strategy are ready. Choose an ad type, format and style, and AdGenius will write the copy and design each variation."
                : "Create a business profile from a website URL or manual details, then come back to generate advertisements."
            }
            action={
              project.profile ? (
                <Link href={`/projects/${project.id}/generate`} className={buttonClass("primary", "md")}>
                  <Wand2 className="h-4.5 w-4.5" aria-hidden="true" />
                  Create Advertisements
                </Link>
              ) : (
                <Link href="/create" className={buttonClass("primary", "md")}>
                  <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                  Create a business profile
                </Link>
              )
            }
            className="bg-white py-16"
          />
        ) : (
          <>
            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
                role="group"
                aria-label="Filter advertisements by status"
              >
                {filters.map((item) => {
                  const active = filter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setFilter(item.key)}
                      aria-pressed={active}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-all",
                        active
                          ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80"
                          : "text-slate-500 hover:text-slate-800",
                      )}
                    >
                      {item.label}
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          active ? "bg-brand-50 text-brand-700" : "bg-slate-200/70 text-slate-500",
                        )}
                      >
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500">
                Showing {filteredAds.length} of {pluralize(ads.length, "advertisement")} · Select up to 3 to compare
              </p>
            </div>

            {filteredAds.length === 0 ? (
              <EmptyState
                icon={Images}
                title={`No ${filter === "ready" ? "ready" : filter === "progress" ? "generating" : "failed"} advertisements`}
                description={
                  filter === "failed"
                    ? "Good news — every variation has either completed or is still generating."
                    : "Try a different filter to see your other advertisements."
                }
                action={
                  <Button variant="secondary" size="sm" onClick={() => setFilter("all")}>
                    Show all
                  </Button>
                }
                className="bg-white"
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredAds.map((ad) => {
                  const adBusy = busy?.adId === ad.id ? busy.action : null;
                  const anyBusy = busy?.adId === ad.id;
                  const compareChecked = compareIds.includes(ad.id);
                  return (
                    <AdResultCard
                      key={ad.id}
                      ad={ad}
                      busyAction={adBusy}
                      anyBusy={anyBusy}
                      compareChecked={compareChecked}
                      compareDisabled={compareIds.length >= 3 && !compareChecked}
                      onToggleCompare={() => toggleCompare(ad.id)}
                      onSave={() => handleSave(ad)}
                      onRegenerate={() => handleRegenerate(ad)}
                      onDelete={() => handleDelete(ad)}
                    />
                  );
                })}
              </div>
            )}

            {actionErrorAdId && actionError ? (
              <p className="text-center text-xs text-rose-600">
                The advertisement above could not be updated. See the error message at the top of the page.
              </p>
            ) : null}
          </>
        )}
      </div>

      {/* Compare bar */}
      {selectedForCompare.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 lg:pl-64">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lift backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="flex -space-x-2" aria-hidden="true">
                {selectedForCompare.map((ad) => (
                  <span key={ad.id} className="h-9 w-9 overflow-hidden rounded-lg border-2 border-white bg-slate-100 shadow-sm">
                    {ad.image_url ? <img src={ad.image_url} alt="" className="h-full w-full object-cover" /> : null}
                  </span>
                ))}
              </div>
              <div className="leading-tight">
                <p className="text-sm font-semibold text-slate-900">
                  {selectedForCompare.length} {selectedForCompare.length === 1 ? "ad" : "ads"} selected
                </p>
                <p className="text-[11px] text-slate-500">
                  {selectedForCompare.length < 2 ? "Select one more to compare" : "Ready to compare side by side"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCompareIds([]);
                  setCompareOpen(false);
                }}
              >
                Clear
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={GitCompareArrows}
                onClick={openCompare}
                disabled={selectedForCompare.length < 2}
              >
                Compare
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Transient notice */}
      {notice ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:pl-64" role="status" aria-live="polite">
          <div className="pointer-events-auto w-full max-w-sm animate-fade-up">
            <Alert
              tone="info"
              action={
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="rounded-md p-1 text-sky-700 transition hover:bg-sky-100"
                  aria-label="Dismiss notification"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              }
            >
              {notice}
            </Alert>
          </div>
        </div>
      ) : null}

      {/* Compare modal */}
      <Modal
        open={compareOpen && selectedForCompare.length >= 2}
        onClose={() => setCompareOpen(false)}
        title="Compare advertisements"
        description={`Side-by-side view of ${selectedForCompare.length} variations from ${project.profile?.business_name || project.name}.`}
        maxWidth="max-w-6xl"
        footer={
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">Close a column to remove it, or open the editor to refine a design.</p>
            <Button variant="secondary" onClick={() => setCompareOpen(false)}>
              Close
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {selectedForCompare.map((ad, index) => (
            <div key={ad.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="relative flex aspect-[4/3] items-center justify-center border-b border-slate-100 bg-gradient-to-br from-slate-50 to-slate-200/60">
                {ad.image_url ? (
                  <img
                    src={ad.image_url}
                    alt={`Variation ${index + 1}: ${ad.copy.headline || ad.title}`}
                    className="max-h-full max-w-full object-contain p-2"
                  />
                ) : null}
                <span className="absolute left-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
                  Variation {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => toggleCompare(ad.id)}
                  className="absolute right-3 top-3 rounded-full bg-white/95 p-1.5 text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Remove variation ${index + 1} from comparison`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-500">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5">{ad.ad_type}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5">{ad.platform}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono">
                    {ad.width}×{ad.height}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold leading-snug text-slate-900">
                  {ad.copy.headline || ad.title}
                </h3>
                {ad.copy.secondary_headline ? (
                  <p className="mt-1 text-[13px] font-medium leading-snug text-slate-700">{ad.copy.secondary_headline}</p>
                ) : null}
                {ad.copy.description ? (
                  <p className="mt-2 text-[13px] leading-relaxed text-slate-600">{ad.copy.description}</p>
                ) : null}
                <dl className="mt-3.5 space-y-1.5 text-[13px]">
                  {ad.copy.cta ? (
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 text-slate-400">CTA</dt>
                      <dd className="font-semibold text-slate-800">{ad.copy.cta}</dd>
                    </div>
                  ) : null}
                  {ad.copy.tagline ? (
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 text-slate-400">Tagline</dt>
                      <dd className="italic text-slate-600">{ad.copy.tagline}</dd>
                    </div>
                  ) : null}
                  <div className="flex gap-2">
                    <dt className="w-16 shrink-0 text-slate-400">Style</dt>
                    <dd className="text-slate-700">{ad.visual_style}</dd>
                  </div>
                </dl>
                {ad.copy.caption ? (
                  <div className="mt-3.5 rounded-xl bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-600">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Caption</p>
                    {ad.copy.caption}
                    {ad.copy.hashtags?.length ? (
                      <p className="mt-1.5 font-medium text-brand-700">
                        {ad.copy.hashtags.map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)).join(" ")}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <div className="mt-auto flex items-center gap-2 pt-4">
                  <Link href={`/ads/${ad.id}/edit`} className={buttonClass("secondary", "sm", "flex-1")}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Open editor
                  </Link>
                  <a href={api.downloadUrl(ad.id, "png")} className={buttonClass("primary", "sm", "flex-1")}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    PNG
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </AppShell>
  );
}

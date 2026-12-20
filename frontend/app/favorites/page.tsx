"use client";

import { Bookmark, FolderKanban, Images, RefreshCw, Star, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { ProjectCard } from "@/components/projects/project-card";
import { AdResultCard, type AdBusyAction } from "@/components/results/ad-result-card";
import { Alert, Button, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { isAdInProgress } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { Ad, FavoriteAd, FavoritesResponse, ProjectSummary } from "@/types";

function adTitle(ad: Ad): string {
  return ad.copy.headline || ad.title || "this advertisement";
}

export default function FavoritesPage() {
  const [data, setData] = useState<FavoritesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [favoriteBusyId, setFavoriteBusyId] = useState<string | null>(null);
  const [adBusy, setAdBusy] = useState<{ adId: string; action: Exclude<AdBusyAction, null> } | null>(null);

  const load = useCallback(async (silent = false): Promise<void> => {
    if (!silent) setLoading(true);
    try {
      const response = await api.getFavorites();
      setData(response);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "We couldn't load your favorites. Please try again.",
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const hasActive = (data?.ads ?? []).some((item) => isAdInProgress(item.ad.status));

  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      void load(true);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [hasActive, load]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const handleToggleProject = async (project: ProjectSummary) => {
    setFavoriteBusyId(project.id);
    setActionError(null);
    try {
      const updated = await api.setProjectFavorite(project.id, !project.is_favorite);
      setData((current) =>
        current
          ? {
              ...current,
              projects: updated.is_favorite
                ? current.projects.some((item) => item.id === updated.id)
                  ? current.projects.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
                  : [updated, ...current.projects]
                : current.projects.filter((item) => item.id !== project.id),
            }
          : current,
      );
      if (!updated.is_favorite) setNotice(`Removed "${project.name}" from favorites.`);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't update that favorite. Please try again.",
      );
    } finally {
      setFavoriteBusyId(null);
    }
  };

  const updateFavoriteAd = (updated: Ad) => {
    setData((current) =>
      current
        ? {
            ...current,
            ads: updated.is_saved
              ? current.ads.map((item) => (item.ad.id === updated.id ? { ...item, ad: updated } : item))
              : current.ads.filter((item) => item.ad.id !== updated.id),
          }
        : current,
    );
  };

  const handleSave = async (item: FavoriteAd) => {
    setAdBusy({ adId: item.ad.id, action: "save" });
    setActionError(null);
    try {
      const updated = await api.saveAd(item.ad.id, !item.ad.is_saved);
      updateFavoriteAd(updated);
      if (!updated.is_saved) setNotice("Removed that ad from saved favorites.");
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't update that favorite. Please try again.",
      );
    } finally {
      setAdBusy(null);
    }
  };

  const handleRegenerate = async (item: FavoriteAd) => {
    const confirmed = window.confirm(
      `Create a new background for this ad?\n\nWe'll use the same copy and settings. Your current design is saved as a version you can restore later.`,
    );
    if (!confirmed) return;
    setAdBusy({ adId: item.ad.id, action: "regenerate" });
    setActionError(null);
    try {
      const updated = await api.regenerateAd(item.ad.id);
      updateFavoriteAd(updated);
      setNotice("A new background is being created.");
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't create a new background. Please try again.",
      );
    } finally {
      setAdBusy(null);
    }
  };

  const handleDeleteAd = async (item: FavoriteAd) => {
    const confirmed = window.confirm(
      `Move this ad to Trash?\n\n"${adTitle(item.ad)}" and its design will move to Trash. You can restore it later, or delete it permanently from Trash.`,
    );
    if (!confirmed) return;
    setAdBusy({ adId: item.ad.id, action: "delete" });
    setActionError(null);
    try {
      await api.deleteAd(item.ad.id);
      setData((current) =>
        current ? { ...current, ads: current.ads.filter((entry) => entry.ad.id !== item.ad.id) } : current,
      );
      setNotice("Ad moved to Trash. You can restore it from Trash anytime.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "We couldn't move that ad to Trash. Please try again.");
    } finally {
      setAdBusy(null);
    }
  };

  const projects = data?.projects ?? [];
  const ads = data?.ads ?? [];
  const total = projects.length + ads.length;

  return (
    <AppShell>
      <div className="space-y-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
              <Star className="h-3.5 w-3.5" aria-hidden="true" />
              Library
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Favorites
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              A quick shelf for the projects and advertisements you want close at hand. Star a project or bookmark an
              ad from anywhere, and it shows up here.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void handleManualRefresh()}
            loading={refreshing}
            leftIcon={refreshing ? undefined : RefreshCw}
            className="shrink-0 self-start lg:self-auto"
          >
            Refresh
          </Button>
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

        {loading && !data ? (
          <div className="space-y-7">
            <div>
              <Skeleton className="h-6 w-40" />
              <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-72 w-full rounded-2xl" />
                ))}
              </div>
            </div>
            <div>
              <Skeleton className="h-6 w-48" />
              <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-96 w-full rounded-2xl" />
                ))}
              </div>
            </div>
          </div>
        ) : loadError && !data ? (
          <Alert
            tone="error"
            title="We couldn't load your favorites"
            action={
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            {loadError}
          </Alert>
        ) : data && total === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="Nothing saved yet"
            description="Star the projects you use often and bookmark ads you love. They'll be collected here so you can find them fast."
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link href="/projects" className={buttonClass("primary", "md")}>
                  <FolderKanban className="h-4 w-4" aria-hidden="true" />
                  Browse projects
                </Link>
                <Link href="/advertisements" className={buttonClass("secondary", "md")}>
                  <Images className="h-4 w-4" aria-hidden="true" />
                  Browse advertisements
                </Link>
              </div>
            }
            className="bg-white py-16"
          />
        ) : data ? (
          <>
            {loadError ? (
              <Alert
                tone="warning"
                title="Some favorites couldn't be refreshed"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void handleManualRefresh()}>
                    Try again
                  </Button>
                }
              >
                {loadError}
              </Alert>
            ) : null}

            {hasActive ? (
              <p className="flex items-center gap-2 text-xs font-medium text-brand-700">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                A saved ad is being created right now — this page updates on its own.
              </p>
            ) : null}

            <section aria-labelledby="favorite-projects-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="favorite-projects-heading" className="font-display text-xl font-extrabold text-slate-900">
                    Favorite projects
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {projects.length === 0
                      ? "No projects starred yet."
                      : `${projects.length} ${projects.length === 1 ? "project" : "projects"} starred for quick access.`}
                  </p>
                </div>
                <Link
                  href="/projects"
                  className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                >
                  Manage projects
                </Link>
              </div>

              {projects.length === 0 ? (
                <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center">
                  <p className="text-sm text-slate-600">
                    Click the star on any project card to keep it here.
                  </p>
                  <Link href="/projects" className={buttonClass("secondary", "sm")}>
                    View projects
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {projects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      onToggleFavorite={(item) => void handleToggleProject(item)}
                      favoriteBusy={favoriteBusyId === project.id}
                    />
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="saved-ads-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 id="saved-ads-heading" className="font-display text-xl font-extrabold text-slate-900">
                    Saved advertisements
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {ads.length === 0
                      ? "No ads bookmarked yet."
                      : `${ads.length} saved ${ads.length === 1 ? "advertisement" : "advertisements"} ready to reuse or compare.`}
                  </p>
                </div>
                <Link
                  href="/advertisements"
                  className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                >
                  Browse all ads
                </Link>
              </div>

              {ads.length === 0 ? (
                <EmptyState
                  icon={Bookmark}
                  title="No saved ads yet"
                  description="Use the bookmark button on any finished ad to keep it here for later."
                  action={
                    <Link href="/advertisements" className={buttonClass("secondary", "md")}>
                      <Images className="h-4 w-4" aria-hidden="true" />
                      Browse advertisements
                    </Link>
                  }
                  className="bg-white py-12"
                />
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {ads.map((item) => (
                    <AdResultCard
                      key={item.ad.id}
                      ad={item.ad}
                      busyAction={adBusy?.adId === item.ad.id ? adBusy.action : null}
                      anyBusy={adBusy?.adId === item.ad.id}
                      showCompare={false}
                      projectLabel={item.business_name || item.project_name}
                      projectHref={`/projects/${item.project_id}`}
                      onSave={() => void handleSave(item)}
                      onRegenerate={() => void handleRegenerate(item)}
                      onDelete={() => void handleDeleteAd(item)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

"use client";

import { Clock, FolderKanban, Images, RefreshCw, RotateCcw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Alert, Button, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { formatDateTime, initialsFromName, pluralize, timeAgo } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { Ad, TrashedAd, TrashedProject, TrashResponse } from "@/types";

function adHeadline(ad: Ad): string {
  return ad.copy.headline || ad.title || "Untitled advertisement";
}

export default function TrashPage() {
  const [data, setData] = useState<TrashResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (silent = false): Promise<void> => {
    if (!silent) setLoading(true);
    try {
      const response = await api.getTrash();
      setData(response);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "We couldn't load Trash. Please try again.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const handleRestoreProject = async (project: TrashedProject) => {
    setBusy(`restore-project-${project.id}`);
    setActionError(null);
    try {
      await api.restoreProject(project.id);
      await load(true);
      setNotice(`Restored "${project.name}" to your workspace.`);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't restore that project. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteProject = async (project: TrashedProject) => {
    const confirmed = window.confirm(
      `Permanently delete "${project.name}"?\n\nThis removes the business profile, its plan, all ${pluralize(project.ad_count, "ad")} and their images forever. This can't be undone.`,
    );
    if (!confirmed) return;
    setBusy(`delete-project-${project.id}`);
    setActionError(null);
    try {
      await api.permanentlyDeleteProject(project.id);
      await load(true);
      setNotice(`Permanently deleted "${project.name}".`);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't permanently delete that project. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handleRestoreAd = async (item: TrashedAd) => {
    setBusy(`restore-ad-${item.ad.id}`);
    setActionError(null);
    try {
      await api.restoreAd(item.ad.id);
      await load(true);
      setNotice(`Restored "${adHeadline(item.ad)}".`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "We couldn't restore that ad. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteAd = async (item: TrashedAd) => {
    const confirmed = window.confirm(
      `Permanently delete this advertisement?\n\n"${adHeadline(item.ad)}" and its design and version history will be removed forever. This can't be undone.`,
    );
    if (!confirmed) return;
    setBusy(`delete-ad-${item.ad.id}`);
    setActionError(null);
    try {
      await api.permanentlyDeleteAd(item.ad.id);
      await load(true);
      setNotice("Advertisement permanently deleted.");
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't permanently delete that ad. Please try again.",
      );
    } finally {
      setBusy(null);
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
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Library
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Trash</h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Projects and ads you remove are kept here. Restore them to your workspace at any time, or delete them
              permanently when you&apos;re sure you no longer need them.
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
            <Skeleton className="h-16 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-72 w-full rounded-2xl" />
              ))}
            </div>
          </div>
        ) : loadError && !data ? (
          <Alert
            tone="error"
            title="We couldn't load Trash"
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
            icon={Trash2}
            title="Trash is empty"
            description="Nothing has been removed. If you move a project or ad to Trash later, it will wait here until you restore or permanently delete it."
            action={
              <Link href="/projects" className={buttonClass("secondary", "md")}>
                <FolderKanban className="h-4 w-4" aria-hidden="true" />
                Browse projects
              </Link>
            }
            className="bg-white py-16"
          />
        ) : data ? (
          <>
            <Alert tone="info" title="Nothing here disappears automatically">
              Items stay in Trash until you restore them or choose permanent deletion. Restoring a project brings back
              its profile, plan and active ads. Any ad you moved to Trash separately stays in Trash and becomes visible
              here again once its project is restored.
            </Alert>

            {loadError ? (
              <Alert
                tone="warning"
                title="Trash couldn't be refreshed"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void handleManualRefresh()}>
                    Try again
                  </Button>
                }
              >
                {loadError}
              </Alert>
            ) : null}

            {projects.length > 0 ? (
              <section aria-labelledby="trashed-projects-heading" className="space-y-4">
                <div>
                  <h2 id="trashed-projects-heading" className="font-display text-xl font-extrabold text-slate-900">
                    Projects in Trash
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {projects.length} {projects.length === 1 ? "project" : "projects"}. Restoring one brings back its
                    business profile and active ads.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {projects.map((project) => {
                    const restoreKey = `restore-project-${project.id}`;
                    const deleteKey = `delete-project-${project.id}`;
                    const restoring = busy === restoreKey;
                    const deleting = busy === deleteKey;
                    return (
                      <article
                        key={project.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card"
                      >
                        <div className="relative aspect-[16/9] overflow-hidden border-b border-slate-100 bg-slate-100">
                          {project.thumbnail_url ? (
                            <img
                              src={project.thumbnail_url}
                              alt={`Ad preview for ${project.name}`}
                              className="h-full w-full object-cover grayscale"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200">
                              <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/70 bg-white/80 font-display text-xl font-extrabold text-slate-500 shadow-sm">
                                {initialsFromName(project.business_name || project.name)}
                              </span>
                            </div>
                          )}
                          <span className="absolute left-3 top-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-rose-700 shadow-sm ring-1 ring-inset ring-rose-200 backdrop-blur">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                              In Trash
                            </span>
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="truncate font-display text-[17px] font-bold text-slate-900">
                                {project.name}
                              </h3>
                              <p className="mt-0.5 truncate text-sm text-slate-500">
                                {project.business_name || "No business profile"}
                                {project.category ? ` · ${project.category}` : ""}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                              <Images className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                              {pluralize(project.ad_count, "ad")} in project
                            </span>
                            <span
                              className="inline-flex items-center gap-1.5"
                              title={formatDateTime(project.deleted_at)}
                            >
                              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                              Moved {timeAgo(project.deleted_at)}
                            </span>
                          </div>

                          <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4">
                            <div className="grid grid-cols-2 gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void handleRestoreProject(project)}
                                loading={restoring}
                                disabled={Boolean(busy)}
                                leftIcon={restoring ? undefined : RotateCcw}
                                className="w-full"
                                aria-label={`Restore project ${project.name}`}
                              >
                                {restoring ? "Restoring…" : "Restore"}
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => void handleDeleteProject(project)}
                                loading={deleting}
                                disabled={Boolean(busy)}
                                leftIcon={deleting ? undefined : Trash2}
                                className="w-full"
                                aria-label={`Permanently delete project ${project.name}`}
                              >
                                {deleting ? "Deleting…" : "Delete forever"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {ads.length > 0 ? (
              <section aria-labelledby="trashed-ads-heading" className="space-y-4">
                <div>
                  <h2 id="trashed-ads-heading" className="font-display text-xl font-extrabold text-slate-900">
                    Advertisements in Trash
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {ads.length} {ads.length === 1 ? "advertisement" : "advertisements"}. Restoring returns each ad to
                    its project.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {ads.map((item) => {
                    const restoreKey = `restore-ad-${item.ad.id}`;
                    const deleteKey = `delete-ad-${item.ad.id}`;
                    const restoring = busy === restoreKey;
                    const deleting = busy === deleteKey;
                    const headline = adHeadline(item.ad);
                    return (
                      <article
                        key={item.ad.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden border-b border-slate-100 bg-slate-100">
                          {item.ad.image_url ? (
                            <img
                              src={item.ad.image_url}
                              alt={`Trashed ad preview: ${headline}`}
                              className="h-full w-full object-contain p-2 opacity-80 grayscale"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 px-6 text-center">
                              <Images className="h-8 w-8 text-slate-400" aria-hidden="true" />
                              <p className="mt-2 line-clamp-2 text-sm font-semibold text-slate-600">{headline}</p>
                            </div>
                          )}
                          <span className="absolute left-3 top-3">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-rose-700 shadow-sm ring-1 ring-inset ring-rose-200 backdrop-blur">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                              In Trash
                            </span>
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5">{item.ad.ad_type}</span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5">{item.ad.platform}</span>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono">
                              {item.ad.width}×{item.ad.height}
                            </span>
                          </div>

                          <h3 className="mt-3 font-display text-lg font-bold leading-snug text-slate-900">
                            {headline}
                          </h3>
                          <p className="mt-1 truncate text-[13px] text-slate-500">
                            {item.business_name || item.project_name}
                          </p>

                          <p
                            className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500"
                            title={formatDateTime(item.deleted_at)}
                          >
                            <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            Moved to Trash {timeAgo(item.deleted_at)}
                          </p>

                          <div className="mt-auto grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleRestoreAd(item)}
                              loading={restoring}
                              disabled={Boolean(busy)}
                              leftIcon={restoring ? undefined : RotateCcw}
                              className="w-full"
                              aria-label={`Restore ad ${headline}`}
                            >
                              {restoring ? "Restoring…" : "Restore"}
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => void handleDeleteAd(item)}
                              loading={deleting}
                              disabled={Boolean(busy)}
                              leftIcon={deleting ? undefined : Trash2}
                              className="w-full"
                              aria-label={`Permanently delete ad ${headline}`}
                            >
                              {deleting ? "Deleting…" : "Delete forever"}
                            </Button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

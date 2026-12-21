"use client";

import {
  ArrowRight,
  BadgeCheck,
  Cpu,
  Download,
  FolderKanban,
  Images,
  Megaphone,
  Plus,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { ProjectCard } from "@/components/projects/project-card";
import { Alert, Button, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { pluralize } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { Ad, HealthStatus, ProjectSummary } from "@/types";

type RecentAd = { ad: Ad; project: ProjectSummary };

const EMPTY_HEALTH_MESSAGE =
  "AI features aren't set up yet. Add OPENAI_API_KEY to your backend .env file and restart the server.";

export default function DashboardPage() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [recentAds, setRecentAds] = useState<RecentAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [favoriteBusyId, setFavoriteBusyId] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [projectList, healthResult] = await Promise.all([
        api.listProjects(),
        api.health().catch(() => null),
      ]);
      setProjects(projectList);
      setHealth(healthResult);

      // Pull details for the most recent projects to surface recent finished ads.
      const detailTargets = projectList
        .filter((project) => project.completed_ads > 0)
        .slice(0, 5);
      const details = await Promise.all(
        detailTargets.map((project) => api.getProject(project.id).catch(() => null)),
      );
      const ads: RecentAd[] = [];
      for (const detail of details) {
        if (!detail) continue;
        for (const ad of detail.ads) {
          if (ad.status === "completed" && ad.image_url) {
            ads.push({ ad, project: detail });
          }
        }
      }
      ads.sort((a, b) => (b.ad.updated_at || "").localeCompare(a.ad.updated_at || ""));
      setRecentAds(ads.slice(0, 4));
    } catch (err) {
      const apiError = err instanceof ApiError ? err : null;
      setError(apiError?.message || "We couldn't load your dashboard. Try again in a moment.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggleFavorite = async (project: ProjectSummary) => {
    setFavoriteBusyId(project.id);
    setActionError(null);
    try {
      const updated = await api.setProjectFavorite(project.id, !project.is_favorite);
      setProjects((current) =>
        current?.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)) ?? current,
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't update that favorite. Please try again.",
      );
    } finally {
      setFavoriteBusyId(null);
    }
  };

  const handleDelete = async (project: ProjectSummary) => {
    const confirmed = window.confirm(
      `Move "${project.name}" to Trash?\n\nYou can restore the project, its profile and active ads from Trash later. Any ad you moved to Trash separately stays in Trash until you restore it.`,
    );
    if (!confirmed) return;
    setDeletingId(project.id);
    setActionError(null);
    try {
      await api.deleteProject(project.id);
      setProjects((current) => current?.filter((item) => item.id !== project.id) ?? current);
      setRecentAds((current) => current.filter((item) => item.project.id !== project.id));
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "That project couldn't be moved to Trash. Please try again.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const totalProjects = projects?.length ?? 0;
  const totalAds = projects?.reduce((sum, project) => sum + project.ad_count, 0) ?? 0;
  const completedAds = projects?.reduce((sum, project) => sum + project.completed_ads, 0) ?? 0;
  const recentProjects = projects?.slice(0, 6) ?? [];

  const aiLabel = !health
    ? "Offline"
    : health.ai_configured
      ? "Connected"
      : "Key needed";
  const aiSub = !health
    ? "API not reachable"
    : health.ai_configured
      ? `${health.text_model} · ${health.image_model}`
      : "AI provider not configured";

  return (
    <AppShell>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Dashboard</p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Your ad studio
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Share a website or a few details about your business. We&apos;ll write a plan and some copy, design the
              ads, and you can tweak anything you like.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => load(true)}
              loading={refreshing}
              leftIcon={refreshing ? undefined : RefreshCw}
              aria-label="Refresh dashboard"
            >
              Refresh
            </Button>
            <Link href="/create" className={buttonClass("primary", "md")}>
              <Plus className="h-4.5 w-4.5" aria-hidden="true" />
              Create Ad
            </Link>
          </div>
        </div>

        {/* Notices */}
        {health && !health.ai_configured ? (
          <Alert tone="warning" title="Add an API key to get started">
            {health.message || EMPTY_HEALTH_MESSAGE} You can still look through saved projects and drafts.
          </Alert>
        ) : null}
      {!health && !loading && !error ? (
        <Alert
          tone="error"
          title="Can't reach the server"
          action={
            <Button variant="secondary" size="sm" onClick={() => load()}>
              Try again
            </Button>
          }
        >
          The dashboard loaded, but the API health check didn&apos;t respond. Check your connection and try again.
        </Alert>
      ) : null}
      {error ? (
        <Alert
          tone="error"
          title="Couldn't load your workspace"
          action={
            <Button variant="secondary" size="sm" onClick={() => load()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}
      {actionError ? (
        <Alert
          tone="error"
          title="That didn't work"
          action={
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs font-semibold underline underline-offset-2"
            >
              Dismiss
            </button>
          }
        >
          {actionError}
        </Alert>
      ) : null}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <Skeleton className="mt-4 h-8 w-20" />
              <Skeleton className="mt-2 h-3.5 w-28" />
            </div>
          ))
        ) : (
          <>
            <StatCard
              icon={FolderKanban}
              iconClass="bg-brand-50 text-brand-600"
              label="Projects"
              value={totalProjects}
              hint={totalProjects === 0 ? "Start your first one" : "One per business"}
            />
            <StatCard
              icon={Megaphone}
              iconClass="bg-violet-50 text-violet-600"
              label="Ads created"
              value={totalAds}
              hint="Across all projects"
            />
            <StatCard
              icon={BadgeCheck}
              iconClass="bg-emerald-50 text-emerald-600"
              label="Finished ads"
              value={completedAds}
              hint="Ready to download"
            />
            <StatCard
              icon={Cpu}
              iconClass={
                aiLabel === "Connected"
                  ? "bg-emerald-50 text-emerald-600"
                  : aiLabel === "Key needed"
                    ? "bg-amber-50 text-amber-600"
                    : "bg-rose-50 text-rose-600"
              }
              label="AI connection"
              value={aiLabel}
              valueClass="text-2xl"
              hint={aiSub}
              truncateHint
            />
          </>
        )}
      </div>

      {/* Recent ads */}
      {!loading && recentAds.length > 0 ? (
        <section aria-labelledby="recent-ads-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 id="recent-ads-heading" className="font-display text-xl font-bold text-slate-900">
                Recent ads
              </h2>
              <p className="mt-1 text-sm text-slate-500">Your latest finished designs, ready to download or tweak.</p>
            </div>
            <Link href="/projects" className={buttonClass("ghost", "sm")}>
              All projects
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {recentAds.map(({ ad, project }) => (
              <article
                key={ad.id}
                className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift"
              >
                <Link
                  href={`/ads/${ad.id}/edit`}
                  className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 to-slate-200/60"
                  aria-label={`Edit ad: ${ad.copy.headline || ad.title}`}
                >
                  {ad.image_url ? (
                    <img
                      src={ad.image_url}
                      alt={ad.copy.headline || ad.title}
                      className="max-h-full max-w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : null}
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">
                    {ad.ad_type}
                  </span>
                </Link>
                <div className="p-4">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">
                    {ad.copy.headline || ad.title}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500">{project.name}</p>
                  <div className="mt-3.5 flex items-center justify-between gap-2">
                    <Link
                      href={`/projects/${project.id}/results`}
                      className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                    >
                      View in project
                    </Link>
                    <div className="flex items-center gap-1">
                      <a
                        href={api.downloadUrl(ad.id, "png")}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        title="Download PNG"
                        aria-label={`Download ${ad.copy.headline || ad.title} as PNG`}
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <Link
                        href={`/ads/${ad.id}/edit`}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        title="Edit ad"
                        aria-label={`Edit ${ad.copy.headline || ad.title}`}
                      >
                        <Wand2 className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Projects */}
      <section aria-labelledby="projects-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 id="projects-heading" className="font-display text-xl font-bold text-slate-900">
              Your projects
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {loading
                ? "Loading your projects…"
                : totalProjects > 0
                  ? `${pluralize(totalProjects, "project")} in your workspace`
                  : "Every ad starts with a business profile."}
            </p>
          </div>
          {totalProjects > 6 ? (
            <Link href="/projects" className={buttonClass("ghost", "sm")}>
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                <div className="space-y-3 p-5">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-9 w-full rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : recentProjects.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Create your first ad"
            description="Share your website link or tell us about your business. We'll build your profile and plan, then design ads you can publish."
            action={
              <Link href="/create" className={buttonClass("primary", "md")}>
                <Plus className="h-4.5 w-4.5" aria-hidden="true" />
                Create Your First Ad
              </Link>
            }
            className="bg-white"
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {recentProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onDelete={handleDelete}
                deleting={deletingId === project.id}
                onToggleFavorite={handleToggleFavorite}
                favoriteBusy={favoriteBusyId === project.id}
              />
            ))}
          </div>
        )}
      </section>

      {/* Subtle footer help */}
      {!loading && health?.ai_configured ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-2">
            <Images className="h-4 w-4 text-brand-500" aria-hidden="true" />
            Tip: paste a website link and we&apos;ll pull out your brand colors, logo and a few key details.
          </span>
          <span className="text-xs text-slate-400">
            Models: {health.text_model} and {health.image_model}
          </span>
        </div>
      ) : null}
      </div>
    </AppShell>
  );
}

function StatCard({
  icon: Icon,
  iconClass,
  label,
  value,
  hint,
  valueClass,
  truncateHint = false,
}: {
  icon: typeof FolderKanban;
  iconClass: string;
  label: string;
  value: string | number;
  hint: string;
  valueClass?: string;
  truncateHint?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconClass}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p
        className={`mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 ${valueClass ?? ""}`}
      >
        {value}
      </p>
      <p className="mt-0.5 text-sm font-medium text-slate-600">{label}</p>
      <p className={`mt-1 text-xs text-slate-400 ${truncateHint ? "truncate" : ""}`} title={hint}>
        {hint}
      </p>
    </div>
  );
}

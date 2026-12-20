"use client";

import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Images,
  LayoutTemplate,
  Lightbulb,
  Mail,
  MousePointerClick,
  Palette,
  Pencil,
  PenLine,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trash2,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { ProfileEditor } from "@/components/project/profile-editor";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  Skeleton,
  buttonClass,
} from "@/components/ui";
import { WorkflowSteps } from "@/components/workflow-steps";
import { FONT_FAMILIES } from "@/lib/constants";
import {
  adStatusMeta,
  asString,
  asStringList,
  cn,
  formatDateTime,
  isAdInProgress,
  pluralize,
  projectStatusMeta,
  timeAgo,
} from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { Ad, AnalysisResponse, BusinessProfile, ProjectDetail, UpdateProfilePayload } from "@/types";

type AnalysisNotes = {
  source?: string;
  website_url?: string;
  pages: { url: string; title: string }[];
  notes: string[];
  used_playwright: boolean;
  meta_description: string;
};

function readAnalysisNotes(project: ProjectDetail): AnalysisNotes {
  const raw = (project.analysis_notes || {}) as Record<string, unknown>;
  const pagesRaw = Array.isArray(raw.pages) ? raw.pages : [];
  const pages: { url: string; title: string }[] = [];
  for (const page of pagesRaw) {
    if (page && typeof page === "object") {
      const item = page as Record<string, unknown>;
      const url = asString(item.url);
      if (url) pages.push({ url, title: asString(item.title) });
    }
  }
  return {
    source: asString(raw.source) || project.source,
    website_url: asString(raw.website_url) || project.website_url || "",
    pages,
    notes: asStringList(raw.notes),
    used_playwright: Boolean(raw.used_playwright),
    meta_description: asString(raw.meta_description),
  };
}

type BrandIdentity = {
  website: string;
  socials: [string, string][];
  emails: string[];
  phones: string[];
};

function readBrandIdentity(project: ProjectDetail, profile: BusinessProfile): BrandIdentity {
  const raw = (profile.brand_identity || {}) as Record<string, unknown>;
  const website = asString(raw.website) || project.website_url || "";
  const socials: [string, string][] = [];
  if (raw.social_links && typeof raw.social_links === "object") {
    for (const [platform, value] of Object.entries(raw.social_links as Record<string, unknown>)) {
      if (typeof value === "string" && value) socials.push([platform, value]);
    }
  }
  return {
    website,
    socials,
    emails: asStringList(raw.emails),
    phones: asStringList(raw.phones),
  };
}

export default function ProjectPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = typeof params?.id === "string" ? params.id : "";

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!projectId) return;
      if (!silent) setLoading(true);
      try {
        const detail = await api.getProject(projectId);
        setProject(detail);
        setError(null);
      } catch (err) {
        if (silent) return;
        setError(err instanceof ApiError ? err : new ApiError("We couldn't load this project. Please try again.", "ERROR", 0));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId],
  );

  useEffect(() => {
    load();
  }, [load]);

  // While any ad is generating, refresh quietly so counts and previews update.
  const generating = project?.status === "generating";
  useEffect(() => {
    if (!generating) return;
    const timer = window.setInterval(() => load(true), 2600);
    return () => window.clearInterval(timer);
  }, [generating, load]);

  const handleSaveProfile = async (fields: Omit<UpdateProfilePayload, "project_id">): Promise<AnalysisResponse> => {
    const response = await api.updateProfile({ project_id: projectId, ...fields });
    setProject((current) =>
      current
        ? {
            ...current,
            name: response.profile.business_name,
            business_name: response.profile.business_name,
            category: response.profile.category,
            profile: response.profile,
            updated_at: response.profile.updated_at,
          }
        : current,
    );
    return response;
  };

  const handleRefreshStrategy = async (): Promise<AnalysisResponse> => {
    const response = await api.regenerateStrategy(projectId);
    setProject((current) => (current ? { ...current, profile: response.profile } : current));
    return response;
  };

  const handleToggleFavorite = async () => {
    if (!project) return;
    setFavoriteBusy(true);
    setRefreshError(null);
    try {
      const updated = await api.setProjectFavorite(project.id, !project.is_favorite);
      setProject((current) => (current ? { ...current, ...updated } : current));
    } catch (err) {
      setRefreshError(
        err instanceof ApiError ? err.message : "We couldn't update that favorite. Please try again.",
      );
    } finally {
      setFavoriteBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!project) return;
    const confirmed = window.confirm(
      `Move "${project.name}" to Trash?\n\nYou can restore the project, its profile and active ads from Trash later. Any ad you moved to Trash separately stays in Trash until you restore it.`,
    );
    if (!confirmed) return;
    setDeleting(true);
    setRefreshError(null);
    try {
      await api.deleteProject(project.id);
      router.push("/projects");
    } catch (err) {
      setRefreshError(err instanceof ApiError ? err.message : "That project couldn't be moved to Trash.");
      setDeleting(false);
    }
  };

  /* ----------------------------- Loading ----------------------------- */
  if (loading && !project) {
    return (
      <AppShell>
        <div className="space-y-7">
          <Skeleton className="h-8 w-56" />
          <div className="space-y-3">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-10 w-80 max-w-full" />
            <Skeleton className="h-4 w-64" />
          </div>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.65fr]">
            <Skeleton className="h-[560px] w-full rounded-2xl" />
            <div className="space-y-6">
              <Skeleton className="h-80 w-full rounded-2xl" />
              <Skeleton className="h-56 w-full rounded-2xl" />
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  /* ---------------------------- Not found ---------------------------- */
  if (error || !project) {
    const notFound = error?.code === "NOT_FOUND" || error?.status === 404;
    return (
      <AppShell>
        <div className="mx-auto max-w-xl py-10">
          <EmptyState
            icon={notFound ? Globe : RefreshCw}
            title={notFound ? "Project not found" : "We couldn't load this project"}
            description={
              notFound
                ? "This project may have been deleted, or the link is incorrect."
                : error?.message || "Something went wrong while loading the project."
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

  /* ------------------------- Draft (no profile) ---------------------- */
  if (!project.profile) {
    return (
      <AppShell>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to projects
            </Link>
            <WorkflowSteps current={1} />
          </div>
          <div className="mx-auto max-w-xl py-8">
            <EmptyState
              icon={Sparkles}
              title="This project doesn't have a business profile yet"
              description={`“${project.name}” is a draft. Add a business profile through the website reader or the manual form, and your profile, plan and ads will show up here.`}
              action={
                <Link href="/create" className={buttonClass("primary", "md")}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Create a business profile
                </Link>
              }
              className="bg-white"
            />
          </div>
        </div>
      </AppShell>
    );
  }

  const profile = project.profile;
  const status = projectStatusMeta(project.status);
  const identity = readBrandIdentity(project, profile);
  const notes = readAnalysisNotes(project);
  const logoAsset = project.assets.find((asset) => asset.kind === "logo");
  const otherAssets = project.assets.filter((asset) => asset.kind !== "logo");

  return (
    <AppShell>
      <div className="space-y-7">
        {/* Top navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to projects
          </Link>
          <WorkflowSteps current={1} />
        </div>

        {/* Title */}
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">{profile.category}</Badge>
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
              <Badge tone="slate">{project.source === "url" ? "From website" : "Manual entry"}</Badge>
            </div>
            <h1 className="mt-3 break-words font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {profile.business_name}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-500">
              {identity.website ? (
                <a
                  href={identity.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:text-brand-800 hover:underline"
                >
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  {identity.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : null}
              <span title={formatDateTime(profile.updated_at)}>Profile updated {timeAgo(profile.updated_at)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="icon"
              onClick={handleToggleFavorite}
              loading={favoriteBusy}
              aria-label={project.is_favorite ? "Remove project from favorites" : "Add project to favorites"}
              aria-pressed={project.is_favorite}
              title={project.is_favorite ? "Remove from favorites" : "Add to favorites"}
              className={cn(
                "h-11 w-11",
                project.is_favorite && "border-amber-200 bg-amber-50 text-amber-600 hover:border-amber-300 hover:bg-amber-100",
              )}
            >
              {favoriteBusy ? null : (
                <Star className={cn("h-4.5 w-4.5", project.is_favorite && "fill-current")} aria-hidden="true" />
              )}
            </Button>
            <Link href={`/projects/${project.id}/generate`} className={buttonClass("primary", "md")}>
              <Wand2 className="h-4.5 w-4.5" aria-hidden="true" />
              Create Ads
            </Link>
            {project.ads.length > 0 ? (
              <Link href={`/projects/${project.id}/results`} className={buttonClass("secondary", "md")}>
                <Images className="h-4.5 w-4.5 text-brand-600" aria-hidden="true" />
                View ads
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
                  {project.completed_ads}/{project.ad_count}
                </span>
              </Link>
            ) : null}
          </div>
        </div>

        {refreshError ? (
          <Alert tone="error" title="That didn't work">
            {refreshError}
          </Alert>
        ) : null}

        {/* Main grid: explicit one-column minmax(0,1fr) track on mobile so long
            pills inside the profile editor cannot blow out the page width. */}
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
          <ProfileEditor profile={profile} onSave={handleSaveProfile} />

          <div className="min-w-0 space-y-6">
            <StrategyCard profile={profile} onRefresh={handleRefreshStrategy} />
            <BrandKitCard profile={profile} identity={identity} logo={logoAsset} assets={otherAssets} />
            <SourceNotesCard notes={notes} source={project.source} />
          </div>
        </div>

        {/* Ads in this project */}
        <section aria-labelledby="project-ads-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="project-ads-heading" className="font-display text-xl font-bold text-slate-900">
                Ads in this project
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {project.ads.length > 0
                  ? `${pluralize(project.ad_count, "ad")} · ${project.completed_ads} ready`
                  : "No ads yet for this business."}
              </p>
            </div>
            {project.ads.length > 0 ? (
              <Link href={`/projects/${project.id}/results`} className={buttonClass("ghost", "sm")}>
                View all ads
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          {project.ads.length === 0 ? (
            <Card className="relative overflow-hidden bg-ink p-7 text-white sm:p-9">
              <div className="absolute inset-0 bg-hero-glow opacity-80" aria-hidden="true" />
              <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-sky-200">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Next step
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">
                    Your profile is ready. Let&apos;s design your first ad.
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                    Pick an ad type, platform, style and size. We&apos;ll write a few copy options and build each
                    design with your colors, logo and images.
                  </p>
                </div>
                <Link href={`/projects/${project.id}/generate`} className={buttonClass("primary", "lg", "h-12 shrink-0 px-6 text-base")}>
                  <Wand2 className="h-5 w-5" aria-hidden="true" />
                  Create Ads
                </Link>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {project.ads.map((ad) => (
                <AdMiniCard key={ad.id} ad={ad} projectId={project.id} />
              ))}
            </div>
          )}
        </section>

        {/* Danger zone */}
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-slate-700">Move this project to Trash</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Moves the business profile, plan and {pluralize(project.ad_count, "active ad")} to Trash. You can restore
              them from Trash later.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={handleDelete} loading={deleting} leftIcon={deleting ? undefined : Trash2} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700">
            Move to Trash
          </Button>
        </div>
      </div>
    </AppShell>
  );
}

/* ------------------------------------------------------------------ */
/* Strategy card                                                       */
/* ------------------------------------------------------------------ */

function StrategyCard({
  profile,
  onRefresh,
}: {
  profile: BusinessProfile;
  onRefresh: () => Promise<AnalysisResponse>;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const strategy = (profile.strategy || {}) as Record<string, unknown>;
  const objective = asString(strategy.marketing_objective);
  const mainMessage = asString(strategy.main_message);
  const audience = asStringList(strategy.target_audience);
  const visualDirection = asString(strategy.visual_direction);
  const headlineDirection = asString(strategy.headline_direction);
  const ctaRecommendation = asString(strategy.cta_recommendation);
  const recommendedTypes = asStringList(strategy.recommended_ad_types);
  const rationale = asString(strategy.rationale);
  const hasStructured = Boolean(mainMessage || visualDirection || headlineDirection || ctaRecommendation || rationale);

  const handleRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      await onRefresh();
      setNotice({ tone: "success", message: "Your ad plan has been refreshed." });
    } catch (err) {
      const apiError = err instanceof ApiError ? err : null;
      const hint = apiError ? errorHint(apiError.code) : null;
      setNotice({
        tone: "error",
        message: `${apiError?.message || "We couldn't refresh your ad plan. Please try again."}${hint ? ` ${hint}` : ""}`,
      });
    } finally {
      setRefreshing(false);
    }
  };

  const reasons = [
    { icon: Palette, label: "Visual direction", value: visualDirection },
    { icon: PenLine, label: "Headline direction", value: headlineDirection },
    { icon: MousePointerClick, label: "Suggested call to action", value: ctaRecommendation },
  ].filter((item) => item.value);

  return (
    <Card as="section" className="relative overflow-hidden border-white/10 bg-ink p-6 text-white">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-30" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-600/30 blur-3xl"
        aria-hidden="true"
      />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-300 ring-1 ring-white/10">
              <Target className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">How we&apos;ll promote you</p>
              <h2 className="font-display text-lg font-bold">Your ad plan</h2>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            loading={refreshing}
            leftIcon={refreshing ? undefined : RefreshCw}
            aria-label="Refresh your ad plan"
            className="shrink-0 px-3"
          >
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>

        {notice ? (
          <Alert tone={notice.tone} className="mt-4">
            {notice.message}
          </Alert>
        ) : null}

        {!hasStructured ? (
          <div className="mt-6">
            <p className="text-sm leading-relaxed text-slate-300">
              {profile.suggested_advertising_strategy ||
                "No ad plan yet. Refresh to get one."}
            </p>
            <Button
              variant="primary"
              size="sm"
              className="mt-4"
              onClick={handleRefresh}
              loading={refreshing}
              leftIcon={refreshing ? undefined : Sparkles}
            >
              Create plan
            </Button>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {objective ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-400/10 px-3 py-1.5 text-xs font-semibold text-sky-200">
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                {objective}
              </div>
            ) : null}

            {mainMessage ? (
              <div className="border-l-2 border-sky-400 pl-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Main message</p>
                <p className="mt-1.5 font-display text-[19px] font-bold leading-snug text-white">{mainMessage}</p>
              </div>
            ) : null}

            {audience.length > 0 ? (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Target audience</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {audience.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-slate-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {reasons.length > 0 ? (
              <div className="space-y-3">
                {reasons.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
                      <p className="flex items-center gap-2 text-xs font-semibold text-sky-200">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.label}
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">{item.value}</p>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {recommendedTypes.length > 0 ? (
              <div>
                <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
                  Suggested ad types
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recommendedTypes.map((item) => (
                    <span
                      key={item}
                      className="rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-slate-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {rationale ? (
              <div className="flex gap-2.5 border-t border-white/10 pt-4">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Why this works</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-300">{rationale}</p>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Brand kit                                                           */
/* ------------------------------------------------------------------ */

function BrandKitCard({
  profile,
  identity,
  logo,
  assets,
}: {
  profile: BusinessProfile;
  identity: BrandIdentity;
  logo?: { id: string; url: string; original_name: string };
  assets: { id: string; kind: string; url: string; original_name: string }[];
}) {
  const colors = (profile.brand_colors || []).filter((color) => /^#[0-9a-fA-F]{6}$/.test(color));
  const fonts = (profile.brand_fonts || [])
    .map((value) => FONT_FAMILIES.find((font) => font.value === value))
    .filter((font): font is (typeof FONT_FAMILIES)[number] => Boolean(font));
  const hasContact = identity.website || identity.socials.length > 0 || identity.emails.length > 0 || identity.phones.length > 0;

  return (
    <Card as="section" className="p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <Palette className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Brand kit</h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
            Colors, fonts, logo and images we use when building your ads.
          </p>
          <Link
            href="/brand-kit"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
          >
            Manage all brand kits
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {colors.length > 0 ? (
        <div className="mt-5">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Palette</p>
          <div className="flex flex-wrap gap-2">
            {colors.map((color, index) => (
              <div
                key={`${color}-${index}`}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-1.5 pr-3 shadow-sm"
              >
                <span className="h-6 w-6 rounded-lg ring-1 ring-black/5" style={{ backgroundColor: color }} aria-hidden="true" />
                <span className="font-mono text-xs font-medium text-slate-600">{color.toUpperCase()}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Fonts</p>
        {fonts.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {fonts.map((font, index) => (
              <span
                key={font.value}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm"
              >
                <span className={font.value === "serif" ? "font-serif" : "font-sans"}>{font.label}</span>
                {index === 0 ? (
                  <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700">
                    Primary
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-[13px] leading-relaxed text-slate-500">
            No brand fonts saved yet. Ads use a font that matches the visual style until you choose one.
          </p>
        )}
      </div>

      <div className="mt-5">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Images</p>
        {logo || assets.length > 0 ? (
          <div className="grid grid-cols-3 gap-2.5">
            {logo ? (
              <div className="col-span-1">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:14px_14px] p-2">
                  <img src={logo.url} alt={`${profile.business_name} logo`} className="h-full w-full object-contain" loading="lazy" />
                </div>
                <p className="mt-1.5 truncate text-[11px] font-medium text-slate-500">Logo</p>
              </div>
            ) : null}
            {assets.map((asset) => (
              <div key={asset.id}>
                <div className="aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img src={asset.url} alt={asset.original_name} className="h-full w-full object-cover" loading="lazy" />
                </div>
                <p className="mt-1.5 truncate text-[11px] font-medium text-slate-500">
                  {asset.kind === "product" ? "Product" : "Business image"}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-[13px] leading-relaxed text-slate-500">
            No images uploaded yet. Ads will use generated backgrounds, your brand colors and fonts.
          </div>
        )}
      </div>

      {hasContact ? (
        <div className="mt-5 border-t border-slate-100 pt-5">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Website and contact details</p>
          <ul className="space-y-2 text-[13px]">
            {identity.website ? (
              <li className="flex items-center gap-2 text-slate-600">
                <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <a href={identity.website} target="_blank" rel="noopener noreferrer" className="truncate hover:text-brand-700 hover:underline">
                  {identity.website.replace(/^https?:\/\//, "")}
                </a>
              </li>
            ) : null}
            {identity.socials.map(([platform, url]) => (
              <li key={`${platform}-${url}`} className="flex items-center gap-2 text-slate-600">
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="w-20 shrink-0 capitalize text-slate-500">{platform}</span>
                <a href={url} target="_blank" rel="noopener noreferrer" className="truncate text-brand-700 hover:underline">
                  {url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                </a>
              </li>
            ))}
            {identity.emails.map((email) => (
              <li key={email} className="flex items-center gap-2 text-slate-600">
                <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <a href={`mailto:${email}`} className="truncate hover:text-brand-700 hover:underline">{email}</a>
              </li>
            ))}
            {identity.phones.map((phone) => (
              <li key={phone} className="flex items-center gap-2 text-slate-600">
                <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>{phone}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Source notes                                                        */
/* ------------------------------------------------------------------ */

function SourceNotesCard({ notes, source }: { notes: AnalysisNotes; source: string }) {
  if (notes.notes.length === 0 && notes.pages.length === 0) return null;
  return (
    <Card as="section" className="p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">What we found</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">
            {source === "url" ? "Pages we read and anything worth knowing about how the site responded." : "How this profile was created."}
          </p>
        </div>
      </div>

      {notes.pages.length > 0 ? (
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Pages read ({notes.pages.length})
          </p>
          <ul className="space-y-1.5">
            {notes.pages.map((page) => (
              <li key={page.url} className="flex items-start gap-2 text-[13px]">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" aria-hidden="true" />
                <div className="min-w-0">
                  <a href={page.url} target="_blank" rel="noopener noreferrer" className="block truncate font-medium text-slate-700 hover:text-brand-700 hover:underline">
                    {page.title || page.url}
                  </a>
                  <p className="truncate text-xs text-slate-400">{page.url}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {notes.notes.length > 0 ? (
        <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
          {notes.notes.map((note, index) => (
            <li key={index} className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-600">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
              {note}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Ad mini card                                                        */
/* ------------------------------------------------------------------ */

function AdMiniCard({ ad, projectId }: { ad: Ad; projectId: string }) {
  const status = adStatusMeta(ad.status);
  const inProgress = isAdInProgress(ad.status);
  const headline = ad.copy.headline || ad.title;
  const href = ad.status === "completed" ? `/ads/${ad.id}/edit` : `/projects/${projectId}/results`;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <Link href={href} className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 to-slate-200/60">
        {ad.status === "completed" && ad.image_url ? (
          <img
            src={ad.image_url}
            alt={headline}
            className="max-h-full max-w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-slate-50 to-slate-100 px-6 text-center">
            {inProgress ? (
              <>
                <Spinner size="lg" />
                <p className="text-xs font-medium text-slate-500">{ad.status_message || "Working on your ad…"}</p>
              </>
            ) : (
              <p className="text-xs font-medium text-rose-600">{ad.error || "Couldn't create this ad"}</p>
            )}
          </div>
        )}
        <span className="absolute left-3 top-3">
          <Badge tone={status.tone} dot className="bg-white/95 shadow-sm backdrop-blur">
            {status.label}
          </Badge>
        </span>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{headline}</p>
        <p className="mt-1.5 text-xs text-slate-500">
          {ad.ad_type} · {ad.platform} · {ad.width}×{ad.height}
        </p>
        {inProgress ? (
          <div className="mt-3">
            <ProgressBar value={ad.progress} />
            <p className="mt-1.5 text-[11px] text-slate-400">{ad.progress}% · updates automatically</p>
          </div>
        ) : null}
        <div className="mt-auto flex items-center gap-2 pt-4">
          {ad.status === "completed" ? (
            <>
              <Link href={`/ads/${ad.id}/edit`} className={buttonClass("secondary", "sm", "flex-1")}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit ad
              </Link>
              <a
                href={api.downloadUrl(ad.id, "png")}
                className={buttonClass("subtle", "sm", "px-3")}
                aria-label={`Download ${headline} as PNG`}
                title="Download PNG"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </a>
            </>
          ) : (
            <Link href={`/projects/${projectId}/results`} className={buttonClass("secondary", "sm", "flex-1")}>
              {ad.status === "failed" ? "Open results to try again" : "View progress"}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

function Spinner({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-block animate-spin rounded-full border-2 border-brand-200 border-t-brand-600",
        size === "lg" ? "h-7 w-7" : "h-4 w-4",
      )}
      aria-hidden="true"
    />
  );
}

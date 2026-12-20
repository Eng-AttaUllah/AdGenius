"use client";

import {
  ArrowRight,
  CheckCircle2,
  LayoutTemplate,
  Lightbulb,
  MousePointerClick,
  Palette,
  PenLine,
  RefreshCw,
  Sparkles,
  Target,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AppShell } from "@/components/app-shell";
import { StudioProjectSelect } from "@/components/studio/studio-project-select";
import { useStudioProject } from "@/components/studio/use-studio-project";
import { Alert, Button, Card, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { cn, formatDateTime } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";

function asString(value: unknown): string {
  if (Array.isArray(value)) return value.filter((item) => typeof item === "string").join(", ");
  return typeof value === "string" ? value.trim() : "";
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export default function MarketingStrategyPage() {
  const {
    projects,
    loadingList,
    listError,
    reloadList,
    projectId,
    setProjectId,
    project,
    loadingProject,
    projectError,
    refreshProject,
  } = useStudioProject();

  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    title: string;
    message: string;
    hint?: string | null;
  } | null>(null);

  const handleRefreshPlan = async () => {
    if (!project) return;
    setRefreshing(true);
    setNotice(null);
    try {
      await api.regenerateStrategy(project.id);
      const refreshed = await refreshProject();
      if (!refreshed) {
        setNotice({
          tone: "error",
          title: "Plan updated, but not reloaded",
          message: "The refreshed plan was saved, but this page couldn't load it. Use Try again to fetch the latest version.",
        });
        return;
      }
      setNotice({
        tone: "success",
        title: "Plan refreshed",
        message: "Your marketing plan has been refreshed from the latest profile details.",
      });
    } catch (err) {
      const apiError =
        err instanceof ApiError ? err : new ApiError("We couldn't refresh the marketing plan. Please try again.", "ERROR", 0);
      setNotice({
        tone: "error",
        title: "Couldn't refresh the plan",
        message: apiError.message,
        hint: errorHint(apiError.code),
      });
    } finally {
      setRefreshing(false);
    }
  };

  const profile = project?.profile || null;
  const strategy = (profile?.strategy || {}) as Record<string, unknown>;
  const objective = asString(strategy.marketing_objective);
  const mainMessage = asString(strategy.main_message);
  const visualDirection = asString(strategy.visual_direction);
  const headlineDirection = asString(strategy.headline_direction);
  const ctaRecommendation = asString(strategy.cta_recommendation);
  const rationale = asString(strategy.rationale);
  const strategyAudience = stringList(strategy.target_audience);
  const targetAudience = strategyAudience.length > 0 ? strategyAudience : profile?.target_audience || [];
  const recommendedTypes = stringList(strategy.recommended_ad_types);
  const longStrategy = profile?.suggested_advertising_strategy?.trim() || "";
  const hasPlan = Boolean(
    objective ||
      mainMessage ||
      visualDirection ||
      headlineDirection ||
      ctaRecommendation ||
      rationale ||
      strategyAudience.length > 0 ||
      recommendedTypes.length > 0 ||
      longStrategy,
  );

  return (
    <AppShell>
      <div className="space-y-7">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
            AI Studio
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Marketing Strategy
          </h1>
          <p className="mt-2.5 max-w-3xl text-[15px] leading-relaxed text-slate-600">
            The positioning, audience, visual direction and ad plan AdGenius built for each business. Keep it aligned
            with your profile, or refresh it whenever your offer changes.
          </p>
        </div>

        {loadingList && !projects ? (
          <div className="space-y-5">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-56 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <Skeleton className="h-48 w-full rounded-2xl" />
              <Skeleton className="h-48 w-full rounded-2xl" />
              <Skeleton className="h-48 w-full rounded-2xl" />
            </div>
          </div>
        ) : listError && !projects ? (
          <Alert
            tone="error"
            title="We couldn't load your business profiles"
            action={
              <Button variant="secondary" size="sm" onClick={reloadList}>
                Try again
              </Button>
            }
          >
            {listError}
          </Alert>
        ) : !projects || projects.length === 0 ? (
          <EmptyState
            icon={Lightbulb}
            title="No marketing plans yet"
            description="Create a business profile and AdGenius will put together a marketing objective, target audience, message and visual direction for it."
            action={
              <Link href="/create" className={buttonClass("primary", "md")}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Create a business profile
              </Link>
            }
            className="bg-white py-16"
          />
        ) : (
          <>
            <Card className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="w-full sm:max-w-md">
                  <StudioProjectSelect
                    projects={projects}
                    value={projectId}
                    onChange={(value) => {
                      setNotice(null);
                      setProjectId(value);
                    }}
                    disabled={refreshing}
                    hint="Plans are saved per business profile"
                    id="strategy-project"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => void handleRefreshPlan()}
                  loading={refreshing}
                  disabled={!project || loadingProject}
                  leftIcon={refreshing ? undefined : RefreshCw}
                  className="shrink-0"
                >
                  {refreshing ? "Refreshing plan…" : "Refresh plan"}
                </Button>
              </div>
            </Card>

            {projectError ? (
              <Alert
                tone="error"
                title="We couldn't load that business profile"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void refreshProject()}>
                    Try again
                  </Button>
                }
              >
                {projectError.message}
              </Alert>
            ) : null}

            {notice ? (
              <Alert
                tone={notice.tone === "success" ? "success" : "error"}
                title={notice.title}
                action={
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    className={cn(
                      "rounded-lg p-1",
                      notice.tone === "success"
                        ? "text-emerald-700/70 hover:bg-emerald-100 hover:text-emerald-900"
                        : "text-rose-700/70 hover:bg-rose-100 hover:text-rose-900",
                    )}
                    aria-label="Dismiss notification"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                }
              >
                <p>{notice.message}</p>
                {notice.hint ? <p className="mt-1.5 text-[13px] opacity-90">{notice.hint}</p> : null}
              </Alert>
            ) : null}

            {loadingProject && !project ? (
              <div className="space-y-5">
                <Skeleton className="h-56 w-full rounded-2xl" />
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                  <Skeleton className="h-52 w-full rounded-2xl" />
                  <Skeleton className="h-52 w-full rounded-2xl" />
                  <Skeleton className="h-52 w-full rounded-2xl" />
                </div>
              </div>
            ) : !profile ? (
              <Alert tone="warning" title="This project doesn't have a profile yet">
                Finish setting up the business profile and AdGenius can build a marketing plan for it.{" "}
                {project ? (
                  <Link href={`/projects/${project.id}`} className="font-semibold underline underline-offset-2">
                    Open project
                  </Link>
                ) : null}
              </Alert>
            ) : !hasPlan ? (
              <Card className="p-8 text-center sm:p-12">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Sparkles className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-xl font-extrabold text-slate-900">No plan saved yet</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                  Generate a plan for {profile.business_name} from its description, audience and brand details.
                </p>
                <Button
                  className="mt-5"
                  onClick={() => void handleRefreshPlan()}
                  loading={refreshing}
                  leftIcon={refreshing ? undefined : Sparkles}
                >
                  {refreshing ? "Building plan…" : "Build marketing plan"}
                </Button>
              </Card>
            ) : (
              <>
                <Card className="relative overflow-hidden border-0 bg-ink p-6 text-white shadow-glow sm:p-8">
                  <div
                    className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/25 blur-3xl"
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl"
                    aria-hidden="true"
                  />
                  <div className="relative">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
                        <Target className="h-3.5 w-3.5" aria-hidden="true" />
                        Positioning
                      </p>
                      <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-sky-200 ring-1 ring-inset ring-white/15">
                        {profile.business_name}
                      </span>
                    </div>
                    <h2 className="mt-4 max-w-3xl font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
                      {objective || "Marketing plan"}
                    </h2>
                    <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-slate-300">
                      {mainMessage ||
                        longStrategy ||
                        "Use this plan to keep your ads consistent across every platform and campaign."}
                    </p>
                    {rationale ? (
                      <div className="mt-5 max-w-3xl rounded-xl border border-white/10 bg-white/5 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">Why this works</p>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">{rationale}</p>
                      </div>
                    ) : null}
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <Link href={`/projects/${project?.id}/generate`} className={buttonClass("primary", "md")}>
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Create ads from this plan
                      </Link>
                      <Link
                        href={`/projects/${project?.id}`}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white transition hover:bg-white/10"
                      >
                        View business profile
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                    {profile.updated_at ? (
                      <p className="mt-4 text-[11px] text-slate-400">
                        Last updated {formatDateTime(profile.updated_at)}
                      </p>
                    ) : null}
                  </div>
                </Card>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
                  <Card className="p-6">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Users className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900">Target audience</h3>
                    </div>
                    {targetAudience.length > 0 ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {targetAudience.map((item, index) => (
                          <span
                            key={`${item}-${index}`}
                            className="rounded-full border border-brand-100 bg-brand-50/70 px-3 py-1.5 text-xs font-medium text-brand-800"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 text-sm leading-relaxed text-slate-500">
                        No specific audience saved yet. Add one in the{" "}
                        <Link href={`/projects/${project?.id}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                          business profile
                        </Link>
                        .
                      </p>
                    )}
                  </Card>

                  <Card className="p-6">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Palette className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900">Visual direction</h3>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-slate-600">
                      {visualDirection || "Your ads follow the visual style you pick at generation time."}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {(profile.brand_colors || []).slice(0, 6).map((color, index) => (
                        <span
                          key={`${color}-${index}`}
                          className="h-6 w-6 rounded-md border border-white shadow-sm ring-1 ring-slate-200"
                          style={{ backgroundColor: color }}
                          title={color}
                        />
                      ))}
                      {profile.brand_colors?.length ? (
                        <Link
                          href="/brand-kit"
                          className="ml-1 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                        >
                          Manage brand kit
                        </Link>
                      ) : null}
                    </div>
                  </Card>

                  <Card className="p-6">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <PenLine className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900">Headline direction</h3>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-slate-600">
                      {headlineDirection || "Write headlines that lead with your main message and audience."}
                    </p>
                  </Card>

                  <Card className="p-6">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <MousePointerClick className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900">Suggested call to action</h3>
                    </div>
                    {ctaRecommendation ? (
                      <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white">
                        {ctaRecommendation}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </div>
                    ) : (
                      <p className="mt-4 text-sm leading-relaxed text-slate-500">
                        Refresh the plan to get a recommended call to action.
                      </p>
                    )}
                  </Card>

                  <Card className="p-6">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <LayoutTemplate className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900">Recommended ad types</h3>
                    </div>
                    {recommendedTypes.length > 0 ? (
                      <ul className="mt-4 space-y-2.5">
                        {recommendedTypes.map((item, index) => (
                          <li key={`${item}-${index}`} className="flex items-start gap-2 text-sm text-slate-600">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-4 text-sm leading-relaxed text-slate-500">
                        Choose any ad type in Create Ads — your profile will still shape the copy and layout.
                      </p>
                    )}
                  </Card>

                  <Card className="p-6">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Lightbulb className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900">Quick tips</h3>
                    </div>
                    <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-600">
                      <li>Lead with one clear message instead of listing every service.</li>
                      <li>Match the call to action to your goal, such as booking, visiting or shopping.</li>
                      <li>Keep colors and fonts consistent across ads so people recognize your brand.</li>
                    </ul>
                  </Card>
                </div>

                {longStrategy ? (
                  <Card className="p-6 sm:p-8">
                    <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Full advertising strategy
                    </p>
                    <h2 className="mt-2 font-display text-xl font-bold text-slate-900">
                      How {profile.business_name} should show up in the market
                    </h2>
                    <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-600">{longStrategy}</p>
                  </Card>
                ) : null}
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

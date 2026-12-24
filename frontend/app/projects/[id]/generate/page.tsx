"use client";

import {
  ArrowLeft,
  BadgePercent,
  Briefcase,
  Building2,
  Check,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Minus,
  Package,
  PanelTop,
  PenLine,
  Plus,
  Ruler,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Select, Skeleton, buttonClass } from "@/components/ui";
import { WorkflowSteps } from "@/components/workflow-steps";
import {
  AD_FORMATS,
  AD_TYPES,
  CUSTOM_FORMAT_KEY,
  LANGUAGES,
  MARKETING_OBJECTIVES,
  PLATFORMS,
  VISUAL_STYLES,
  VISUAL_STYLE_META,
} from "@/lib/constants";
import {
  clearCopyHandoff,
  loadCopyHandoff,
  type CopyHandoff,
} from "@/lib/copy-handoff";
import { cn, formatDimensions, initialsFromName, validateDimensions } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { AdGeneratePayload, BusinessProfile, ProjectDetail } from "@/types";

const AD_TYPE_ICONS: Record<string, LucideIcon> = {
  "Promotional Poster": Megaphone,
  "Product Advertisement": Package,
  "Business Advertisement": Building2,
  "Social Media Advertisement": Share2,
  "Website Banner": PanelTop,
  "Sale Advertisement": BadgePercent,
  "Service Advertisement": Briefcase,
};

const AD_TYPE_HINTS: Record<string, string> = {
  "Promotional Poster": "Get the word out with one bold message.",
  "Product Advertisement": "Put one product front and center.",
  "Business Advertisement": "Introduce your business, its story and location.",
  "Social Media Advertisement": "Clear visuals for feeds and stories.",
  "Website Banner": "A wide banner for your homepage or promo bar.",
  "Sale Advertisement": "Promote an offer you have already confirmed.",
  "Service Advertisement": "Highlight a service and get more inquiries.",
};

function pickInitialStyle(profile: BusinessProfile): string {
  const raw = String(profile.strategy?.visual_direction || "").toLowerCase();
  for (const style of VISUAL_STYLES) {
    if (raw.includes(style.toLowerCase())) return style;
  }
  const category = profile.category || "";
  if (category === "Restaurant / Café" || category === "Beauty & Fashion") return "Modern";
  if (category === "Software / SaaS" || category === "Professional Services") return "Corporate";
  return "Modern";
}

function pickInitialAdType(profile: BusinessProfile): string {
  const recommended = profile.strategy?.recommended_ad_types;
  if (Array.isArray(recommended)) {
    for (const item of recommended) {
      if (typeof item === "string" && (AD_TYPES as readonly string[]).includes(item)) return item;
    }
  }
  return "Promotional Poster";
}

function pickInitialObjective(profile: BusinessProfile): string {
  const objective = String(profile.strategy?.marketing_objective || "");
  if ((MARKETING_OBJECTIVES as readonly string[]).includes(objective)) return objective;
  return "Brand awareness";
}

export default function GeneratePage() {
  const params = useParams();
  const router = useRouter();
  const projectId = typeof params?.id === "string" ? params.id : "";

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [copyHandoff, setCopyHandoff] = useState<CopyHandoff | null>(null);
  const [handoffReady, setHandoffReady] = useState(false);

  const [adType, setAdType] = useState("Promotional Poster");
  const [platform, setPlatform] = useState("Instagram");
  const [objective, setObjective] = useState("Brand awareness");
  const [audience, setAudience] = useState("");
  const [language, setLanguage] = useState("English");
  const [variations, setVariations] = useState(3);
  const [formatKey, setFormatKey] = useState("instagram_square");
  const [customWidth, setCustomWidth] = useState("1080");
  const [customHeight, setCustomHeight] = useState("1080");
  const [visualStyle, setVisualStyle] = useState("Modern");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const detail = await api.getProject(projectId);
      setProject(detail);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err : new ApiError("We couldn't load this project.", "ERROR", 0));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setCopyHandoff(loadCopyHandoff(projectId));
    setHandoffReady(true);
    setInitialized(false);
  }, [projectId]);

  useEffect(() => {
    if (!project?.profile || initialized || !handoffReady) return;
    const profile = project.profile;
    const context = copyHandoff?.context;
    setAdType(
      context?.ad_type && (AD_TYPES as readonly string[]).includes(context.ad_type)
        ? context.ad_type
        : pickInitialAdType(profile),
    );
    setObjective(
      context?.marketing_objective &&
        (MARKETING_OBJECTIVES as readonly string[]).includes(context.marketing_objective)
        ? context.marketing_objective
        : pickInitialObjective(profile),
    );
    setVisualStyle(
      context?.visual_style && (VISUAL_STYLES as readonly string[]).includes(context.visual_style)
        ? context.visual_style
        : pickInitialStyle(profile),
    );
    const strategyAudience = profile.strategy?.target_audience;
    const audienceList = Array.isArray(strategyAudience) && strategyAudience.length > 0
      ? strategyAudience.filter((item): item is string => typeof item === "string")
      : profile.target_audience;
    setAudience(context ? context.target_audience : audienceList.join(", "));
    setLanguage(
      context?.language && (LANGUAGES as readonly string[]).includes(context.language)
        ? context.language
        : "English",
    );
    const recommendedPlatform = project.ads[0]?.platform;
    if (context?.platform && (PLATFORMS as readonly string[]).includes(context.platform)) {
      setPlatform(context.platform);
    } else if (recommendedPlatform && (PLATFORMS as readonly string[]).includes(recommendedPlatform)) {
      setPlatform(recommendedPlatform);
    }
    setVariations(copyHandoff ? 1 : 3);
    setInitialized(true);
  }, [project, initialized, handoffReady, copyHandoff]);

  // If the project has in-progress ads, refresh briefly so the page stays truthful.
  const hasActiveAds = project?.ads.some((ad) => ["queued", "generating_background", "composing"].includes(ad.status));
  useEffect(() => {
    if (!hasActiveAds) return;
    const timer = window.setInterval(async () => {
      try {
        const detail = await api.getProject(projectId);
        setProject(detail);
      } catch {
        /* keep the last known state */
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasActiveAds, projectId]);

  const isCustom = formatKey === CUSTOM_FORMAT_KEY;
  const preset = AD_FORMATS.find((item) => item.key === formatKey);
  const width = isCustom ? Number(customWidth) : preset?.width ?? 1080;
  const height = isCustom ? Number(customHeight) : preset?.height ?? 1080;
  const dimensionError = isCustom ? validateDimensions(width, height) : null;

  const handleFormatSelect = (key: string) => {
    setFormatKey(key);
    if (key === CUSTOM_FORMAT_KEY) {
      // Seed custom inputs with the current valid dimensions.
      const current = AD_FORMATS.find((item) => item.key === formatKey);
      const seedWidth = current?.width ?? (Number(customWidth) || 1080);
      const seedHeight = current?.height ?? (Number(customHeight) || 1080);
      setCustomWidth(String(seedWidth));
      setCustomHeight(String(seedHeight));
    }
  };

  const usingSelectedCopy = Boolean(copyHandoff);

  const handleRemoveCopyHandoff = () => {
    clearCopyHandoff(projectId);
    setCopyHandoff(null);
    setVariations(3);
  };

  const handleGenerate = async (event: FormEvent) => {
    event.preventDefault();
    if (!project?.profile) return;
    setSubmitError(null);
    if (dimensionError) {
      setSubmitError(new ApiError(dimensionError, "VALIDATION_ERROR", 422));
      return;
    }
    const payload: AdGeneratePayload = {
      project_id: project.id,
      ad_type: adType,
      platform,
      width,
      height,
      visual_style: visualStyle,
      marketing_objective: objective,
      target_audience: audience.trim(),
      language,
      number_of_variations: usingSelectedCopy ? 1 : variations,
      copy_override: copyHandoff?.copy ?? null,
    };
    setSubmitting(true);
    try {
      await api.generateAds(payload);
      clearCopyHandoff(project.id);
      router.push(`/projects/${project.id}/results`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err : new ApiError("We couldn't start creating your ads. Please try again.", "ERROR", 0));
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-7">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-12 w-96 max-w-full" />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.65fr]">
            <div className="space-y-6">
              <Skeleton className="h-[420px] w-full rounded-2xl" />
              <Skeleton className="h-[460px] w-full rounded-2xl" />
            </div>
            <Skeleton className="h-[380px] w-full rounded-2xl" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (loadError || !project) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl py-10">
          <EmptyState
            icon={Wand2}
            title="We couldn't open this project"
            description={loadError?.message || "The project may have been removed."}
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button variant="secondary" onClick={load}>
                  Try again
                </Button>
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

  if (!project.profile) {
    return (
      <AppShell>
        <div className="mx-auto max-w-xl py-10">
          <EmptyState
            icon={Sparkles}
            title="Add your business information first"
            description="Ads are built from your business profile and plan. Create one, then come back here."
            action={
              <Link href="/create" className={buttonClass("primary", "md")}>
                Create a business profile
              </Link>
            }
            className="bg-white"
          />
        </div>
      </AppShell>
    );
  }

  const profile = project.profile;
  const colors = profile.brand_colors || [];
  const errorHintText = submitError ? errorHint(submitError.code) : null;

  return (
    <AppShell>
      <form onSubmit={handleGenerate} className="space-y-7" noValidate>
        {/* Top navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/projects/${project.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to business profile
          </Link>
          <WorkflowSteps current={2} />
        </div>

        {/* Header */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Create Ads</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Create your ads
          </h1>
          <p className="mt-2.5 max-w-3xl text-[15px] leading-relaxed text-slate-600">
            {usingSelectedCopy ? (
              <>
                Pick the size and visual style. We&apos;ll use your selected copywriter option as-is, then build the ad
                with its own generated background and layout using your brand kit.
              </>
            ) : (
              <>
                Pick the goal, size and visual style. We&apos;ll write {variations} different{" "}
                {variations === 1 ? "ad option" : "ad options"}, then build each with its own generated background and
                layout using your brand kit.
              </>
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone="blue">{profile.business_name}</Badge>
            <Badge tone="slate">{profile.category}</Badge>
            {project.ads.length > 0 ? (
              <Link
                href={`/projects/${project.id}/results`}
                className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
              >
                View existing {project.ads.length === 1 ? "ad" : "ads"} ({project.ads.length})
              </Link>
            ) : null}
          </div>
        </div>

        {submitError ? (
          <Alert tone="error" title="Couldn't start creating your ads">
            <p>{submitError.message}</p>
            {errorHintText ? <p className="mt-1.5 text-[13px] opacity-90">{errorHintText}</p> : null}
          </Alert>
        ) : null}

        {copyHandoff ? (
          <Card as="section" className="border-brand-200 bg-brand-50/40 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 ring-1 ring-brand-200">
                  <PenLine className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">
                    Selected from Copywriter
                  </p>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Using your selected copy
                  </h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-slate-600">
                    This copy will be used as-is for one ad instead of asking AI to write a new version.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleRemoveCopyHandoff}
                leftIcon={X}
                className="shrink-0"
              >
                Remove selected copy
              </Button>
            </div>

            <div className="mt-4 rounded-xl border border-brand-100 bg-white p-4 sm:p-5">
              <p className="font-display text-lg font-extrabold leading-snug text-slate-900">
                {copyHandoff.copy.headline}
              </p>
              {copyHandoff.copy.secondary_headline ? (
                <p className="mt-1 text-sm font-medium leading-snug text-slate-700">
                  {copyHandoff.copy.secondary_headline}
                </p>
              ) : null}
              {copyHandoff.copy.description ? (
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {copyHandoff.copy.description}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white">
                  {copyHandoff.copy.cta}
                </span>
                {copyHandoff.copy.tagline ? (
                  <span className="text-xs font-medium italic text-slate-500">
                    {copyHandoff.copy.tagline}
                  </span>
                ) : null}
              </div>
              {copyHandoff.copy.caption ? (
                <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                  {copyHandoff.copy.caption}
                </p>
              ) : null}
              {copyHandoff.copy.hashtags.length > 0 ? (
                <p className="mt-2 text-xs font-medium leading-relaxed text-brand-700">
                  {copyHandoff.copy.hashtags
                    .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`))
                    .join(" ")}
                </p>
              ) : null}
            </div>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
          <div className="min-w-0 space-y-6">
            {/* Campaign */}
            <Card as="section" className="p-6 sm:p-8">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Megaphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Step 1</p>
                  <h2 className="font-display text-lg font-bold text-slate-900">Ad details</h2>
                  <p className="mt-0.5 text-sm text-slate-500">What do you want to make, who is it for and where will it run?</p>
                </div>
              </div>

              <div className="mt-6">
                <p className="mb-2.5 text-sm font-medium text-slate-800">
                  Ad type<span className="ml-0.5 text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {AD_TYPES.map((type) => {
                    const Icon = AD_TYPE_ICONS[type] ?? Megaphone;
                    const active = adType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAdType(type)}
                        aria-pressed={active}
                        className={cn(
                          "group relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                          active
                            ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                            active ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500 group-hover:bg-white",
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className={cn("block text-[13px] font-semibold leading-snug", active ? "text-brand-900" : "text-slate-800")}>
                            {type}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{AD_TYPE_HINTS[type]}</span>
                        </span>
                        {active ? (
                          <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                            <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="Platform" htmlFor="platform">
                  <Select id="platform" value={platform} onChange={(event) => setPlatform(event.target.value)}>
                    {PLATFORMS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Marketing goal" htmlFor="objective">
                  <Select id="objective" value={objective} onChange={(event) => setObjective(event.target.value)}>
                    {MARKETING_OBJECTIVES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Who you want to reach"
                  htmlFor="audience"
                  hint="Separate with commas"
                  className="sm:col-span-2"
                >
                  <Input
                    id="audience"
                    value={audience}
                    onChange={(event) => setAudience(event.target.value)}
                    placeholder="e.g. Local coffee lovers, remote workers, weekend visitors"
                    maxLength={300}
                  />
                </Field>
                <Field label="Language" htmlFor="language">
                  <Select id="language" value={language} onChange={(event) => setLanguage(event.target.value)}>
                    {LANGUAGES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div>
                  <p className="mb-1.5 text-sm font-medium text-slate-800">How many ads</p>
                  <div className="flex h-11 items-center justify-between rounded-xl border border-slate-200 bg-white px-2 shadow-sm">
                    <button
                      type="button"
                      onClick={() => setVariations((value) => Math.max(1, value - 1))}
                      disabled={usingSelectedCopy || variations <= 1}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
                      aria-label="One fewer ad"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="flex items-baseline gap-1.5 text-sm font-semibold text-slate-900" aria-live="polite">
                      <span className="font-display text-lg font-extrabold tabular-nums">{variations}</span>
                      {variations === 1 ? "ad" : "ads"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVariations((value) => Math.min(5, value + 1))}
                      disabled={usingSelectedCopy || variations >= 5}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
                      aria-label="One more ad"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                {usingSelectedCopy
                  ? "Your selected copywriter option creates 1 ad. Remove it above to create multiple AI-written ads."
                  : "Pick 1 to 5 ads. Each one gets its own headline, description, call to action, caption and visual."}
              </p>
            </Card>

            {/* Format & style */}
            <Card as="section" className="p-6 sm:p-8">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Step 2</p>
                  <h2 className="font-display text-lg font-bold text-slate-900">Size and visual style</h2>
                  <p className="mt-0.5 text-sm text-slate-500">Choose where the ad will run and how it should look.</p>
                </div>
              </div>

              <div className="mt-6">
                <p className="mb-2.5 text-sm font-medium text-slate-800">
                  Size<span className="ml-0.5 text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {AD_FORMATS.map((format) => {
                    const active = formatKey === format.key;
                    const ratio = format.width / format.height;
                    const previewWidth = ratio >= 1 ? 42 : Math.max(12, Math.round(34 * ratio));
                    const previewHeight = ratio >= 1 ? Math.max(10, Math.round(42 / ratio)) : 34;
                    return (
                      <button
                        key={format.key}
                        type="button"
                        onClick={() => handleFormatSelect(format.key)}
                        aria-pressed={active}
                        className={cn(
                          "relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                          active
                            ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                        )}
                      >
                        <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                          <span
                            className={cn(
                              "rounded-[3px] bg-gradient-to-br shadow-sm transition-colors",
                              active ? "from-brand-600 to-sky-400" : "from-slate-400 to-slate-300",
                            )}
                            style={{ width: previewWidth, height: previewHeight }}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className={cn("block text-[13px] font-semibold leading-snug", active ? "text-brand-900" : "text-slate-800")}>
                            {format.label}
                          </span>
                          <span className="mt-0.5 block font-mono text-[11px] text-slate-500">
                            {format.width}×{format.height}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{format.use}</span>
                        </span>
                        {active ? (
                          <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                            <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}

                  {/* Custom size */}
                  <button
                    type="button"
                    onClick={() => handleFormatSelect(CUSTOM_FORMAT_KEY)}
                    aria-pressed={isCustom}
                    className={cn(
                      "relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all sm:col-span-2 lg:col-span-3",
                      isCustom
                        ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-12 w-14 shrink-0 items-center justify-center rounded-lg",
                        isCustom ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500",
                      )}
                    >
                      <Ruler className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block text-[13px] font-semibold", isCustom ? "text-brand-900" : "text-slate-800")}>
                        Custom size
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        Any size from 320×320 to 4096×4096 px (up to 25 megapixels).
                      </span>
                    </span>
                    {isCustom ? (
                      <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                        <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                      </span>
                    ) : null}
                  </button>
                </div>

                {isCustom ? (
                  <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Width (px)" htmlFor="custom-width" error={customWidth.trim() === "" ? "Enter a width." : undefined}>
                        <Input
                          id="custom-width"
                          type="number"
                          inputMode="numeric"
                          min={320}
                          max={4096}
                          step={1}
                          value={customWidth}
                          onChange={(event) => setCustomWidth(event.target.value)}
                          aria-invalid={Boolean(dimensionError)}
                        />
                      </Field>
                      <Field label="Height (px)" htmlFor="custom-height" error={customHeight.trim() === "" ? "Enter a height." : undefined}>
                        <Input
                          id="custom-height"
                          type="number"
                          inputMode="numeric"
                          min={320}
                          max={4096}
                          step={1}
                          value={customHeight}
                          onChange={(event) => setCustomHeight(event.target.value)}
                          aria-invalid={Boolean(dimensionError)}
                        />
                      </Field>
                    </div>
                    {dimensionError ? (
                      <p className="mt-2.5 text-xs font-medium text-rose-600">{dimensionError}</p>
                    ) : (
                      <p className="mt-2.5 text-xs text-slate-500">
                        Output size: <span className="font-semibold text-slate-700">{formatDimensions(width, height)}</span>. The layout adjusts to fit automatically.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="mt-7">
                <p className="mb-2.5 text-sm font-medium text-slate-800">
                  Visual style<span className="ml-0.5 text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {VISUAL_STYLES.map((style) => {
                    const meta = VISUAL_STYLE_META[style];
                    const active = visualStyle === style;
                    return (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setVisualStyle(style)}
                        aria-pressed={active}
                        className={cn(
                          "group relative overflow-hidden rounded-xl border p-3 text-left transition-all",
                          active
                            ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                        )}
                      >
                        <span
                          className="flex h-11 w-full items-end justify-start rounded-lg p-2 shadow-inner ring-1 ring-black/5"
                          style={{ background: meta?.gradient }}
                          aria-hidden="true"
                        >
                          <span className="h-1.5 w-10 rounded-full bg-white/80" />
                        </span>
                        <span className="mt-2.5 flex items-center justify-between gap-2">
                          <span className={cn("text-[13px] font-semibold", active ? "text-brand-900" : "text-slate-800")}>
                            {style}
                          </span>
                          {active ? (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white">
                              <Check className="h-2.5 w-2.5" strokeWidth={3.5} aria-hidden="true" />
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{meta?.description}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
          </div>

          {/* Summary rail */}
          <aside className="min-w-0 space-y-5 xl:sticky xl:top-6">
            <Card className="p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-slate-900">Summary</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {variations} {variations === 1 ? "ad" : "ads"}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-ink to-brand-800 font-display text-sm font-extrabold text-white">
                  {initialsFromName(profile.business_name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{profile.business_name}</p>
                  <p className="truncate text-xs text-slate-500">{profile.category}</p>
                </div>
                {colors.length > 0 ? (
                  <div className="ml-auto flex shrink-0 -space-x-1" aria-label="Brand colors">
                    {colors.slice(0, 4).map((color, index) => (
                      <span
                        key={`${color}-${index}`}
                        className="h-5 w-5 rounded-full border-2 border-white shadow-sm"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                ) : null}
              </div>

              <dl className="mt-5 space-y-3 text-sm">
                <SummaryRow label="Type" value={adType} />
                <SummaryRow label="Platform" value={platform} />
                <SummaryRow label="Size" value={`${preset?.label ?? "Custom"} · ${formatDimensions(width, height)}`} />
                <SummaryRow label="Visual style" value={visualStyle} />
                <SummaryRow label="Goal" value={objective} />
                <SummaryRow label="Language" value={language} />
                <SummaryRow label="Copy" value={usingSelectedCopy ? "Selected copywriter option" : "AI-written for this ad"} />
                <SummaryRow label="Ads" value={`${variations} ${variations === 1 ? "ad" : "ads"}`} />
              </dl>

              {isCustom && dimensionError ? (
                <Alert tone="warning" className="mt-4">
                  {dimensionError}
                </Alert>
              ) : null}

              <Button
                type="submit"
                size="lg"
                loading={submitting}
                disabled={Boolean(dimensionError)}
                leftIcon={submitting ? undefined : Wand2}
                className="mt-6 h-12 w-full text-[15px] sm:h-12"
              >
                {submitting ? "Creating…" : variations === 1 ? "Create Ad" : `Create ${variations} Ads`}
              </Button>
              <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
                {usingSelectedCopy
                  ? "We keep your selected copy, then build the visual in the background. You'll see progress on the results page."
                  : "We write the copy first, then build each visual in the background. You'll see progress on the results page."}
              </p>
            </Card>

            <Card className="p-5">
              <p className="text-sm font-semibold text-slate-900">What you&apos;ll get</p>
              <ul className="mt-3.5 space-y-3 text-[13px] leading-relaxed text-slate-600">
                <li className="flex gap-2.5">
                  <PenLine className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  {usingSelectedCopy
                    ? "Your selected headline, description, tagline, call to action, caption and hashtags kept intact."
                    : "A different headline, description, tagline, call to action, caption and hashtags for every ad."}
                </li>
                <li className="flex gap-2.5">
                  <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  Fresh generated backgrounds with no text or logos built in.
                </li>
                <li className="flex gap-2.5">
                  <Layers className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  Sharp type, your logo and product images laid out in the style you picked.
                </li>
              </ul>
            </Card>
          </aside>
        </div>
      </form>

      {/* Processing overlay while copy is being written */}
      {submitting ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
          role="status"
          aria-live="polite"
          aria-label="Creating your ads"
        >
          <div className="w-full max-w-md animate-fade-up rounded-3xl bg-white p-7 text-center shadow-lift sm:p-8">
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-4 border-brand-100" aria-hidden="true" />
              <span className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-brand-600" aria-hidden="true" />
              <Wand2 className="h-6 w-6 text-brand-600" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-xl font-bold text-slate-900">Creating your ads</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              This usually takes 10–40 seconds for {variations} {variations === 1 ? "ad" : "ads"}.
            </p>
            <ul className="mt-6 space-y-2 text-left">
              {(usingSelectedCopy
                ? ["Using your business details", "Keeping your selected copy", "Starting the background image"]
                : ["Using your business details", "Writing different copy options", "Starting the background images"]
              ).map((step, index) => (
                <li key={step} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-600">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
                    {index + 1}
                  </span>
                  <span className="flex-1">{step}</span>
                  <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-brand-400" style={{ animationDelay: `${index * 220}ms` }} aria-hidden="true" />
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-slate-400">Keep this tab open until your ads are ready.</p>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{value}</dd>
    </div>
  );
}

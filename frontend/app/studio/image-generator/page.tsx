"use client";

import {
  ArrowRight,
  Check,
  ImagePlus,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { StudioProjectSelect } from "@/components/studio/studio-project-select";
import { useStudioProject } from "@/components/studio/use-studio-project";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  buttonClass,
} from "@/components/ui";
import {
  AD_FORMATS,
  AD_TYPES,
  LANGUAGES,
  MARKETING_OBJECTIVES,
  PLATFORMS,
  VISUAL_STYLES,
  VISUAL_STYLE_META,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { AdGeneratePayload, BusinessProfile } from "@/types";

function pickAdType(profile: BusinessProfile): string {
  const recommended = profile.strategy?.recommended_ad_types;
  if (Array.isArray(recommended)) {
    for (const item of recommended) {
      if (typeof item === "string" && (AD_TYPES as readonly string[]).includes(item)) return item;
    }
  }
  return "Promotional Poster";
}

function pickObjective(profile: BusinessProfile): string {
  const objective = String(profile.strategy?.marketing_objective || "");
  return (MARKETING_OBJECTIVES as readonly string[]).includes(objective) ? objective : "Brand awareness";
}

function pickStyle(profile: BusinessProfile): string {
  const raw = String(profile.strategy?.visual_direction || "").toLowerCase();
  for (const style of VISUAL_STYLES) {
    if (raw.includes(style.toLowerCase())) return style;
  }
  return "Modern";
}

function pickAudience(profile: BusinessProfile): string {
  const strategyAudience = profile.strategy?.target_audience;
  const list =
    Array.isArray(strategyAudience) && strategyAudience.length > 0
      ? strategyAudience.filter((item): item is string => typeof item === "string")
      : profile.target_audience || [];
  return list.join(", ");
}

function formatForPlatform(platform: string): string {
  if (platform === "LinkedIn") return "linkedin_post";
  if (platform === "Facebook") return "facebook_post";
  if (platform === "Website") return "website_banner";
  return "instagram_square";
}

export default function ImageGeneratorPage() {
  const router = useRouter();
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

  const [adType, setAdType] = useState("Promotional Poster");
  const [platform, setPlatform] = useState("Instagram");
  const [formatKey, setFormatKey] = useState("instagram_square");
  const [objective, setObjective] = useState("Brand awareness");
  const [audience, setAudience] = useState("");
  const [language, setLanguage] = useState("English");
  const [visualStyle, setVisualStyle] = useState("Modern");
  const [variations, setVariations] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!project?.profile) return;
    const profile = project.profile;
    setAdType(pickAdType(profile));
    setObjective(pickObjective(profile));
    setVisualStyle(pickStyle(profile));
    setAudience(pickAudience(profile));
    setLanguage("English");
    setVariations(1);
    const previousPlatform = project.ads[0]?.platform;
    const nextPlatform =
      previousPlatform && (PLATFORMS as readonly string[]).includes(previousPlatform) ? previousPlatform : "Instagram";
    setPlatform(nextPlatform);
    setFormatKey(formatForPlatform(nextPlatform));
    setSubmitError(null);
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePlatformChange = (value: string) => {
    setPlatform(value);
    setFormatKey(formatForPlatform(value));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!project?.profile) return;
    setSubmitError(null);
    const format = AD_FORMATS.find((item) => item.key === formatKey) || AD_FORMATS[0];
    const payload: AdGeneratePayload = {
      project_id: project.id,
      ad_type: adType,
      platform,
      width: format.width,
      height: format.height,
      visual_style: visualStyle,
      marketing_objective: objective,
      target_audience: audience.trim(),
      language,
      number_of_variations: variations,
    };
    setSubmitting(true);
    try {
      await api.generateAds(payload);
      router.push(`/projects/${project.id}/results`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err : new ApiError("We couldn't start generating ads. Please try again.", "ERROR", 0),
      );
      setSubmitting(false);
    }
  };

  const profile = project?.profile || null;
  const selectedFormat = AD_FORMATS.find((item) => item.key === formatKey) || AD_FORMATS[0];
  const errorText = submitError ? errorHint(submitError.code) : null;

  return (
    <AppShell>
      <div className="space-y-7">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            AI Studio
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Image Generator
          </h1>
          <p className="mt-2.5 max-w-3xl text-[15px] leading-relaxed text-slate-600">
            Generate complete ad designs with original backgrounds, your brand colors, the right dimensions and copy
            written for your business. Every result is saved to the project so you can edit or download it.
          </p>
        </div>

        {loadingList && !projects ? (
          <div className="space-y-5">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.65fr]">
              <Skeleton className="h-[640px] w-full rounded-2xl" />
              <Skeleton className="h-[420px] w-full rounded-2xl" />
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
            icon={ImagePlus}
            title="Add a business profile first"
            description="Ad designs start from your business details, colors and voice. Create a profile, then come back to generate visuals."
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
                    onChange={setProjectId}
                    disabled={submitting}
                    hint="Colors and plan come from this profile"
                    id="image-generator-project"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void refreshProject()}
                  loading={loadingProject}
                  leftIcon={loadingProject ? undefined : RefreshCw}
                  className="shrink-0"
                >
                  Refresh profile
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

            <form onSubmit={handleSubmit} className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
              <Card as="section" className="min-w-0 p-6 sm:p-8">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                    <Wand2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">Design direction</h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      Pick the format, style and goal. We&apos;ll take care of the layout and copy.
                    </p>
                  </div>
                </div>

                {loadingProject && !project ? (
                  <div className="mt-6 space-y-4">
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-32 w-full" />
                    <Skeleton className="h-11 w-full" />
                  </div>
                ) : (
                  <div className="mt-6 space-y-6">
                    {submitError ? (
                      <Alert tone="error" title="We couldn't start generating">
                        <p>{submitError.message}</p>
                        {errorText ? <p className="mt-1.5 text-[13px] opacity-90">{errorText}</p> : null}
                      </Alert>
                    ) : null}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Ad type" htmlFor="image-ad-type">
                        <Select
                          id="image-ad-type"
                          value={adType}
                          onChange={(event) => setAdType(event.target.value)}
                          disabled={submitting}
                        >
                          {AD_TYPES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Platform" htmlFor="image-platform">
                        <Select
                          id="image-platform"
                          value={platform}
                          onChange={(event) => handlePlatformChange(event.target.value)}
                          disabled={submitting}
                        >
                          {PLATFORMS.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label="Size"
                        htmlFor="image-format"
                        hint={`${selectedFormat.width} × ${selectedFormat.height}px`}
                      >
                        <Select
                          id="image-format"
                          value={formatKey}
                          onChange={(event) => setFormatKey(event.target.value)}
                          disabled={submitting}
                        >
                          {AD_FORMATS.map((format) => (
                            <option key={format.key} value={format.key}>
                              {format.label} — {format.width}×{format.height}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Marketing goal" htmlFor="image-objective">
                        <Select
                          id="image-objective"
                          value={objective}
                          onChange={(event) => setObjective(event.target.value)}
                          disabled={submitting}
                        >
                          {MARKETING_OBJECTIVES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label="Who you want to reach"
                        htmlFor="image-audience"
                        hint="Separate with commas"
                        className="sm:col-span-2"
                      >
                        <Input
                          id="image-audience"
                          value={audience}
                          onChange={(event) => setAudience(event.target.value)}
                          placeholder="e.g. Local coffee lovers, remote workers"
                          maxLength={300}
                          disabled={submitting}
                        />
                      </Field>
                      <Field label="Language" htmlFor="image-language">
                        <Select
                          id="image-language"
                          value={language}
                          onChange={(event) => setLanguage(event.target.value)}
                          disabled={submitting}
                        >
                          {LANGUAGES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Number of ads" htmlFor="image-variations" hint="Up to 4 at once">
                        <div className="flex h-11 items-center justify-between rounded-xl border border-slate-200 bg-white px-2 shadow-sm">
                          <button
                            type="button"
                            onClick={() => setVariations((count) => Math.max(1, count - 1))}
                            disabled={submitting || variations <= 1}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Decrease number of ads"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span id="image-variations" className="text-sm font-semibold tabular-nums text-slate-900">
                            {variations} {variations === 1 ? "ad" : "ads"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setVariations((count) => Math.min(4, count + 1))}
                            disabled={submitting || variations >= 4}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Increase number of ads"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </Field>
                    </div>

                    <fieldset disabled={submitting}>
                      <legend className="mb-2.5 text-sm font-medium text-slate-800">Visual style</legend>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {VISUAL_STYLES.map((style) => {
                          const meta = VISUAL_STYLE_META[style];
                          const selected = visualStyle === style;
                          return (
                            <button
                              key={style}
                              type="button"
                              onClick={() => setVisualStyle(style)}
                              aria-pressed={selected}
                              className={cn(
                                "flex items-center gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                                selected
                                  ? "border-brand-400 bg-brand-50/60 ring-2 ring-brand-500/15"
                                  : "border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50/70",
                              )}
                            >
                              <span
                                className="h-11 w-11 shrink-0 rounded-lg border border-white shadow-sm ring-1 ring-slate-200"
                                style={{ background: meta?.gradient }}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-slate-900">{style}</span>
                                  {selected ? (
                                    <Check className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                                  ) : null}
                                </span>
                                <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                                  {meta?.description}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  </div>
                )}
              </Card>

              <aside className="min-w-0 space-y-5 xl:sticky xl:top-6">
                {profile ? (
                  <Card className="p-6">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-ink to-brand-800 font-display text-sm font-extrabold text-white">
                        {(profile.business_name || "B").slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{profile.business_name}</p>
                        <p className="truncate text-xs text-slate-500">{profile.category}</p>
                      </div>
                    </div>

                    <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-slate-500">Ad type</dt>
                        <dd className="text-right font-medium text-slate-800">{adType}</dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-slate-500">Platform</dt>
                        <dd className="text-right font-medium text-slate-800">{platform}</dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-slate-500">Canvas</dt>
                        <dd className="text-right font-medium tabular-nums text-slate-800">
                          {selectedFormat.width} × {selectedFormat.height}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-slate-500">Style</dt>
                        <dd className="text-right font-medium text-slate-800">{visualStyle}</dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-slate-500">Ads to create</dt>
                        <dd className="text-right font-medium text-slate-800">{variations}</dd>
                      </div>
                    </dl>

                    <div className="mt-5">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                        <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                        Brand colors
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {(profile.brand_colors || []).length > 0 ? (
                          (profile.brand_colors || []).map((color, index) => (
                            <span
                              key={`${color}-${index}`}
                              className="h-7 w-7 rounded-lg border border-white shadow-sm ring-1 ring-slate-200"
                              style={{ backgroundColor: color }}
                              title={color}
                            />
                          ))
                        ) : (
                          <span className="text-xs text-slate-500">Style colors will be chosen for you.</span>
                        )}
                      </div>
                    </div>

                    <Button
                      type="submit"
                      size="md"
                      loading={submitting}
                      disabled={!profile || loadingProject || loadingList}
                      leftIcon={submitting ? undefined : Sparkles}
                      rightIcon={submitting ? undefined : ArrowRight}
                      className="mt-6 w-full"
                    >
                      {submitting ? "Starting generation…" : variations > 1 ? `Generate ${variations} ads` : "Generate ad"}
                    </Button>
                    <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
                      You&apos;ll be taken to the project results while your ads are created.
                    </p>
                  </Card>
                ) : loadingProject ? (
                  <Skeleton className="h-[420px] w-full rounded-2xl" />
                ) : (
                  <Card className="p-6">
                    <p className="text-sm font-semibold text-slate-900">Choose a business profile</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
                      Select a profile above to see its brand colors and start generating ads.
                    </p>
                  </Card>
                )}

                <Card className="p-5">
                  <p className="text-sm font-semibold text-slate-900">What gets created</p>
                  <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-slate-600">
                    {[
                      "An original background image for each ad",
                      "Headline, supporting line and call to action",
                      "Your colors, logo and uploaded photos",
                      "Editable text, colors, layout and logo position",
                    ].map((item) => (
                      <li key={item} className="flex gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                  {profile?.brand_tone ? (
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <Badge tone="blue">Brand tone · {profile.brand_tone}</Badge>
                    </div>
                  ) : null}
                </Card>
              </aside>
            </form>
          </>
        )}
      </div>
    </AppShell>
  );
}

"use client";

import {
  ArrowRight,
  Check,
  Copy,
  Globe2,
  PenLine,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";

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
  AD_TYPES,
  LANGUAGES,
  MARKETING_OBJECTIVES,
  PLATFORMS,
  VISUAL_STYLES,
} from "@/lib/constants";
import { clearCopyHandoff, saveCopyHandoff } from "@/lib/copy-handoff";
import { asString, cn } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { AdCopy, AdGeneratePayload, BusinessProfile, CopyVariationsResponse } from "@/types";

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

function copyAsText(copy: AdCopy): string {
  const lines: string[] = [];
  if (copy.headline) lines.push(copy.headline);
  if (copy.secondary_headline) lines.push(copy.secondary_headline);
  if (copy.description) lines.push(copy.description);
  if (copy.tagline) lines.push(`Tagline: ${copy.tagline}`);
  if (copy.cta) lines.push(`Call to action: ${copy.cta}`);
  if (copy.caption) lines.push(`Caption: ${copy.caption}`);
  if (copy.hashtags?.length) {
    lines.push(copy.hashtags.map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)).join(" "));
  }
  return lines.join("\n\n");
}

async function writeToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to selecting a temporary textarea when clipboard permissions are blocked.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  if (!ok) throw new Error("Copy failed");
}

export default function CopywriterPage() {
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
  const [objective, setObjective] = useState("Brand awareness");
  const [audience, setAudience] = useState("");
  const [language, setLanguage] = useState("English");
  const [visualStyle, setVisualStyle] = useState("Modern");
  const [variations, setVariations] = useState("3");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<CopyVariationsResponse | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!project?.profile) return;
    const profile = project.profile;
    setAdType(pickAdType(profile));
    setObjective(pickObjective(profile));
    setVisualStyle(pickStyle(profile));
    setAudience(pickAudience(profile));
    setLanguage("English");
    setVariations("3");
    const firstPlatform = project.ads[0]?.platform;
    setPlatform(firstPlatform && (PLATFORMS as readonly string[]).includes(firstPlatform) ? firstPlatform : "Instagram");
    setResult(null);
    setSelectedIndex(null);
    setSubmitError(null);
    setCopyError(null);
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!copiedKey) return;
    const timer = window.setTimeout(() => setCopiedKey(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copiedKey]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!project?.profile) return;
    setSubmitError(null);
    setCopyError(null);
    const count = Number(variations);
    const payload: AdGeneratePayload = {
      project_id: project.id,
      ad_type: adType,
      platform,
      width: 1080,
      height: 1080,
      visual_style: visualStyle,
      marketing_objective: objective,
      target_audience: audience.trim(),
      language,
      number_of_variations: Math.min(5, Math.max(1, count || 3)),
    };
    setSubmitting(true);
    try {
      const response = await api.generateCopy(payload);
      setResult(response);
      setSelectedIndex(null);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err : new ApiError("We couldn't write copy right now. Please try again.", "ERROR", 0),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (copy: AdCopy, key: string) => {
    setCopyError(null);
    try {
      await writeToClipboard(copyAsText(copy));
      setCopiedKey(key);
    } catch {
      setCopyError("Your browser blocked clipboard access. Select the text above and copy it manually.");
    }
  };

  const selectedVariation =
    result && selectedIndex !== null ? result.variations[selectedIndex] ?? null : null;

  const handleContinueToAds = () => {
    if (!project) return;
    if (selectedVariation) {
      const saved = saveCopyHandoff(project.id, {
        copy: selectedVariation,
        context: {
          ad_type: adType,
          platform,
          visual_style: visualStyle,
          marketing_objective: objective,
          target_audience: audience.trim(),
          language,
        },
      });
      if (!saved) {
        setCopyError(
          "Your browser blocked temporary storage. Copy the selected text and use it in the ad editor after generation.",
        );
        return;
      }
    } else {
      // Continuing without a selected option intentionally asks Create Ads to
      // write fresh copy instead of reusing an older handoff.
      clearCopyHandoff(project.id);
    }
    router.push(`/projects/${project.id}/generate`);
  };

  const profile = project?.profile || null;
  const errorText = submitError ? errorHint(submitError.code) : null;

  return (
    <AppShell>
      <div className="space-y-7">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            AI Studio
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            AI Ad Copywriter
          </h1>
          <p className="mt-2.5 max-w-3xl text-[15px] leading-relaxed text-slate-600">
            Write a few ready-to-use copy options for one of your businesses. Each option includes a headline,
            supporting line, description, tagline, call to action, caption and hashtags.
          </p>
        </div>

        {loadingList && !projects ? (
          <div className="space-y-5">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.3fr_0.7fr]">
              <Skeleton className="h-[430px] w-full rounded-2xl" />
              <Skeleton className="h-[300px] w-full rounded-2xl" />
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
            icon={PenLine}
            title="Add a business profile first"
            description="Copy is written from your business details, audience and brand voice. Create a profile, then come back to write copy."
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
                    hint="Copy is tailored to this profile"
                    id="copywriter-project"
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

            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
              <Card as="section" className="min-w-0 p-6 sm:p-8">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">Brief the copywriter</h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      Tell us what the ad should achieve and who it should speak to.
                    </p>
                  </div>
                </div>

                {loadingProject && !project ? (
                  <div className="mt-6 space-y-4">
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-11 w-full" />
                    <Skeleton className="h-28 w-full" />
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                    {submitError ? (
                      <Alert tone="error" title="We couldn't write your copy">
                        <p>{submitError.message}</p>
                        {errorText ? <p className="mt-1.5 text-[13px] opacity-90">{errorText}</p> : null}
                      </Alert>
                    ) : null}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Ad type" htmlFor="copy-ad-type">
                        <Select id="copy-ad-type" value={adType} onChange={(event) => setAdType(event.target.value)} disabled={submitting}>
                          {AD_TYPES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Platform" htmlFor="copy-platform">
                        <Select id="copy-platform" value={platform} onChange={(event) => setPlatform(event.target.value)} disabled={submitting}>
                          {PLATFORMS.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Marketing goal" htmlFor="copy-objective">
                        <Select id="copy-objective" value={objective} onChange={(event) => setObjective(event.target.value)} disabled={submitting}>
                          {MARKETING_OBJECTIVES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Visual style" htmlFor="copy-style" hint="Matches the future design">
                        <Select id="copy-style" value={visualStyle} onChange={(event) => setVisualStyle(event.target.value)} disabled={submitting}>
                          {VISUAL_STYLES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Who you want to reach" htmlFor="copy-audience" hint="Separate with commas" className="sm:col-span-2">
                        <Input
                          id="copy-audience"
                          value={audience}
                          onChange={(event) => setAudience(event.target.value)}
                          placeholder="e.g. Local coffee lovers, remote workers"
                          maxLength={300}
                          disabled={submitting}
                        />
                      </Field>
                      <Field label="Language" htmlFor="copy-language">
                        <Select id="copy-language" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={submitting}>
                          {LANGUAGES.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="How many options" htmlFor="copy-variations">
                        <Select id="copy-variations" value={variations} onChange={(event) => setVariations(event.target.value)} disabled={submitting}>
                          {[1, 2, 3, 4, 5].map((count) => (
                            <option key={count} value={String(count)}>
                              {count} {count === 1 ? "option" : "options"}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs leading-relaxed text-slate-500">
                        We&apos;ll write fresh options based on your profile and plan. You can generate again for new
                        angles.
                      </p>
                      <Button
                        type="submit"
                        loading={submitting}
                        disabled={!profile || loadingProject}
                        leftIcon={submitting ? undefined : Wand2}
                        className="shrink-0 sm:min-w-[180px]"
                      >
                        {submitting ? "Writing copy…" : "Write copy options"}
                      </Button>
                    </div>
                  </form>
                )}
              </Card>

              <aside className="min-w-0 space-y-5">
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
                    <p className="mt-4 line-clamp-4 text-[13px] leading-relaxed text-slate-600">
                      {profile.description}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {profile.brand_tone ? <Badge tone="blue">{profile.brand_tone}</Badge> : null}
                      {(profile.brand_colors || []).slice(0, 4).map((color, index) => (
                        <span
                          key={`${color}-${index}`}
                          className="h-5 w-5 rounded-full border border-white shadow-sm ring-1 ring-slate-200"
                          style={{ backgroundColor: color }}
                          title={color}
                        />
                      ))}
                    </div>
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                        <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Main message
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
                        {asString(profile.strategy?.main_message) || profile.suggested_advertising_strategy || "Your ad plan will shape the copy."}
                      </p>
                    </div>
                  </Card>
                ) : null}

                <Card className="p-5">
                  <p className="text-sm font-semibold text-slate-900">What you&apos;ll get</p>
                  <ul className="mt-3.5 space-y-2.5 text-[13px] leading-relaxed text-slate-600">
                    {[
                      "A strong headline and supporting line",
                      "Short description and optional tagline",
                      "A clear call to action",
                      "Caption and hashtags ready to paste",
                    ].map((item) => (
                      <li key={item} className="flex gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </Card>
              </aside>
            </div>

            {result ? (
              <section aria-labelledby="copy-results-heading" className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Fresh copy</p>
                    <h2 id="copy-results-heading" className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
                      Your copy options
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {result.variations.length} {result.variations.length === 1 ? "option" : "options"} written for{" "}
                      {profile?.business_name || "your business"}.{" "}
                      {selectedVariation
                        ? "Your selected option will be used as-is in Create Ads."
                        : "Select an option below to keep it when you continue to Create Ads."}
                    </p>
                  </div>
                  {project ? (
                    <Button
                      onClick={handleContinueToAds}
                      rightIcon={ArrowRight}
                      className="shrink-0"
                    >
                      {selectedVariation ? "Continue with selected copy" : "Continue to Create Ads"}
                    </Button>
                  ) : null}
                </div>

                {copyError ? <Alert tone="warning">{copyError}</Alert> : null}

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {result.variations.map((variation, index) => {
                    const key = `variation-${index}`;
                    const copied = copiedKey === key;
                    const selected = selectedIndex === index;
                    return (
                      <Card
                        as="article"
                        key={key}
                        className={cn(
                          "flex flex-col p-6 transition",
                          selected ? "border-brand-400 ring-2 ring-brand-500/20" : "",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge tone="blue">Option {index + 1}</Badge>
                            {selected ? <Badge tone="green">Selected for Create Ads</Badge> : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant={selected ? "primary" : "secondary"}
                              size="sm"
                              aria-pressed={selected}
                              onClick={() => setSelectedIndex(selected ? null : index)}
                              leftIcon={selected ? Check : undefined}
                            >
                              {selected ? "Using this copy" : "Use this copy"}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleCopy(variation, key)}
                              leftIcon={copied ? Check : Copy}
                            >
                              {copied ? "Copied" : "Copy text"}
                            </Button>
                          </div>
                        </div>

                        <h3 className="mt-4 font-display text-xl font-extrabold leading-snug text-slate-900">
                          {variation.headline || "Untitled headline"}
                        </h3>
                        {variation.secondary_headline ? (
                          <p className="mt-1.5 text-sm font-medium leading-snug text-slate-700">
                            {variation.secondary_headline}
                          </p>
                        ) : null}
                        {variation.description ? (
                          <p className="mt-3 text-sm leading-relaxed text-slate-600">{variation.description}</p>
                        ) : null}

                        {(variation.cta || variation.tagline) && (
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            {variation.cta ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white">
                                {variation.cta}
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </span>
                            ) : null}
                            {variation.tagline ? (
                              <span className="text-xs font-medium italic text-slate-500">{variation.tagline}</span>
                            ) : null}
                          </div>
                        )}

                        {variation.caption ? (
                          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Caption</p>
                            <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                              {variation.caption}
                            </p>
                            {variation.hashtags?.length ? (
                              <p className="mt-2 text-[12px] font-medium leading-relaxed text-brand-700">
                                {variation.hashtags.map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)).join(" ")}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                      </Card>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}

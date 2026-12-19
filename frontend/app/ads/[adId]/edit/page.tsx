"use client";

import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  History,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Palette,
  RefreshCw,
  RotateCcw,
  Ruler,
  Save,
  Sparkles,
  Type,
  Undo2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import {
  Alert,
  Badge,
  Button,
  Card,
  ColorField,
  EmptyState,
  Field,
  Input,
  ProgressBar,
  RangeField,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  buttonClass,
} from "@/components/ui";
import { WorkflowSteps } from "@/components/workflow-steps";
import {
  AD_FORMATS,
  BACKGROUND_MODES,
  FONT_FAMILIES,
  IMAGE_POSITIONS,
  LAYOUT_OPTIONS,
  LOGO_POSITIONS,
} from "@/lib/constants";
import {
  asString,
  aspectRatioLabel,
  cn,
  formatDateTime,
  formatDimensions,
  isAdInProgress,
  isValidHex,
  relativeLuminance,
  timeAgo,
  validateDimensions,
} from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { Ad, AdUpdatePayload, AdVersion, ProjectDetail } from "@/types";

/* ------------------------------------------------------------------ */
/* Form model                                                          */
/* ------------------------------------------------------------------ */

type EditorTab = "copy" | "design" | "layout" | "size";

type EditorForm = {
  headline: string;
  secondary_headline: string;
  description: string;
  tagline: string;
  cta: string;
  layout: string;
  background_mode: string;
  background_color: string;
  background_color_2: string;
  text_color: string;
  accent_color: string;
  overlay_opacity: number;
  font_family: string;
  font_scale: number;
  logo_position: string;
  logo_scale: number;
  image_position: string;
  width: string;
  height: string;
};

type ActionError = { title: string; message: string; hint?: string | null };

function formFromAd(ad: Ad): EditorForm {
  const settings = (ad.settings || {}) as Partial<Ad["settings"]>;
  const copy = (ad.copy || {}) as Partial<Ad["copy"]>;
  return {
    headline: copy.headline || "",
    secondary_headline: copy.secondary_headline || "",
    description: copy.description || "",
    tagline: copy.tagline || "",
    cta: copy.cta || "",
    layout: settings.layout || "centered",
    background_mode: settings.background_mode || "image",
    background_color: settings.background_color || "#0B1F3A",
    background_color_2: settings.background_color_2 || "#2563EB",
    text_color: settings.text_color || "#FFFFFF",
    accent_color: settings.accent_color || "#2563EB",
    overlay_opacity: typeof settings.overlay_opacity === "number" ? settings.overlay_opacity : 0.55,
    font_family: settings.font_family || "sans",
    font_scale: typeof settings.font_scale === "number" ? settings.font_scale : 1,
    logo_position: settings.logo_position || "top-left",
    logo_scale: typeof settings.logo_scale === "number" ? settings.logo_scale : 1,
    image_position: settings.image_position || "auto",
    width: String(ad.width),
    height: String(ad.height),
  };
}

/** Only sends fields that actually changed compared with the saved ad. */
function buildUpdate(baseline: EditorForm, form: EditorForm): AdUpdatePayload {
  const payload: AdUpdatePayload = {};

  if (form.headline !== baseline.headline) payload.headline = form.headline.trim();
  if (form.secondary_headline !== baseline.secondary_headline) payload.secondary_headline = form.secondary_headline.trim();
  if (form.description !== baseline.description) payload.description = form.description.trim();
  if (form.tagline !== baseline.tagline) payload.tagline = form.tagline.trim();
  if (form.cta !== baseline.cta) payload.cta = form.cta.trim();

  if (form.layout !== baseline.layout) payload.layout = form.layout;
  if (form.background_mode !== baseline.background_mode) payload.background_mode = form.background_mode;
  if (form.background_color !== baseline.background_color) payload.background_color = form.background_color;
  if (form.background_color_2 !== baseline.background_color_2) payload.background_color_2 = form.background_color_2;
  if (form.text_color !== baseline.text_color) payload.text_color = form.text_color;
  if (form.accent_color !== baseline.accent_color) payload.accent_color = form.accent_color;
  if (form.overlay_opacity !== baseline.overlay_opacity) payload.overlay_opacity = form.overlay_opacity;
  if (form.font_family !== baseline.font_family) payload.font_family = form.font_family;
  if (form.font_scale !== baseline.font_scale) payload.font_scale = form.font_scale;
  if (form.logo_position !== baseline.logo_position) payload.logo_position = form.logo_position;
  if (form.logo_scale !== baseline.logo_scale) payload.logo_scale = form.logo_scale;
  if (form.image_position !== baseline.image_position) payload.image_position = form.image_position;

  const width = Number(form.width);
  const height = Number(form.height);
  if (width !== Number(baseline.width)) payload.width = width;
  if (height !== Number(baseline.height)) payload.height = height;

  return payload;
}

const BACKGROUND_HELP: Record<string, string> = {
  image: "Uses the AI-generated background scene. Text color and overlay darkness control readability.",
  solid: "Replaces the background with a flat brand color. The gradient end color is ignored in this mode.",
  gradient: "Smoothly blends the two background colors from top to bottom behind your copy.",
};

const FONT_PREVIEW: Record<string, { className: string; label: string }> = {
  sans: { className: "font-sans font-semibold", label: "Clean & modern" },
  display: { className: "font-display font-extrabold", label: "Bold & punchy" },
  serif: { className: "font-serif font-semibold", label: "Editorial & elegant" },
};

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function AdEditorPage() {
  const params = useParams();
  const adId = typeof params?.adId === "string" ? params.adId : "";

  const [ad, setAd] = useState<Ad | null>(null);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [versions, setVersions] = useState<AdVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<ApiError | null>(null);

  const [form, setForm] = useState<EditorForm | null>(null);
  const [tab, setTab] = useState<EditorTab>("copy");
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ActionError | null>(null);

  const initializedRef = useRef(false);
  const adStatus = ad?.status;
  const pending = Boolean(adStatus && isAdInProgress(adStatus));

  const baseline = useMemo(() => (ad ? formFromAd(ad) : null), [ad]);
  const dirty = useMemo(
    () => (baseline && form ? Object.keys(buildUpdate(baseline, form)).length > 0 : false),
    [baseline, form],
  );

  /* ----------------------------- Data ------------------------------ */

  const refreshVersions = useCallback(async () => {
    if (!adId) return;
    setVersionsLoading(true);
    try {
      const list = await api.getVersions(adId);
      setVersions(list);
      setVersionsError(null);
    } catch (err) {
      setVersionsError(err instanceof ApiError ? err.message : "We couldn't load the version history.");
    } finally {
      setVersionsLoading(false);
    }
  }, [adId]);

  const loadAd = useCallback(async () => {
    if (!adId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const fetched = await api.getAd(adId);
      setAd(fetched);
      if (!initializedRef.current) {
        setForm(formFromAd(fetched));
        initializedRef.current = true;
      }
      const [projectResult, versionsResult] = await Promise.allSettled([
        api.getProject(fetched.project_id),
        api.getVersions(adId),
      ]);
      if (projectResult.status === "fulfilled") setProject(projectResult.value);
      if (versionsResult.status === "fulfilled") {
        setVersions(versionsResult.value);
        setVersionsError(null);
      } else {
        const reason = versionsResult.reason;
        setVersionsError(reason instanceof ApiError ? reason.message : "We couldn't load the version history.");
      }
    } catch (err) {
      setLoadError(err instanceof ApiError ? err : new ApiError("We could not load this advertisement. Please try again.", "ERROR", 0));
    } finally {
      setLoading(false);
    }
  }, [adId]);

  useEffect(() => {
    initializedRef.current = false;
    setForm(null);
    setNotice(null);
    setActionError(null);
    loadAd();
  }, [loadAd]);

  /* Poll while a background is being (re)generated. */
  useEffect(() => {
    if (!pending || !adId) return;
    let cancelled = false;
    let inFlight = false;

    const tick = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const fetched = await api.getAd(adId);
        if (cancelled) return;
        if (fetched.status === "completed") {
          // Fetch everything before flipping ad.status to completed. Once pending
          // becomes false this effect cleans up, so all state must be committed
          // together (setNotice and refreshed versions used to be dropped here).
          const [projectResult, versionsResult] = await Promise.allSettled([
            api.getProject(fetched.project_id),
            api.getVersions(adId),
          ]);
          if (cancelled) return;
          if (projectResult.status === "fulfilled") setProject(projectResult.value);
          if (versionsResult.status === "fulfilled") {
            setVersions(versionsResult.value);
            setVersionsError(null);
          } else {
            const reason = versionsResult.reason;
            setVersionsError(reason instanceof ApiError ? reason.message : "We couldn't load the version history.");
          }
          setAd(fetched);
          setForm(formFromAd(fetched));
          initializedRef.current = true;
          setNotice("The new design is ready. Your previous version is saved in the history below.");
        } else {
          setAd(fetched);
          if (fetched.status === "failed") setForm(formFromAd(fetched));
        }
      } catch {
        /* transient polling failure — try again on the next tick */
      } finally {
        inFlight = false;
      }
    };

    const timer = window.setInterval(tick, 2200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pending, adId]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const startRegenerate = async () => {
    if (!ad) return;
    setRegenerating(true);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await api.regenerateAd(ad.id);
      setAd(updated);
      setForm(formFromAd(updated));
      initializedRef.current = true;
    } catch (err) {
      setActionError({
        title: "We couldn't start regeneration",
        message: err instanceof ApiError ? err.message : "Please try again in a moment.",
        hint: err instanceof ApiError ? errorHint(err.code) : null,
      });
    } finally {
      setRegenerating(false);
    }
  };

  /* ----------------------------- Loading --------------------------- */

  if (loading && !ad) {
    return (
      <AppShell>
        <div className="space-y-7">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-10 w-80 max-w-full" />
          <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2">
            <Skeleton className="h-[560px] w-full rounded-2xl" />
            <Skeleton className="h-[620px] w-full rounded-2xl" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (loadError || !ad) {
    const notFound = loadError?.code === "NOT_FOUND" || loadError?.status === 404;
    return (
      <AppShell>
        <div className="mx-auto max-w-xl py-10">
          <EmptyState
            icon={notFound ? ImageIcon : RefreshCw}
            title={notFound ? "Advertisement not found" : "We couldn't load this advertisement"}
            description={
              notFound
                ? "It may have been deleted, or the link is incorrect."
                : loadError?.message || "Something went wrong while loading the editor."
            }
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                {!notFound ? (
                  <Button variant="secondary" onClick={loadAd} leftIcon={RefreshCw}>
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

  const backHref = `/projects/${ad.project_id}/results`;
  const businessName = project?.profile?.business_name || project?.name || "your business";

  /* -------------------- Non-completed (generating / failed) -------- */

  if (ad.status !== "completed" || !form || !baseline) {
    const failed = ad.status === "failed";
    return (
      <AppShell>
        <div className="space-y-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to results
            </Link>
            <WorkflowSteps current={3} />
          </div>

          <div className="mx-auto max-w-xl">
            <Card className="p-7 text-center sm:p-10">
              {failed ? (
                <>
                  <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
                    <AlertCircle className="h-8 w-8" aria-hidden="true" />
                  </span>
                  <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                    We couldn&apos;t finish this advertisement
                  </h1>
                  <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-slate-600">
                    {ad.error || "The image generation service did not complete this design."} Your copy, settings
                    and previous versions are safe.
                  </p>
                  <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
                    <Button onClick={startRegenerate} loading={regenerating} leftIcon={regenerating ? undefined : RefreshCw}>
                      {regenerating ? "Retrying…" : "Retry generation"}
                    </Button>
                    <Link href={backHref} className={buttonClass("secondary", "md")}>
                      Back to results
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
                    <span className="absolute inset-0 rounded-full border-4 border-brand-100" aria-hidden="true" />
                    <span className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-brand-600" aria-hidden="true" />
                    <Sparkles className="h-7 w-7 text-brand-600" aria-hidden="true" />
                  </div>
                  <h1 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                    {ad.background_url ? "Generating a new design" : "Finishing your advertisement"}
                  </h1>
                  <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-slate-600">
                    {ad.status_message || "Working on your design…"} This page updates automatically and the editor
                    will open as soon as your ad is ready.
                  </p>
                  <div className="mx-auto mt-6 max-w-xs">
                    <ProgressBar value={ad.progress} />
                    <p className="mt-2 text-xs font-semibold tabular-nums text-slate-500">{ad.progress}%</p>
                  </div>
                  <div className="mt-7">
                    <Link href={backHref} className={buttonClass("secondary", "md")}>
                      View progress on results page
                    </Link>
                  </div>
                </>
              )}

              {actionError ? (
                <Alert tone="error" title={actionError.title} className="mt-6 text-left">
                  <p>{actionError.message}</p>
                  {actionError.hint ? <p className="mt-1.5 text-[13px] opacity-90">{actionError.hint}</p> : null}
                </Alert>
              ) : null}
            </Card>
          </div>
        </div>
      </AppShell>
    );
  }

  /* ----------------------- Completed: editor ----------------------- */

  const saved = ad;
  const base = baseline;
  const current = form;

  const parsedWidth = Number(current.width.trim());
  const parsedHeight = Number(current.height.trim());
  const dimensionError =
    current.width.trim() === "" || current.height.trim() === ""
      ? "Enter both width and height."
      : validateDimensions(parsedWidth, parsedHeight);

  const colorError =
    !isValidHex(current.background_color) ||
    !isValidHex(current.background_color_2) ||
    !isValidHex(current.text_color) ||
    !isValidHex(current.accent_color)
      ? "Please use valid 6-digit hex colors (for example #0B1F3A)."
      : null;

  const headlineError = current.headline.trim() === "" ? "Headline can't be empty." : null;

  const contrastRatio =
    current.background_mode === "image"
      ? null
      : (() => {
          const a = relativeLuminance(current.background_color);
          const b = relativeLuminance(current.text_color);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        })();
  const lowContrast = contrastRatio !== null && contrastRatio < 3.2;

  const hasLogo = project ? project.assets.some((asset) => asset.kind === "logo") : true;
  const hasProduct = project ? project.assets.some((asset) => asset.kind === "product") : true;

  const sortedVersions = [...versions].sort((a, b) => b.version_number - a.version_number);
  const update = <K extends keyof EditorForm>(key: K, value: EditorForm[K]) => {
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous));
  };
  const busy = saving || regenerating || restoringId !== null;
  const canApply =
    dirty && !saving && !headlineError && !dimensionError && !colorError && ad.status === "completed";

  const handleApply = async (event: FormEvent) => {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    if (headlineError || dimensionError || colorError) {
      setActionError({
        title: "Please fix a few details first",
        message: headlineError || dimensionError || colorError || "Check your edits.",
      });
      return;
    }
    const payload = buildUpdate(base, current);
    if (Object.keys(payload).length === 0) return;

    setSaving(true);
    try {
      const updated = await api.updateAd(ad.id, payload);
      setAd(updated);
      setForm(formFromAd(updated));
      setNotice("Changes applied. Your preview is updated and the previous design was saved to version history.");
      await refreshVersions();
    } catch (err) {
      setActionError({
        title: "We couldn't apply your changes",
        message: err instanceof ApiError ? err.message : "Something went wrong while re-composing the ad.",
        hint: err instanceof ApiError ? errorHint(err.code) : null,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(base);
    setActionError(null);
    setNotice(null);
  };

  const handleRestore = async (version: AdVersion) => {
    const message = dirty
      ? `Restore version ${version.version_number}?\n\nYour unsaved edits will be discarded, and the current saved design will be stored as a new version before restoring.`
      : `Restore version ${version.version_number}?\n\nYour current design will be saved as a new version first, then version ${version.version_number} will be restored.`;
    if (!window.confirm(message)) return;
    setRestoringId(version.id);
    setActionError(null);
    setNotice(null);
    try {
      const restored = await api.restoreVersion(ad.id, version.id);
      setAd(restored);
      setForm(formFromAd(restored));
      setNotice(`Version ${version.version_number} restored. Your previous design was saved as a new version.`);
      await refreshVersions();
    } catch (err) {
      setActionError({
        title: "We couldn't restore that version",
        message: err instanceof ApiError ? err.message : "Please try again.",
        hint: err instanceof ApiError ? errorHint(err.code) : null,
      });
    } finally {
      setRestoringId(null);
    }
  };

  const handleRegenerateClick = () => {
    const message = dirty
      ? "Generate a new AI background?\n\nYour unsaved edits will be discarded. The current saved design is stored as a version first, then the same saved copy and settings are recomposed on a new AI background."
      : "Generate a new AI background?\n\nThe current design is stored as a restorable version first, then the same copy and settings are recomposed on a fresh AI background.";
    if (!window.confirm(message)) return;
    void startRegenerate();
  };

  const toast = (actionError || notice) && (
    <div className="pointer-events-none fixed inset-x-4 bottom-5 z-50 flex flex-col items-end gap-2 sm:left-auto sm:right-5">
      {actionError ? (
        <div className="pointer-events-auto w-full max-w-sm animate-fade-up">
          <Alert
            tone="error"
            title={actionError.title}
            action={
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="rounded-md p-1 text-rose-700 transition hover:bg-rose-100"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            }
            className="shadow-lift"
          >
            <p>{actionError.message}</p>
            {actionError.hint ? <p className="mt-1 text-[13px] opacity-90">{actionError.hint}</p> : null}
          </Alert>
        </div>
      ) : null}
      {notice ? (
        <div className="pointer-events-auto w-full max-w-sm animate-fade-up">
          <Alert
            tone="success"
            title="Updated"
            action={
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="rounded-md p-1 text-emerald-700 transition hover:bg-emerald-100"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            }
            className="shadow-lift"
          >
            {notice}
          </Alert>
        </div>
      ) : null}
    </div>
  );

  return (
    <AppShell>
      <div className="space-y-7">
        {/* Top navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to results
          </Link>
          <WorkflowSteps current={3} />
        </div>

        {/* Header */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">{saved.ad_type}</Badge>
              <Badge tone="slate">{saved.platform}</Badge>
              <Badge tone="violet">{saved.visual_style}</Badge>
              <Badge tone="green" dot>
                Saved &amp; ready
              </Badge>
            </div>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Customize your advertisement
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Refine the copy, colors, typography, layout and size for{" "}
              <span className="font-semibold text-slate-800">{businessName}</span>. Every apply saves your previous
              design as a restorable version.
            </p>
          </div>
          <Link href={backHref} className={buttonClass("secondary", "md", "shrink-0 self-start lg:self-auto")}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All results
          </Link>
        </div>

        <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          {/* Preview column */}
          <div className="min-w-0 space-y-5 xl:sticky xl:top-6">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">Saved design preview</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDimensions(saved.width, saved.height)} · {aspectRatioLabel(saved.width, saved.height)}
                  </p>
                </div>
                {dirty ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                    Unsaved edits
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Up to date
                  </span>
                )}
              </div>

              <div className="p-4 sm:p-5">
                <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.18),transparent_55%),linear-gradient(135deg,#0b1222_0%,#111c36_100%)] p-4 sm:p-6">
                  <div className="pointer-events-none absolute inset-0 bg-dots opacity-30" aria-hidden="true" />
                  {saved.image_url ? (
                    <img
                      src={saved.image_url}
                      alt={`Current design: ${saved.copy.headline || saved.title}`}
                      className="relative max-h-[520px] w-auto max-w-full rounded-lg object-contain shadow-[0_30px_60px_-25px_rgba(0,0,0,0.85)] ring-1 ring-white/15"
                    />
                  ) : (
                    <div className="relative flex flex-col items-center gap-2 text-slate-400">
                      <ImageIcon className="h-8 w-8" aria-hidden="true" />
                      <p className="text-sm">No preview image available</p>
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <a href={api.downloadUrl(saved.id, "png")} className={buttonClass("primary", "md")}>
                    <Download className="h-4.5 w-4.5" aria-hidden="true" />
                    Download PNG
                  </a>
                  <a href={api.downloadUrl(saved.id, "jpg")} className={buttonClass("secondary", "md")}>
                    <Download className="h-4.5 w-4.5" aria-hidden="true" />
                    Download JPG
                  </a>
                </div>
                <Button
                  variant="secondary"
                  onClick={handleRegenerateClick}
                  loading={regenerating}
                  disabled={busy && !regenerating}
                  leftIcon={regenerating ? undefined : RefreshCw}
                  className="mt-2.5 w-full"
                >
                  {regenerating ? "Starting regeneration…" : "Regenerate AI background"}
                </Button>

                {dirty ? (
                  <Alert tone="warning" className="mt-4">
                    Your edits aren&apos;t in the preview yet. Click <span className="font-semibold">Apply changes</span>{" "}
                    to re-compose the design and update downloads.
                  </Alert>
                ) : (
                  <p className="mt-3.5 text-center text-xs leading-relaxed text-slate-500">
                    Downloads always use the saved, full-resolution design. Regenerating keeps your copy and settings
                    but creates a brand-new AI background.
                  </p>
                )}
              </div>
            </Card>

            <Card className="hidden p-5 xl:block">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">How edits work</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
                    Applying re-composes your ad locally with Pillow — no AI call and no waiting. The current design
                    is always snapshotted first, so nothing is ever overwritten.
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Controls column */}
          <div className="min-w-0 space-y-6">
            <Card as="section" className="min-w-0 p-5 sm:p-6">
              <Tabs<EditorTab>
                ariaLabel="Customization sections"
                fullWidth
                value={tab}
                onChange={setTab}
                options={[
                  { value: "copy", label: "Copy", icon: Type },
                  { value: "design", label: "Design", icon: Palette },
                  { value: "layout", label: "Layout", icon: LayoutTemplate },
                  { value: "size", label: "Size", icon: Ruler },
                ]}
              />

              <form onSubmit={handleApply} noValidate className="mt-6">
                {/* ------------------------- COPY ------------------------- */}
                {tab === "copy" ? (
                  <div role="tabpanel" aria-label="Copy" className="space-y-5">
                    <Field
                      label="Headline"
                      htmlFor="edit-headline"
                      required
                      hint={`${current.headline.length} / 120`}
                      error={headlineError}
                    >
                      <Input
                        id="edit-headline"
                        value={current.headline}
                        onChange={(event) => update("headline", event.target.value)}
                        maxLength={120}
                        placeholder="Your main headline"
                        aria-invalid={Boolean(headlineError)}
                        disabled={saving}
                      />
                    </Field>
                    <Field
                      label="Secondary headline"
                      htmlFor="edit-secondary"
                      optional
                      hint={`${current.secondary_headline.length} / 160`}
                    >
                      <Input
                        id="edit-secondary"
                        value={current.secondary_headline}
                        onChange={(event) => update("secondary_headline", event.target.value)}
                        maxLength={160}
                        placeholder="A supporting line under the headline"
                        disabled={saving}
                      />
                    </Field>
                    <Field
                      label="Description"
                      htmlFor="edit-description"
                      optional
                      hint={`${current.description.length} / 400`}
                    >
                      <Textarea
                        id="edit-description"
                        rows={3}
                        value={current.description}
                        onChange={(event) => update("description", event.target.value)}
                        maxLength={400}
                        placeholder="Short supporting copy for your offer"
                        disabled={saving}
                      />
                    </Field>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <Field
                        label="Tagline"
                        htmlFor="edit-tagline"
                        optional
                        hint={`${current.tagline.length} / 120`}
                      >
                        <Input
                          id="edit-tagline"
                          value={current.tagline}
                          onChange={(event) => update("tagline", event.target.value)}
                          maxLength={120}
                          placeholder="e.g. Your neighbourhood café"
                          disabled={saving}
                        />
                      </Field>
                      <Field label="Call to action" htmlFor="edit-cta" optional hint={`${current.cta.length} / 60`}>
                        <Input
                          id="edit-cta"
                          value={current.cta}
                          onChange={(event) => update("cta", event.target.value)}
                          maxLength={60}
                          placeholder="e.g. Visit us today"
                          disabled={saving}
                        />
                      </Field>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-[13px] leading-relaxed text-slate-500">
                      Social caption and hashtags are generated with the ad and stay available on the results page.
                      Text is automatically wrapped, sized and truncated to fit your chosen format; shorter copy
                      usually reads best on small formats.
                    </div>
                  </div>
                ) : null}

                {/* ------------------------ DESIGN ------------------------ */}
                {tab === "design" ? (
                  <div role="tabpanel" aria-label="Design" className="space-y-7">
                    <div>
                      <p className="text-sm font-medium text-slate-800">Background mode</p>
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {BACKGROUND_MODES.map((mode) => {
                          const Icon = mode.value === "image" ? ImageIcon : mode.value === "solid" ? Layers : Palette;
                          const active = current.background_mode === mode.value;
                          return (
                            <button
                              key={mode.value}
                              type="button"
                              onClick={() => update("background_mode", mode.value)}
                              aria-pressed={active}
                              disabled={saving}
                              className={cn(
                                "relative rounded-xl border p-3.5 text-left transition-all disabled:opacity-60",
                                active
                                  ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex h-8 w-8 items-center justify-center rounded-lg",
                                  active ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500",
                                )}
                              >
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span className={cn("mt-2.5 block text-[13px] font-semibold", active ? "text-brand-900" : "text-slate-800")}>
                                {mode.label}
                              </span>
                              <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{mode.hint}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                        {BACKGROUND_HELP[current.background_mode] || BACKGROUND_HELP.image}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm font-medium text-slate-800">Colors</p>
                      <div className="mt-2.5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {current.background_mode !== "image" ? (
                          <div>
                            <p className="mb-1.5 text-xs font-medium text-slate-500">Background color</p>
                            <ColorField
                              value={isValidHex(current.background_color) ? current.background_color : "#0B1F3A"}
                              onChange={(hex) => update("background_color", hex)}
                              ariaLabel="Background color"
                            />
                          </div>
                        ) : null}
                        {current.background_mode === "gradient" ? (
                          <div>
                            <p className="mb-1.5 text-xs font-medium text-slate-500">Gradient end color</p>
                            <ColorField
                              value={isValidHex(current.background_color_2) ? current.background_color_2 : "#2563EB"}
                              onChange={(hex) => update("background_color_2", hex)}
                              ariaLabel="Gradient end color"
                            />
                          </div>
                        ) : null}
                        <div>
                          <p className="mb-1.5 text-xs font-medium text-slate-500">Text color</p>
                          <ColorField
                            value={isValidHex(current.text_color) ? current.text_color : "#FFFFFF"}
                            onChange={(hex) => update("text_color", hex)}
                            ariaLabel="Text color"
                          />
                        </div>
                        <div>
                          <p className="mb-1.5 text-xs font-medium text-slate-500">Accent color · CTA &amp; highlights</p>
                          <ColorField
                            value={isValidHex(current.accent_color) ? current.accent_color : "#2563EB"}
                            onChange={(hex) => update("accent_color", hex)}
                            ariaLabel="Accent color"
                          />
                        </div>
                      </div>
                      {colorError ? <p className="mt-2 text-xs font-medium text-rose-600">{colorError}</p> : null}
                      {lowContrast && !colorError ? (
                        <Alert tone="warning" className="mt-3.5">
                          Your text color has low contrast against the background. Choose a lighter or darker text
                          color so the ad is easy to read.
                        </Alert>
                      ) : null}
                    </div>

                    {current.background_mode === "image" ? (
                      <RangeField
                        id="edit-overlay"
                        label="Overlay darkness"
                        value={current.overlay_opacity}
                        min={0}
                        max={0.9}
                        step={0.05}
                        onChange={(value) => update("overlay_opacity", value)}
                        format={(value) => `${Math.round(value * 100)}%`}
                      />
                    ) : null}

                    <div className="border-t border-slate-100 pt-6">
                      <p className="text-sm font-medium text-slate-800">Typography</p>
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {FONT_FAMILIES.map((font) => {
                          const preview = FONT_PREVIEW[font.value] || FONT_PREVIEW.sans;
                          const active = current.font_family === font.value;
                          return (
                            <button
                              key={font.value}
                              type="button"
                              onClick={() => update("font_family", font.value)}
                              aria-pressed={active}
                              disabled={saving}
                              className={cn(
                                "relative rounded-xl border p-3 text-left transition-all disabled:opacity-60",
                                active
                                  ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                              )}
                            >
                              <span
                                className={cn(
                                  "block text-2xl leading-none text-slate-900",
                                  preview.className,
                                )}
                              >
                                Aa
                              </span>
                              <span className={cn("mt-2 block text-[13px] font-semibold", active ? "text-brand-900" : "text-slate-800")}>
                                {font.label}
                              </span>
                              <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{preview.label}</span>
                              <span className="mt-1 block text-[11px] leading-snug text-slate-400">{font.hint}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-5">
                        <RangeField
                          id="edit-font-scale"
                          label="Text size scale"
                          value={current.font_scale}
                          min={0.6}
                          max={1.6}
                          step={0.05}
                          onChange={(value) => update("font_scale", value)}
                          format={(value) => `${Math.round(value * 100)}%`}
                        />
                        <p className="mt-2 text-xs leading-relaxed text-slate-500">
                          Scales every text element together, from 60% to 160% of the layout default.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* ------------------------ LAYOUT ------------------------ */}
                {tab === "layout" ? (
                  <div role="tabpanel" aria-label="Layout" className="space-y-7">
                    <div>
                      <p className="text-sm font-medium text-slate-800">Layout</p>
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {LAYOUT_OPTIONS.map((option) => {
                          const active = current.layout === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => update("layout", option.value)}
                              aria-pressed={active}
                              disabled={saving}
                              className={cn(
                                "relative flex items-start gap-3 rounded-xl border p-3 text-left transition-all disabled:opacity-60",
                                active
                                  ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                              )}
                            >
                              <LayoutThumb layout={option.value} active={active} />
                              <span className="min-w-0 flex-1">
                                <span className={cn("block text-[13px] font-semibold", active ? "text-brand-900" : "text-slate-800")}>
                                  {option.label}
                                </span>
                                <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{option.hint}</span>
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
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                        In wide formats the composer may adapt the layout to keep copy readable; the choice below is
                        still used as the primary direction.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-5 border-t border-slate-100 pt-6 sm:grid-cols-2">
                      <div className="space-y-4">
                        <Field label="Logo placement" htmlFor="edit-logo-position">
                          <Select
                            id="edit-logo-position"
                            value={current.logo_position}
                            onChange={(event) => update("logo_position", event.target.value)}
                            disabled={saving}
                          >
                            {LOGO_POSITIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <RangeField
                          id="edit-logo-scale"
                          label="Logo size"
                          value={current.logo_scale}
                          min={0.4}
                          max={2}
                          step={0.05}
                          onChange={(value) => update("logo_scale", value)}
                          format={(value) => `${Math.round(value * 100)}%`}
                        />
                      </div>
                      <div>
                        <Field label="Product image placement" htmlFor="edit-image-position">
                          <Select
                            id="edit-image-position"
                            value={current.image_position}
                            onChange={(event) => update("image_position", event.target.value)}
                            disabled={saving}
                          >
                            {IMAGE_POSITIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <p className="mt-2 text-xs leading-relaxed text-slate-500">
                          Product photos are framed in a clean card. Use “Hide product image” for text-only layouts.
                        </p>
                      </div>
                    </div>

                    {!hasLogo || !hasProduct ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-amber-900">
                        {!hasLogo ? <p>No logo is attached to this project, so logo placement and size won&apos;t appear in the design.</p> : null}
                        {!hasProduct ? <p>No product photos are attached to this project, so product placement won&apos;t appear in the design.</p> : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* ------------------------- SIZE -------------------------- */}
                {tab === "size" ? (
                  <div role="tabpanel" aria-label="Size" className="space-y-6">
                    <div>
                      <p className="text-sm font-medium text-slate-800">Format presets</p>
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {AD_FORMATS.map((format) => {
                          const active = parsedWidth === format.width && parsedHeight === format.height;
                          const ratio = format.width / format.height;
                          const shapeWidth = ratio >= 1 ? 34 : Math.max(10, Math.round(26 * ratio));
                          const shapeHeight = ratio >= 1 ? Math.max(8, Math.round(34 / ratio)) : 26;
                          return (
                            <button
                              key={format.key}
                              type="button"
                              onClick={() => {
                                update("width", String(format.width));
                                setForm((previous) => (previous ? { ...previous, width: String(format.width), height: String(format.height) } : previous));
                              }}
                              aria-pressed={active}
                              disabled={saving}
                              className={cn(
                                "relative flex items-center gap-3 rounded-xl border p-3 text-left transition-all disabled:opacity-60",
                                active
                                  ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15"
                                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                              )}
                            >
                              <span className="flex h-11 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                                <span
                                  className={cn(
                                    "rounded-[3px] bg-gradient-to-br shadow-sm",
                                    active ? "from-brand-600 to-sky-400" : "from-slate-400 to-slate-300",
                                  )}
                                  style={{ width: shapeWidth, height: shapeHeight }}
                                  aria-hidden="true"
                                />
                              </span>
                              <span className="min-w-0">
                                <span className={cn("block text-[13px] font-semibold", active ? "text-brand-900" : "text-slate-800")}>
                                  {format.label}
                                </span>
                                <span className="mt-0.5 block font-mono text-[11px] text-slate-500">
                                  {format.width}×{format.height}
                                </span>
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

                    <div className="border-t border-slate-100 pt-6">
                      <p className="text-sm font-medium text-slate-800">Custom size</p>
                      <div className="mt-2.5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field
                          label="Width (px)"
                          htmlFor="edit-width"
                          error={current.width.trim() === "" ? "Enter a width." : undefined}
                        >
                          <Input
                            id="edit-width"
                            type="number"
                            inputMode="numeric"
                            min={320}
                            max={4096}
                            step={1}
                            value={current.width}
                            onChange={(event) => update("width", event.target.value)}
                            aria-invalid={Boolean(dimensionError)}
                            disabled={saving}
                          />
                        </Field>
                        <Field
                          label="Height (px)"
                          htmlFor="edit-height"
                          error={current.height.trim() === "" ? "Enter a height." : undefined}
                        >
                          <Input
                            id="edit-height"
                            type="number"
                            inputMode="numeric"
                            min={320}
                            max={4096}
                            step={1}
                            value={current.height}
                            onChange={(event) => update("height", event.target.value)}
                            aria-invalid={Boolean(dimensionError)}
                            disabled={saving}
                          />
                        </Field>
                      </div>
                      {dimensionError ? (
                        <Alert tone="error" className="mt-3.5">
                          {dimensionError}
                        </Alert>
                      ) : (
                        <p className="mt-3.5 text-xs leading-relaxed text-slate-500">
                          Output: <span className="font-semibold text-slate-700">{formatDimensions(parsedWidth, parsedHeight)}</span>{" "}
                          · aspect ratio {aspectRatioLabel(parsedWidth, parsedHeight)}. Width and height must be 320–4096 px
                          (max 25 megapixels). The background is resized and cropped automatically.
                        </p>
                      )}
                    </div>
                  </div>
                ) : null}

                {/* Footer actions */}
                <div className="mt-7 flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500 sm:max-w-[48%]">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" aria-hidden="true" />
                    Apply re-composes instantly and saves the previous look as a version.
                  </p>
                  <div className="flex items-center gap-2.5">
                    <Button variant="ghost" leftIcon={RotateCcw} onClick={handleReset} disabled={!dirty || saving}>
                      Reset
                    </Button>
                    <Button
                      type="submit"
                      loading={saving}
                      disabled={!canApply}
                      leftIcon={saving ? undefined : Save}
                      className="min-w-[150px]"
                    >
                      {saving ? "Applying…" : "Apply changes"}
                    </Button>
                  </div>
                </div>
              </form>
            </Card>

            {/* Version history */}
            <Card as="section" className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <History className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                      Version history
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        {versions.length}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
                      A snapshot is saved before every edit, regeneration or restore — originals are never overwritten.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={refreshVersions}
                  disabled={versionsLoading}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                  aria-label="Refresh version history"
                  title="Refresh version history"
                >
                  <RefreshCw className={cn("h-4 w-4", versionsLoading && "animate-spin")} aria-hidden="true" />
                </button>
              </div>

              <div className="mt-5">
                {versionsError ? (
                  <Alert
                    tone="error"
                    className="mb-4"
                    action={
                      <Button variant="secondary" size="sm" onClick={refreshVersions} loading={versionsLoading}>
                        Retry
                      </Button>
                    }
                  >
                    {versionsError}
                  </Alert>
                ) : null}

                {versionsLoading && versions.length === 0 ? (
                  <div className="space-y-3">
                    {[0, 1].map((index) => (
                      <div key={index} className="flex gap-3.5 rounded-xl border border-slate-200/80 p-3">
                        <Skeleton className="h-20 w-24 shrink-0" />
                        <div className="flex-1 space-y-2 py-1">
                          <Skeleton className="h-4 w-1/3" />
                          <Skeleton className="h-3 w-1/2" />
                          <Skeleton className="h-8 w-24 rounded-lg" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : sortedVersions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
                    <History className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">No versions yet</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
                      Your first edit, regeneration or restore will create a snapshot here that you can return to.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {sortedVersions.map((version) => {
                      const restoring = restoringId === version.id;
                      const headline = asString(version.copy?.headline, "");
                      return (
                        <li
                          key={version.id}
                          className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 sm:flex-row sm:items-start sm:gap-3.5"
                        >
                          <div className="flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white sm:w-28">
                            {version.image_url ? (
                              <img
                                src={version.image_url}
                                alt={`Version ${version.version_number} preview`}
                                className="h-full w-full object-contain p-1"
                                loading="lazy"
                              />
                            ) : (
                              <History className="h-5 w-5 text-slate-300" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-900">Version {version.version_number}</p>
                              <span
                                className="whitespace-nowrap text-[11px] text-slate-400"
                                title={formatDateTime(version.created_at)}
                              >
                                {timeAgo(version.created_at)}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500" title={version.note}>
                              {version.note || "Saved snapshot"}
                            </p>
                            <p className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-snug text-slate-700">
                              {headline || "Untitled variation"}
                            </p>
                            <div className="mt-2.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleRestore(version)}
                                loading={restoring}
                                disabled={restoringId !== null && !restoring ? true : saving || regenerating}
                                leftIcon={restoring ? undefined : Undo2}
                              >
                                {restoring ? "Restoring…" : "Restore this version"}
                              </Button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>

      {toast}
    </AppShell>
  );
}

/* ------------------------------------------------------------------ */
/* Layout thumbnail                                                    */
/* ------------------------------------------------------------------ */

function LayoutThumb({ layout, active }: { layout: string; active: boolean }) {
  const accent = active ? "bg-brand-500" : "bg-slate-500";
  const soft = active ? "bg-brand-300" : "bg-slate-300";
  const line = active ? "bg-brand-200" : "bg-slate-200";
  const cta = active ? "bg-brand-700" : "bg-slate-700";
  return (
    <span
      className={cn(
        "relative block h-16 w-20 shrink-0 overflow-hidden rounded-lg border",
        active ? "border-brand-200 bg-brand-50/50" : "border-slate-200 bg-slate-50",
      )}
      aria-hidden="true"
    >
      {layout === "centered" ? (
        <span className="flex h-full flex-col items-center justify-center gap-1.5">
          <span className={cn("h-2 w-10 rounded-full", accent)} />
          <span className={cn("h-1.5 w-12 rounded-full", soft)} />
          <span className={cn("h-1 w-9 rounded-full", line)} />
          <span className={cn("mt-1 h-2.5 w-8 rounded-full", cta)} />
        </span>
      ) : null}
      {layout === "split_left" ? (
        <>
          <span className={cn("absolute right-1.5 top-1.5 h-[54px] w-7 rounded-md", soft)} />
          <span className="absolute left-2 top-3.5 flex flex-col gap-1.5">
            <span className={cn("h-2 w-7 rounded-full", accent)} />
            <span className={cn("h-1.5 w-8 rounded-full", soft)} />
            <span className={cn("h-1.5 w-6 rounded-full", line)} />
            <span className={cn("mt-1 h-2.5 w-7 rounded-full", cta)} />
          </span>
        </>
      ) : null}
      {layout === "split_right" ? (
        <>
          <span className={cn("absolute left-1.5 top-1.5 h-[54px] w-7 rounded-md", soft)} />
          <span className="absolute right-2 top-3.5 flex flex-col items-end gap-1.5">
            <span className={cn("h-2 w-7 rounded-full", accent)} />
            <span className={cn("h-1.5 w-8 rounded-full", soft)} />
            <span className={cn("h-1.5 w-6 rounded-full", line)} />
            <span className={cn("mt-1 h-2.5 w-7 rounded-full", cta)} />
          </span>
        </>
      ) : null}
      {layout === "bottom_band" ? (
        <>
          <span className={cn("absolute inset-x-1.5 top-1.5 h-[30px] rounded-md", soft)} />
          <span className={cn("absolute inset-x-1.5 bottom-1.5 top-[37px] rounded-md", cta)}>
            <span className="absolute left-1.5 top-1.5 block h-1.5 w-10 rounded-full bg-white/80" />
            <span className="absolute bottom-1.5 left-1.5 block h-1.5 w-12 rounded-full bg-white/40" />
          </span>
        </>
      ) : null}
      {layout === "minimal" ? (
        <>
          <span className={cn("absolute left-2 top-2.5 h-1.5 w-5 rounded-full", accent)} />
          <span className={cn("absolute left-2 top-6 h-2 w-11 rounded-full", cta)} />
          <span className={cn("absolute left-2 top-[38px] h-1.5 w-9 rounded-full", soft)} />
          <span className={cn("absolute left-2 top-[46px] h-1.5 w-7 rounded-full", line)} />
          <span className={cn("absolute bottom-1.5 right-1.5 h-5 w-5 rounded-md", soft)} />
        </>
      ) : null}
    </span>
  );
}

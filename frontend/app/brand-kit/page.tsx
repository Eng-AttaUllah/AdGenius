"use client";

import {
  ArrowUp,
  ArrowUpRight,
  Check,
  Image as ImageIcon,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { StudioProjectSelect } from "@/components/studio/studio-project-select";
import { Alert, Badge, Button, Card, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import { FONT_FAMILIES } from "@/lib/constants";
import { cn, formatDateTime, initialsFromName } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { ProjectDetail } from "@/types";

function fontPreviewClass(value: string): string {
  if (value === "serif") return "font-serif";
  if (value === "display") return "font-display";
  return "font-sans";
}

export default function BrandKitPage() {
  const [kits, setKits] = useState<ProjectDetail[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [draftFonts, setDraftFonts] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; hint: string | null } | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const load = useCallback(async (silent = false): Promise<void> => {
    if (!silent) setLoading(true);
    try {
      const projectList = await api.listProjects();
      const withProfiles = projectList.filter((project) => Boolean(project.business_name));
      const results = await Promise.allSettled(withProfiles.map((project) => api.getProject(project.id)));
      const loaded: ProjectDetail[] = [];
      let failures = 0;
      results.forEach((result) => {
        if (result.status === "rejected") {
          failures += 1;
          return;
        }
        if (result.value.profile) loaded.push(result.value);
      });
      loaded.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      setKits(loaded);
      setSelectedId((current) => (loaded.some((item) => item.id === current) ? current : loaded[0]?.id || ""));
      setLoadError(
        failures > 0
          ? `Some brand kits couldn't be loaded${failures === 1 ? "" : " (a few profiles were unavailable)"}. Try refreshing.`
          : null,
      );
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "We couldn't load your brand kits. Please try again.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedKit = useMemo(
    () => (kits ?? []).find((kit) => kit.id === selectedId) || null,
    [kits, selectedId],
  );
  const selectedProfile = selectedKit?.profile || null;
  const savedFonts = selectedProfile?.brand_fonts || [];
  const savedProfileUpdatedAt = selectedProfile?.updated_at || "";

  useEffect(() => {
    setDraftFonts(selectedProfile?.brand_fonts || []);
    setSaveError(null);
  }, [selectedId, savedProfileUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSaveError(null);
    setSaveNotice(null);
  }, [selectedId]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const dirty = draftFonts.join("|") !== savedFonts.join("|");

  const toggleFont = (value: string) => {
    setSaveError(null);
    setSaveNotice(null);
    setDraftFonts((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value].slice(0, FONT_FAMILIES.length),
    );
  };

  const makeDefaultFont = (value: string) => {
    setSaveError(null);
    setSaveNotice(null);
    setDraftFonts((current) => [value, ...current.filter((item) => item !== value)]);
  };

  const handleSaveFonts = async () => {
    if (!selectedKit) return;
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      const response = await api.updateProfile({
        project_id: selectedKit.id,
        brand_fonts: draftFonts,
        regenerate_strategy: false,
      });
      const updatedProfile = response.profile;
      setKits(
        (current) =>
          current?.map((item) =>
            item.id === selectedKit.id
              ? { ...item, profile: updatedProfile, updated_at: updatedProfile.updated_at }
              : item,
          ) ?? current,
      );
      const savedBrandFonts = updatedProfile.brand_fonts || [];
      const defaultFont = savedBrandFonts[0];
      setSaveNotice(
        savedBrandFonts.length > 0 && defaultFont
          ? `Brand fonts saved. New ads for ${updatedProfile.business_name || selectedKit.name} will use ${
              FONT_FAMILIES.find((font) => font.value === defaultFont)?.label || defaultFont
            } as the default font.`
          : "Brand fonts cleared. New ads will use a font that matches the visual style.",
      );
    } catch (err) {
      const apiError =
        err instanceof ApiError ? err : new ApiError("We couldn't save brand fonts. Please try again.", "ERROR", 0);
      setSaveError({ message: apiError.message, hint: errorHint(apiError.code) });
    } finally {
      setSaving(false);
    }
  };

  const profile = selectedProfile;
  const identity = (profile?.brand_identity || {}) as Record<string, unknown>;
  const website = typeof identity.website === "string" ? identity.website : "";
  const colors = (profile?.brand_colors || []).filter((color) => /^#[0-9a-fA-F]{6}$/.test(color));
  const assets = selectedKit?.assets || [];
  const logo = assets.find((asset) => asset.kind === "logo") || null;
  const otherAssets = assets.filter((asset) => asset.kind !== "logo");
  const selectedFontObjects = draftFonts
    .map((value) => FONT_FAMILIES.find((font) => font.value === value))
    .filter((font): font is (typeof FONT_FAMILIES)[number] => Boolean(font));

  return (
    <AppShell>
      <div className="space-y-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              Workspace
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Brand Kit
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Every brand&apos;s colors, logos, fonts and key details in one place. Choose up to three brand fonts per
              business — the first one becomes the default for newly generated ads.
            </p>
          </div>
          <Link href="/create" className={buttonClass("primary", "md", "shrink-0 self-start lg:self-auto")}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Create New Ad
          </Link>
        </div>

        {loading && !kits ? (
          <div className="space-y-6">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
              <Skeleton className="h-[560px] w-full rounded-2xl" />
              <Skeleton className="h-[380px] w-full rounded-2xl" />
            </div>
          </div>
        ) : loadError && !kits ? (
          <Alert
            tone="error"
            title="We couldn't load your brand kits"
            action={
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            {loadError}
          </Alert>
        ) : !kits || kits.length === 0 ? (
          <EmptyState
            icon={Palette}
            title="No brand kits yet"
            description="Brand kits are built from your business profiles. Create your first business and its colors, logo and details will be collected here."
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
                    projects={kits}
                    value={selectedId}
                    onChange={(value) => {
                      setSelectedId(value);
                      setSaveError(null);
                      setSaveNotice(null);
                    }}
                    disabled={saving}
                    label="Brand"
                    hint={`${kits.length} ${kits.length === 1 ? "brand" : "brands"}`}
                    id="brand-kit-select"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => void handleManualRefresh()}
                  loading={refreshing}
                  leftIcon={refreshing ? undefined : RefreshCw}
                  className="shrink-0"
                >
                  Refresh
                </Button>
              </div>
            </Card>

            {loadError ? (
              <Alert
                tone="warning"
                title="Some brand kits couldn't be refreshed"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void handleManualRefresh()}>
                    Try again
                  </Button>
                }
              >
                {loadError}
              </Alert>
            ) : null}

            {selectedKit && profile ? (
              <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
                <div className="min-w-0 space-y-6">
                  <Card className="overflow-hidden">
                    <div className="relative border-b border-slate-100 bg-gradient-to-br from-ink via-ink-700 to-brand-800 px-6 py-7 text-white sm:px-8">
                      <div
                        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl"
                        aria-hidden="true"
                      />
                      <div className="relative flex flex-wrap items-start justify-between gap-5">
                        <div className="flex min-w-0 items-center gap-4">
                          <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/10 font-display text-xl font-extrabold text-white backdrop-blur">
                            {logo ? (
                              <img
                                src={logo.url}
                                alt={`${profile.business_name} logo`}
                                className="h-full w-full object-contain p-2"
                              />
                            ) : (
                              initialsFromName(profile.business_name)
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">
                              Brand kit
                            </p>
                            <h2 className="mt-1 truncate font-display text-2xl font-extrabold tracking-tight">
                              {profile.business_name}
                            </h2>
                            <p className="mt-0.5 truncate text-sm text-slate-300">
                              {profile.category}
                              {profile.brand_tone ? ` · ${profile.brand_tone}` : ""}
                            </p>
                          </div>
                        </div>
                        <Link
                          href={`/projects/${selectedKit.id}`}
                          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-[13px] font-semibold text-white transition hover:bg-white/10"
                        >
                          Edit full profile
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                      {profile.description ? (
                        <p className="relative mt-5 max-w-2xl text-sm leading-relaxed text-slate-300">
                          {profile.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="p-6 sm:p-8">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                            <Type className="h-4.5 w-4.5" aria-hidden="true" />
                          </span>
                          <div>
                            <h3 className="font-display text-lg font-bold text-slate-900">Brand fonts</h3>
                            <p className="text-xs text-slate-500">
                              Select up to {FONT_FAMILIES.length}. The first selected font is the default for new ads.
                            </p>
                          </div>
                        </div>
                        {selectedFontObjects.length > 0 ? (
                          <Badge tone="blue">
                            {selectedFontObjects.length} of {FONT_FAMILIES.length} selected
                          </Badge>
                        ) : (
                          <Badge tone="slate">Style default</Badge>
                        )}
                      </div>

                      {saveError ? (
                        <Alert tone="error" title="We couldn't save brand fonts" className="mt-5">
                          <p>{saveError.message}</p>
                          {saveError.hint ? <p className="mt-1.5 text-[13px] opacity-90">{saveError.hint}</p> : null}
                        </Alert>
                      ) : null}

                      {saveNotice ? (
                        <Alert
                          tone="success"
                          title={saveNotice}
                          className="mt-5"
                          action={
                            <button
                              type="button"
                              onClick={() => setSaveNotice(null)}
                              className="rounded-lg p-1 text-emerald-700/70 transition hover:bg-emerald-100 hover:text-emerald-900"
                              aria-label="Dismiss notification"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          }
                        />
                      ) : null}

                      <div className="mt-5 space-y-3">
                        {FONT_FAMILIES.map((font) => {
                          const selectedIndex = draftFonts.indexOf(font.value);
                          const selected = selectedIndex >= 0;
                          return (
                            <div
                              key={font.value}
                              className={cn(
                                "flex flex-col gap-3 rounded-2xl border p-3.5 transition sm:flex-row sm:items-center",
                                selected
                                  ? "border-brand-300 bg-brand-50/50 ring-2 ring-brand-500/10"
                                  : "border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50/60",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => toggleFont(font.value)}
                                aria-pressed={selected}
                                disabled={saving}
                                className="flex min-w-0 flex-1 items-center gap-3.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <span
                                  className={cn(
                                    "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-lg font-bold",
                                    fontPreviewClass(font.value),
                                    selected
                                      ? "border-brand-200 bg-white text-brand-700 shadow-sm"
                                      : "border-slate-200 bg-slate-50 text-slate-600",
                                  )}
                                  aria-hidden="true"
                                >
                                  Aa
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-2">
                                    <span className={cn("text-sm font-semibold text-slate-900", fontPreviewClass(font.value))}>
                                      {font.label}
                                    </span>
                                    {selected ? (
                                      <Badge tone={selectedIndex === 0 ? "blue" : "slate"}>
                                        {selectedIndex === 0 ? "Default font" : `Option ${selectedIndex + 1}`}
                                      </Badge>
                                    ) : null}
                                  </span>
                                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                                    {font.hint}
                                  </span>
                                </span>
                                <span
                                  className={cn(
                                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition",
                                    selected
                                      ? "border-brand-600 bg-brand-600 text-white"
                                      : "border-slate-300 bg-white text-transparent",
                                  )}
                                  aria-hidden="true"
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                </span>
                              </button>
                              {selected && selectedIndex > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => makeDefaultFont(font.value)}
                                  disabled={saving}
                                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                  Make default
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs leading-relaxed text-slate-500">
                          {draftFonts.length > 0 ? (
                            <>
                              New ads will use{" "}
                              <span className="font-semibold text-slate-700">
                                {selectedFontObjects[0]?.label || draftFonts[0]}
                              </span>{" "}
                              first. Every ad can still override its font while editing.
                            </>
                          ) : (
                            "With no fonts selected, new ads pick a font that matches the chosen visual style."
                          )}
                        </p>
                        <div className="flex shrink-0 items-center gap-2">
                          {dirty ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setDraftFonts(savedFonts);
                                setSaveError(null);
                                setSaveNotice(null);
                              }}
                              disabled={saving}
                              leftIcon={RotateCcw}
                            >
                              Reset
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            onClick={() => void handleSaveFonts()}
                            loading={saving}
                            disabled={!dirty}
                            leftIcon={saving ? undefined : Save}
                            className="min-w-[132px]"
                          >
                            {saving ? "Saving…" : "Save fonts"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>

                  <Card className="p-6 sm:p-8">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <Palette className="h-4.5 w-4.5" aria-hidden="true" />
                        </span>
                        <div>
                          <h3 className="font-display text-lg font-bold text-slate-900">Color palette</h3>
                          <p className="text-xs text-slate-500">Colors used in generated ad backgrounds and accents.</p>
                        </div>
                      </div>
                      <Link
                        href={`/projects/${selectedKit.id}`}
                        className="shrink-0 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                      >
                        Edit colors
                      </Link>
                    </div>
                    {colors.length > 0 ? (
                      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {colors.map((color, index) => (
                          <div
                            key={`${color}-${index}`}
                            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                          >
                            <div className="h-16 w-full" style={{ backgroundColor: color }} />
                            <div className="px-3 py-2">
                              <p className="font-mono text-xs font-semibold text-slate-700">{color.toUpperCase()}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-500">
                        No brand colors saved yet. Add them in the business profile and they&apos;ll appear here.
                      </p>
                    )}
                  </Card>
                </div>

                <aside className="min-w-0 space-y-6">
                  <Card className="p-6">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <ImageIcon className="h-4.5 w-4.5" aria-hidden="true" />
                        </span>
                        <h3 className="font-display text-base font-bold text-slate-900">Logo &amp; images</h3>
                      </div>
                      <span className="text-xs text-slate-500">{assets.length} total</span>
                    </div>

                    <div className="mt-5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Logo</p>
                      {logo ? (
                        <div className="mt-2 flex h-28 items-center justify-center rounded-xl border border-slate-200 bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%),linear-gradient(-45deg,#f1f5f9_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f1f5f9_75%),linear-gradient(-45deg,transparent_75%,#f1f5f9_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] p-4">
                          <img
                            src={logo.url}
                            alt={`${profile.business_name} logo`}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="mt-2 flex h-24 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center">
                          <ImageIcon className="h-5 w-5 text-slate-300" aria-hidden="true" />
                          <p className="mt-1.5 text-xs text-slate-500">No logo uploaded yet</p>
                        </div>
                      )}
                    </div>

                    {otherAssets.length > 0 ? (
                      <div className="mt-5">
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                          Product &amp; other images
                        </p>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          {otherAssets.slice(0, 6).map((asset) => (
                            <div
                              key={asset.id}
                              className="aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                              title={asset.original_name}
                            >
                              <img
                                src={asset.url}
                                alt={asset.original_name}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            </div>
                          ))}
                        </div>
                        {otherAssets.length > 6 ? (
                          <p className="mt-2 text-xs text-slate-500">+{otherAssets.length - 6} more images</p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-4 text-xs leading-relaxed text-slate-500">
                        Upload product photos and extra imagery in the project profile to include them in ads.
                      </p>
                    )}
                  </Card>

                  <Card className="p-6">
                    <h3 className="font-display text-base font-bold text-slate-900">Business snapshot</h3>
                    <dl className="mt-4 space-y-3.5 text-sm">
                      <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Tone</dt>
                        <dd className="mt-1 text-slate-700">{profile.brand_tone || "Not set"}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                          Target audience
                        </dt>
                        <dd className="mt-1.5 flex flex-wrap gap-1.5">
                          {(profile.target_audience || []).length > 0 ? (
                            profile.target_audience.slice(0, 6).map((item, index) => (
                              <span
                                key={`${item}-${index}`}
                                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600"
                              >
                                {item}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-500">Not set</span>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                          Main selling points
                        </dt>
                        <dd className="mt-1">
                          {(profile.unique_selling_points || []).length > 0 ? (
                            <ul className="space-y-1.5 text-[13px] leading-relaxed text-slate-600">
                              {profile.unique_selling_points.slice(0, 4).map((point, index) => (
                                <li key={`${point}-${index}`} className="flex gap-2">
                                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
                                  {point}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-sm text-slate-500">Not set</span>
                          )}
                        </dd>
                      </div>
                      {website ? (
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Website</dt>
                          <dd className="mt-1 truncate">
                            <a
                              href={website.startsWith("http") ? website : `https://${website}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[13px] font-medium text-brand-700 underline-offset-2 hover:underline"
                            >
                              {website}
                            </a>
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                    {profile.updated_at ? (
                      <p className="mt-5 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
                        Brand kit updated {formatDateTime(profile.updated_at)}
                      </p>
                    ) : null}
                  </Card>
                </aside>
              </div>
            ) : null}
          </>
        )}
      </div>
    </AppShell>
  );
}

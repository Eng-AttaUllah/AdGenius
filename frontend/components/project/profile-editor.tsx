"use client";

import {
  Building2,
  Check,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import {
  Alert,
  Button,
  Card,
  ColorField,
  Field,
  Input,
  Select,
  TagInput,
  Textarea,
} from "@/components/ui";
import { BUSINESS_CATEGORIES, FONT_FAMILIES, SUGGESTED_BRAND_PALETTES } from "@/lib/constants";
import { isValidHex } from "@/lib/utils";
import { ApiError, errorHint } from "@/services/api";
import type { AnalysisResponse, BusinessProfile, UpdateProfilePayload } from "@/types";

type FormState = {
  business_name: string;
  category: string;
  description: string;
  products: string[];
  services: string[];
  target_audience: string[];
  brand_colors: string[];
  unique_selling_points: string[];
  brand_tone: string;
  brand_fonts: string[];
  marketing_opportunities: string[];
  suggested_advertising_strategy: string;
};

function fromProfile(profile: BusinessProfile): FormState {
  return {
    business_name: profile.business_name || "",
    category: profile.category || "Other",
    description: profile.description || "",
    products: profile.products || [],
    services: profile.services || [],
    target_audience: profile.target_audience || [],
    brand_colors: (profile.brand_colors || []).filter((color) => isValidHex(color)),
    unique_selling_points: profile.unique_selling_points || [],
    brand_tone: profile.brand_tone || "",
    brand_fonts: profile.brand_fonts || [],
    marketing_opportunities: profile.marketing_opportunities || [],
    suggested_advertising_strategy: profile.suggested_advertising_strategy || "",
  };
}

const COLOR_DEFAULTS = ["#0B1F3A", "#2563EB", "#F59E0B", "#10B981", "#EC4899", "#7C3AED"];

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Building2;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-slate-100 pt-6 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">{title}</h3>
          {description ? <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{description}</p> : null}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function ProfileEditor({
  profile,
  onSave,
}: {
  profile: BusinessProfile;
  onSave: (payload: Omit<UpdateProfilePayload, "project_id">) => Promise<AnalysisResponse>;
}) {
  const [form, setForm] = useState<FormState>(() => fromProfile(profile));
  const [regenerate, setRegenerate] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "warning" | "error"; title: string; message: string; hint?: string | null } | null>(null);

  useEffect(() => {
    setForm(fromProfile(profile));
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.updated_at]);

  const baseline = fromProfile(profile);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key as string]) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  };

  const addColor = () => {
    if (form.brand_colors.length >= 6) return;
    const next =
      COLOR_DEFAULTS.find((color) => !form.brand_colors.some((existing) => existing.toUpperCase() === color)) ??
      "#334155";
    update("brand_colors", [...form.brand_colors, next]);
  };

  const reset = () => {
    setForm(fromProfile(profile));
    setErrors({});
    setNotice(null);
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!form.business_name.trim()) next.business_name = "Business name can't be empty.";
    if (form.business_name.trim().length > 200) next.business_name = "Keep the name under 200 characters.";
    if (form.description.trim().length < 10) next.description = "Describe your business in at least 10 characters.";
    if (form.brand_colors.some((color) => !isValidHex(color))) {
      next.brand_colors = "Every brand color must be a valid 6-digit hex code, e.g. #0B1F3A.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (!validate()) {
      setNotice({
        tone: "error",
        title: "Check the highlighted fields",
        message: "A few details need a quick fix before saving.",
      });
      return;
    }

    setSaving(true);
    try {
      const response = await onSave({
        business_name: form.business_name.trim(),
        category: form.category,
        description: form.description.trim(),
        products: form.products,
        services: form.services,
        target_audience: form.target_audience,
        brand_colors: form.brand_colors.map((color) => color.toUpperCase()),
        unique_selling_points: form.unique_selling_points,
        brand_tone: form.brand_tone.trim(),
        brand_fonts: form.brand_fonts,
        marketing_opportunities: form.marketing_opportunities,
        suggested_advertising_strategy: form.suggested_advertising_strategy.trim(),
        regenerate_strategy: regenerate,
      });
      if (response.warning) {
        setNotice({ tone: "warning", title: "Saved, but the plan didn't refresh", message: response.warning });
      } else {
        setNotice({
          tone: "success",
          title: "Profile saved",
          message: regenerate
            ? "Your edits are saved and your ad plan has been refreshed."
            : "Your edits are saved. Your existing ad plan was kept.",
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setNotice({ tone: "error", title: "We couldn't save your changes", message: err.message, hint: errorHint(err.code) });
      } else {
        setNotice({
          tone: "error",
          title: "We couldn't save your changes",
          message: "Something went wrong. Please try again.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card as="section" className="min-w-0 p-6 sm:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-sky-500 text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.8)]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Business profile</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              This is what AdGenius knows about your business. Fix anything that looks off. Your plan, copy and ads
              are built from these details.
            </p>
          </div>
        </div>
        {dirty ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            Unsaved changes
          </span>
        ) : null}
      </div>

      {notice ? (
        <Alert tone={notice.tone} title={notice.title} className="mt-5">
          <p>{notice.message}</p>
          {notice.hint ? <p className="mt-1 text-[13px] opacity-90">{notice.hint}</p> : null}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-6">
        <Section icon={Building2} title="Basics" description="Name, category and a clear description of what you do.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Business name" htmlFor="profile-name" required error={errors.business_name}>
              <Input
                id="profile-name"
                value={form.business_name}
                onChange={(event) => update("business_name", event.target.value)}
                maxLength={200}
                disabled={saving}
                aria-invalid={Boolean(errors.business_name)}
              />
            </Field>
            <Field label="Category" htmlFor="profile-category" error={errors.category}>
              <Select
                id="profile-category"
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
                disabled={saving}
              >
                {!BUSINESS_CATEGORIES.includes(form.category as (typeof BUSINESS_CATEGORIES)[number]) ? (
                  <option value={form.category}>{form.category || "Other"}</option>
                ) : null}
                {BUSINESS_CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="mt-4">
            <Field
              label="Description"
              htmlFor="profile-description"
              required
              hint={`${form.description.trim().length} / 5000`}
              error={errors.description}
            >
              <Textarea
                id="profile-description"
                rows={4}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                maxLength={5000}
                disabled={saving}
                aria-invalid={Boolean(errors.description)}
              />
            </Field>
          </div>
          <div className="mt-4 sm:max-w-md">
            <Field label="How your brand sounds" htmlFor="profile-tone" optional>
              <Input
                id="profile-tone"
                value={form.brand_tone}
                onChange={(event) => update("brand_tone", event.target.value)}
                placeholder="e.g. Warm, playful, premium"
                maxLength={120}
                disabled={saving}
              />
            </Field>
          </div>
        </Section>

        <Section icon={Users} title="Offerings and audience" description="Products, services, who you serve and what makes you different.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Products" htmlFor="profile-products" optional>
              <TagInput id="profile-products" value={form.products} onChange={(value) => update("products", value)} disabled={saving} />
            </Field>
            <Field label="Services" htmlFor="profile-services" optional>
              <TagInput id="profile-services" value={form.services} onChange={(value) => update("services", value)} disabled={saving} />
            </Field>
            <Field label="Who you want to reach" htmlFor="profile-audience" optional>
              <TagInput id="profile-audience" value={form.target_audience} onChange={(value) => update("target_audience", value)} disabled={saving} />
            </Field>
            <Field label="What sets you apart" htmlFor="profile-usps" optional>
              <TagInput
                id="profile-usps"
                value={form.unique_selling_points}
                onChange={(value) => update("unique_selling_points", value)}
                disabled={saving}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="What we can promote"
                htmlFor="profile-opportunities"
                optional
                hint="Ideas we can use in your ads"
              >
                <TagInput
                  id="profile-opportunities"
                  value={form.marketing_opportunities}
                  onChange={(value) => update("marketing_opportunities", value)}
                  placeholder="e.g. Weekend brunch crowd, local partnerships"
                  disabled={saving}
                />
              </Field>
            </div>
          </div>
        </Section>

        <Section icon={Palette} title="Brand colors" description="Used for backgrounds, accents and buttons. The first is primary, the second is accent.">
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_BRAND_PALETTES.map((palette) => {
              const selected =
                form.brand_colors.length === palette.colors.length &&
                palette.colors.every((color, index) => form.brand_colors[index]?.toUpperCase() === color);
              return (
                <button
                  key={palette.name}
                  type="button"
                  onClick={() => update("brand_colors", palette.colors)}
                  aria-pressed={selected}
                  disabled={saving}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                    selected
                      ? "border-brand-300 bg-brand-50 text-brand-800 ring-2 ring-brand-500/15"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex -space-x-1" aria-hidden="true">
                    {palette.colors.map((color) => (
                      <span key={color} className="h-4 w-4 rounded-full border border-white shadow-sm" style={{ backgroundColor: color }} />
                    ))}
                  </span>
                  {palette.name}
                  {selected ? <Check className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          <div className="mt-5 space-y-3">
            {form.brand_colors.length === 0 ? (
              <p className="text-sm text-slate-500">No brand colors set. Add one to guide your ad palette.</p>
            ) : null}
            {form.brand_colors.map((color, index) => (
              <div key={index} className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-xs font-medium text-slate-500">
                  {index === 0 ? "Primary" : index === 1 ? "Accent" : `Color ${index + 1}`}
                </span>
                <ColorField
                  value={color}
                  onChange={(next) => update("brand_colors", form.brand_colors.map((item, i) => (i === index ? next : item)))}
                  ariaLabel={index === 0 ? "Primary brand color" : `Brand color ${index + 1}`}
                />
                <button
                  type="button"
                  onClick={() => update("brand_colors", form.brand_colors.filter((_, i) => i !== index))}
                  disabled={saving}
                  className="ml-auto rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  aria-label={`Remove brand color ${index + 1}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          {errors.brand_colors ? <p className="mt-2 text-xs font-medium text-rose-600">{errors.brand_colors}</p> : null}
          <div className="mt-4">
            <Button variant="secondary" size="sm" leftIcon={Plus} onClick={addColor} disabled={form.brand_colors.length >= 6 || saving}>
              Add color
            </Button>
          </div>
        </Section>

        <Section icon={Type} title="Brand fonts" description="Pick the type styles that fit your brand. The first one becomes the default for new ads.">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {FONT_FAMILIES.map((font) => {
              const index = form.brand_fonts.indexOf(font.value);
              const selected = index >= 0;
              return (
                <button
                  key={font.value}
                  type="button"
                  aria-pressed={selected}
                  disabled={saving}
                  onClick={() => {
                    if (selected) {
                      update("brand_fonts", form.brand_fonts.filter((value) => value !== font.value));
                    } else if (form.brand_fonts.length < FONT_FAMILIES.length) {
                      update("brand_fonts", [...form.brand_fonts, font.value]);
                    }
                  }}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition disabled:opacity-60 ${
                    selected
                      ? "border-brand-300 bg-brand-50/70 ring-2 ring-brand-500/15"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className={`text-sm font-bold ${font.value === "serif" ? "font-serif" : "font-sans"}`}>
                      {font.label}
                    </span>
                    {selected ? (
                      <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                        {index === 0 ? "Primary" : `Font ${index + 1}`}
                      </span>
                    ) : (
                      <span className="h-4 w-4 rounded-full border border-slate-300" aria-hidden="true" />
                    )}
                  </span>
                  <span className="mt-1 text-[11px] leading-snug text-slate-500">{font.hint}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            {form.brand_fonts.length > 0
              ? `Ad layouts default to ${form.brand_fonts
                  .map((value) => FONT_FAMILIES.find((font) => font.value === value)?.label || value)
                  .join(" → ")}. You can still change the font on each individual ad.`
              : "No brand fonts chosen yet. Ads will use a font that matches the visual style you pick."}
          </p>
        </Section>

        <Section icon={Sparkles} title="Ad plan summary" description="A short summary shown on the project page.">
          <Field label="Ad plan summary" htmlFor="profile-strategy" optional>
            <Textarea
              id="profile-strategy"
              rows={3}
              value={form.suggested_advertising_strategy}
              onChange={(event) => update("suggested_advertising_strategy", event.target.value)}
              maxLength={2000}
              disabled={saving}
            />
          </Field>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <input
              type="checkbox"
              checked={regenerate}
              onChange={(event) => setRegenerate(event.target.checked)}
              disabled={saving}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-brand-600"
            />
            <span>
              <span className="block text-sm font-semibold text-slate-800">Refresh the plan when saving</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                Helpful after changing your description, audience, products or colors. Takes a few extra seconds.
              </span>
            </span>
          </label>
        </Section>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-end">
          <Button variant="ghost" leftIcon={RotateCcw} onClick={reset} disabled={!dirty || saving}>
            Reset changes
          </Button>
          <Button type="submit" loading={saving} leftIcon={saving ? undefined : Save} className="sm:min-w-[190px]">
            {saving ? (regenerate ? "Saving and refreshing…" : "Saving…") : "Save changes"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

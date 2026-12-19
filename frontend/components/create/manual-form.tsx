"use client";

import {
  Building2,
  Check,
  ImagePlus,
  Loader2,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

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
  buttonClass,
} from "@/components/ui";
import {
  ACCEPTED_IMAGE_TYPES,
  BUSINESS_CATEGORIES,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  SUGGESTED_BRAND_PALETTES,
} from "@/lib/constants";
import { cn, formatBytes, isValidHex } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { Asset, CreateProfilePayload } from "@/types";

type UploadKind = "logo" | "product" | "other";
type UploadedAssets = Record<UploadKind, Asset[]>;

const COLOR_DEFAULTS = ["#0B1F3A", "#2563EB", "#F59E0B", "#10B981", "#EC4899", "#7C3AED"];

function SectionTitle({
  icon: Icon,
  step,
  title,
  description,
}: {
  icon: typeof Building2;
  step: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex items-start gap-3.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Step {step}</p>
        <h2 className="font-display text-lg font-bold text-slate-900">{title}</h2>
        {description ? <p className="mt-1 text-sm leading-relaxed text-slate-500">{description}</p> : null}
      </div>
    </div>
  );
}

function UploadBox({
  kind,
  label,
  description,
  multiple,
  assets,
  uploading,
  disabled,
  onAdd,
  onRemove,
}: {
  kind: UploadKind;
  label: string;
  description: string;
  multiple: boolean;
  assets: Asset[];
  uploading: boolean;
  disabled: boolean;
  onAdd: (kind: UploadKind, files: File[]) => void;
  onRemove: (kind: UploadKind, assetId: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const atLimit = multiple ? assets.length >= MAX_UPLOAD_FILES : assets.length >= 1;

  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{description}</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple={multiple}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) onAdd(kind, files);
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || disabled || atLimit}
          className={buttonClass("secondary", "sm", "shrink-0")}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="h-4 w-4" aria-hidden="true" />
          )}
          {uploading ? "Uploading…" : atLimit ? (multiple ? "Limit reached" : "Uploaded") : assets.length > 0 ? "Add more" : "Upload"}
        </button>
      </div>

      {assets.length > 0 ? (
        <div className={cn("mt-3.5 grid gap-2.5", multiple ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3")}>
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              title={`${asset.original_name} · ${formatBytes(asset.size_bytes)}`}
            >
              <div className="flex aspect-[4/3] items-center justify-center bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-1.5">
                <img
                  src={asset.url}
                  alt={`Uploaded ${kind}: ${asset.original_name}`}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="border-t border-slate-100 px-2 py-1.5">
                <p className="truncate text-[11px] font-medium text-slate-600">{asset.original_name}</p>
                <p className="text-[10px] text-slate-400">
                  {asset.width && asset.height ? `${asset.width}×${asset.height}` : formatBytes(asset.size_bytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(kind, asset.id)}
                disabled={disabled}
                className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-white/95 text-slate-500 opacity-0 shadow-sm ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 group-hover:opacity-100"
                aria-label={`Remove ${asset.original_name}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ManualBusinessForm({
  onSubmit,
  busy,
}: {
  onSubmit: (payload: CreateProfilePayload) => Promise<void>;
  busy: boolean;
}) {
  const [businessName, setBusinessName] = useState("");
  const [category, setCategory] = useState("Other");
  const [description, setDescription] = useState("");
  const [brandTone, setBrandTone] = useState("");
  const [products, setProducts] = useState<string[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [targetAudience, setTargetAudience] = useState<string[]>([]);
  const [sellingPoints, setSellingPoints] = useState<string[]>([]);
  const [marketingDetails, setMarketingDetails] = useState("");
  const [brandColors, setBrandColors] = useState<string[]>(["#0B1F3A", "#2563EB"]);
  const [assets, setAssets] = useState<UploadedAssets>({ logo: [], product: [], other: [] });
  const [uploading, setUploading] = useState<Record<UploadKind, boolean>>({
    logo: false,
    product: false,
    other: false,
  });
  const [uploadNotice, setUploadNotice] = useState<{ tone: "info" | "error"; message: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<{ message: string; hint: string | null } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const anyUploading = uploading.logo || uploading.product || uploading.other;
  const locked = busy || submitting;

  const clearError = (field: string) => {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleAddFiles = async (kind: UploadKind, incoming: File[]) => {
    setUploadNotice(null);
    if (kind === "logo") {
      incoming = incoming.slice(0, 1);
    } else {
      const remaining = MAX_UPLOAD_FILES - assets[kind].length;
      if (remaining <= 0) {
        setUploadNotice({ tone: "info", message: `You can upload up to ${MAX_UPLOAD_FILES} images in this category.` });
        return;
      }
      incoming = incoming.slice(0, remaining);
    }

    const accepted: File[] = [];
    const rejected: string[] = [];
    for (const file of incoming) {
      const typeOk = file.type ? ACCEPTED_IMAGE_TYPES.includes(file.type) : /\.(png|jpe?g|webp)$/i.test(file.name);
      if (!typeOk) {
        rejected.push(`${file.name}: use PNG, JPG or WEBP.`);
      } else if (file.size === 0) {
        rejected.push(`${file.name}: the file is empty.`);
      } else if (file.size > MAX_UPLOAD_BYTES) {
        rejected.push(`${file.name}: larger than the 12 MB limit.`);
      } else {
        accepted.push(file);
      }
    }

    if (rejected.length && !accepted.length) {
      setUploadNotice({ tone: "error", message: rejected.slice(0, 3).join(" ") });
      return;
    }

    setUploading((current) => ({ ...current, [kind]: true }));
    try {
      const response = await api.uploadImages(accepted, kind);
      setAssets((current) => ({
        ...current,
        [kind]: kind === "logo" ? response.assets.slice(0, 1) : [...current[kind], ...response.assets],
      }));
      if (rejected.length) {
        setUploadNotice({ tone: "info", message: `Some files were skipped. ${rejected.slice(0, 2).join(" ")}` });
      }
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "We could not upload those images. Please try again.";
      setUploadNotice({ tone: "error", message });
    } finally {
      setUploading((current) => ({ ...current, [kind]: false }));
    }
  };

  const handleRemoveAsset = (kind: UploadKind, assetId: string) => {
    setAssets((current) => ({ ...current, [kind]: current[kind].filter((asset) => asset.id !== assetId) }));
  };

  const applyPalette = (colors: string[]) => {
    setBrandColors(colors);
    clearError("brand_colors");
  };

  const updateColor = (index: number, value: string) => {
    setBrandColors((current) => current.map((color, i) => (i === index ? value : color)));
    clearError("brand_colors");
  };

  const addColor = () => {
    if (brandColors.length >= 6) return;
    const next = COLOR_DEFAULTS.find((color) => !brandColors.some((c) => c.toUpperCase() === color)) ?? "#334155";
    setBrandColors((current) => [...current, next]);
  };

  const removeColor = (index: number) => {
    if (brandColors.length <= 1) {
      setBrandColors([]);
      return;
    }
    setBrandColors((current) => current.filter((_, i) => i !== index));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!businessName.trim()) next.business_name = "Enter your business name.";
    if (businessName.trim().length > 200) next.business_name = "Keep the business name under 200 characters.";
    if (!BUSINESS_CATEGORIES.includes(category as (typeof BUSINESS_CATEGORIES)[number])) {
      next.category = "Choose the category that fits best.";
    }
    if (description.trim().length < 10) {
      next.description = "Write at least 10 characters so the AI can understand what your business offers.";
    }
    if (brandColors.some((color) => !isValidHex(color))) {
      next.brand_colors = "Every brand color must be a valid hex code such as #0B1F3A.";
    }
    if (anyUploading) next.uploads = "Please wait for your image uploads to finish.";
    if (marketingDetails.length > 2000) next.marketing_details = "Keep marketing details under 2,000 characters.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setSubmitError({ message: "Please fix the highlighted fields before continuing.", hint: null });
      document.getElementById("manual-form-top")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    const payload: CreateProfilePayload = {
      business_name: businessName.trim(),
      category,
      description: description.trim(),
      products,
      services,
      target_audience: targetAudience,
      brand_colors: brandColors.map((color) => color.toUpperCase()),
      unique_selling_points: sellingPoints,
      brand_tone: brandTone.trim(),
      marketing_details: marketingDetails.trim(),
      asset_ids: [...assets.logo, ...assets.product, ...assets.other].map((asset) => asset.id),
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError({ message: err.message, hint: errorHint(err.code) });
        if (err.fields?.length) {
          const fieldErrors: Record<string, string> = {};
          for (const field of err.fields) {
            const normalized = field.split(".")[0].replace(/^body\//, "");
            if (normalized) fieldErrors[normalized] = "Please check this field.";
          }
          setErrors((current) => ({ ...current, ...fieldErrors }));
        }
      } else {
        setSubmitError({ message: "Something went wrong while creating your profile. Please try again.", hint: null });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6" id="manual-form-top">
      {submitError ? (
        <Alert tone="error" title="We couldn't create your profile">
          <p>{submitError.message}</p>
          {submitError.hint ? <p className="mt-1.5 text-[13px] opacity-90">{submitError.hint}</p> : null}
        </Alert>
      ) : null}

      {/* 1. Basics */}
      <Card className="p-6 sm:p-8">
        <SectionTitle
          step="1"
          icon={Building2}
          title="Business basics"
          description="Tell us who you are and what you do. Only enter details you know are accurate — the AI never invents offers or claims."
        />
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Business name" htmlFor="business-name" required error={errors.business_name}>
            <Input
              id="business-name"
              value={businessName}
              onChange={(event) => {
                setBusinessName(event.target.value);
                clearError("business_name");
              }}
              placeholder="e.g. Harbor & Hearth Café"
              maxLength={200}
              autoComplete="organization"
              aria-invalid={Boolean(errors.business_name)}
              disabled={locked}
            />
          </Field>
          <Field label="Business category" htmlFor="business-category" required error={errors.category}>
            <Select
              id="business-category"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                clearError("category");
              }}
              aria-invalid={Boolean(errors.category)}
              disabled={locked}
            >
              {BUSINESS_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="What does your business do?"
            htmlFor="business-description"
            required
            hint={`${description.trim().length} / 5000`}
            error={errors.description}
          >
            <Textarea
              id="business-description"
              rows={4}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                clearError("description");
              }}
              placeholder="Describe your business, what you offer, what makes you different, and who you serve. The more specific and accurate, the better your ads."
              maxLength={5000}
              aria-invalid={Boolean(errors.description)}
              disabled={locked}
            />
          </Field>
        </div>

        <div className="mt-5 sm:max-w-md">
          <Field
            label="Brand tone"
            htmlFor="brand-tone"
            optional
            hint="e.g. warm, playful, premium"
            error={errors.brand_tone}
          >
            <Input
              id="brand-tone"
              value={brandTone}
              onChange={(event) => setBrandTone(event.target.value)}
              placeholder="Warm, friendly and confident"
              maxLength={120}
              disabled={locked}
            />
          </Field>
        </div>
      </Card>

      {/* 2. Offerings */}
      <Card className="p-6 sm:p-8">
        <SectionTitle
          step="2"
          icon={Sparkles}
          title="Products, services & audience"
          description="Add what you sell and who you want to reach. Press Enter or comma after each item."
        />
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Products" htmlFor="products" optional>
            <TagInput
              id="products"
              value={products}
              onChange={setProducts}
              placeholder="e.g. Single-origin coffee"
              suggestions={["Signature coffee beans", "Seasonal menu", "Gift cards"]}
            />
          </Field>
          <Field label="Services" htmlFor="services" optional>
            <TagInput
              id="services"
              value={services}
              onChange={setServices}
              placeholder="e.g. Event catering"
              suggestions={["In-store pickup", "Catering", "Private events"]}
            />
          </Field>
          <Field label="Target audience" htmlFor="audience" optional>
            <TagInput
              id="audience"
              value={targetAudience}
              onChange={setTargetAudience}
              placeholder="e.g. Local remote workers"
              suggestions={["Local residents", "Young professionals", "Small businesses", "Families"]}
            />
          </Field>
          <Field label="Unique selling points" htmlFor="usps" optional>
            <TagInput
              id="usps"
              value={sellingPoints}
              onChange={setSellingPoints}
              placeholder="What sets you apart?"
              suggestions={["Locally owned", "Handmade", "Fast turnaround", "Eco-friendly"]}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Anything else we should know?"
              htmlFor="marketing-details"
              optional
              hint={`${marketingDetails.length} / 2000`}
              error={errors.marketing_details}
            >
              <Textarea
                id="marketing-details"
                rows={3}
                value={marketingDetails}
                onChange={(event) => setMarketingDetails(event.target.value)}
                placeholder="Current promotions, key locations, seasonality, goals for this campaign — only verified facts."
                maxLength={2000}
                disabled={locked}
              />
            </Field>
          </div>
        </div>
      </Card>

      {/* 3. Brand colors */}
      <Card className="p-6 sm:p-8">
        <SectionTitle
          step="3"
          icon={Palette}
          title="Brand colors"
          description="Pick the colors that feel like your brand. AdGenius uses the first color as primary and the second as accent."
        />
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Quick palettes</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_BRAND_PALETTES.map((palette) => {
              const selected =
                brandColors.length === palette.colors.length &&
                palette.colors.every((color, index) => brandColors[index]?.toUpperCase() === color);
              return (
                <button
                  key={palette.name}
                  type="button"
                  onClick={() => applyPalette(palette.colors)}
                  aria-pressed={selected}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                    selected
                      ? "border-brand-300 bg-brand-50 text-brand-800 ring-2 ring-brand-500/15"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                  )}
                >
                  <span className="flex -space-x-1" aria-hidden="true">
                    {palette.colors.map((color) => (
                      <span
                        key={color}
                        className="h-4 w-4 rounded-full border border-white shadow-sm"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </span>
                  {palette.name}
                  {selected ? <Check className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {brandColors.length === 0 ? (
            <p className="text-sm text-slate-500">No brand colors yet. Add one below or choose a quick palette.</p>
          ) : null}
          {brandColors.map((color, index) => (
            <div key={index} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-xs font-medium text-slate-500">
                {index === 0 ? "Primary" : index === 1 ? "Accent" : `Color ${index + 1}`}
              </span>
              <ColorField
                value={isValidHex(color) || /^#[0-9a-fA-F]{0,6}$/.test(color) ? color : "#0B1F3A"}
                onChange={(next) => updateColor(index, next)}
                ariaLabel={index === 0 ? "Primary brand color" : `Brand color ${index + 1}`}
              />
              <button
                type="button"
                onClick={() => removeColor(index)}
                disabled={locked}
                className="ml-auto rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Remove ${index === 0 ? "primary" : `color ${index + 1}`}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        {errors.brand_colors ? <p className="mt-2 text-xs font-medium text-rose-600">{errors.brand_colors}</p> : null}
        <div className="mt-4 flex items-center gap-3">
          <Button variant="secondary" size="sm" leftIcon={Plus} onClick={addColor} disabled={brandColors.length >= 6 || locked}>
            Add color
          </Button>
          <span className="text-xs text-slate-400">Up to 6 colors · use the picker or type a hex code</span>
        </div>
      </Card>

      {/* 4. Uploads */}
      <Card className="p-6 sm:p-8">
        <SectionTitle
          step="4"
          icon={ImagePlus}
          title="Logo & business images"
          description="Optional, but strongly recommended. Your logo, product photos and imagery are composed directly into your ads."
        />
        {uploadNotice ? (
          <Alert tone={uploadNotice.tone} className="mt-5">
            {uploadNotice.message}
          </Alert>
        ) : null}
        {errors.uploads ? (
          <Alert tone="warning" className="mt-5">
            {errors.uploads}
          </Alert>
        ) : null}
        <div className="mt-6 space-y-4">
          <UploadBox
            kind="logo"
            label="Logo"
            description="One PNG with transparent background works best. PNG, JPG or WEBP · up to 12 MB."
            multiple={false}
            assets={assets.logo}
            uploading={uploading.logo}
            disabled={locked}
            onAdd={handleAddFiles}
            onRemove={handleRemoveAsset}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UploadBox
              kind="product"
              label="Product photos"
              description={`Up to ${MAX_UPLOAD_FILES} images · PNG, JPG or WEBP · 12 MB each.`}
              multiple
              assets={assets.product}
              uploading={uploading.product}
              disabled={locked}
              onAdd={handleAddFiles}
              onRemove={handleRemoveAsset}
            />
            <UploadBox
              kind="other"
              label="Other business images"
              description={`Storefront, team, work samples — up to ${MAX_UPLOAD_FILES} images · 12 MB each.`}
              multiple
              assets={assets.other}
              uploading={uploading.other}
              disabled={locked}
              onAdd={handleAddFiles}
              onRemove={handleRemoveAsset}
            />
          </div>
        </div>
      </Card>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        <p className="text-xs leading-relaxed text-slate-500 sm:mr-auto sm:max-w-sm">
          We&apos;ll ask the AI business analyst to structure your profile and the marketing strategist to draft your
          campaign direction. You can edit everything afterwards.
        </p>
        <Button
          type="submit"
          size="lg"
          loading={busy || submitting}
          disabled={anyUploading || locked}
          leftIcon={busy || submitting ? undefined : Sparkles}
          className="h-12 px-7 text-[15px] sm:h-12"
        >
          {busy || submitting ? "Building your profile…" : "Build Business Profile"}
        </Button>
      </div>
    </form>
  );
}

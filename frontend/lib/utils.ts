import { MAX_DIMENSION, MAX_PIXEL_AREA, MIN_DIMENSION } from "./constants";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

const DATE_TIME = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const DATE_ONLY = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  // Backend timestamps are naive UTC; make sure the browser treats them as UTC.
  const normalized = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseDate(value);
  return date ? DATE_TIME.format(date) : "—";
}

export function formatDate(value: string | null | undefined): string {
  const date = parseDate(value);
  return date ? DATE_ONLY.format(date) : "—";
}

export function timeAgo(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "—";
  const seconds = Math.max(1, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type Tone = "slate" | "blue" | "green" | "amber" | "red" | "violet" | "cyan";

export const TONE_BADGE: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-200",
};

export const TONE_DOT: Record<Tone, string> = {
  slate: "bg-slate-400",
  blue: "bg-blue-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-rose-500",
  violet: "bg-violet-500",
  cyan: "bg-cyan-500",
};

export function projectStatusMeta(status: string): { label: string; tone: Tone } {
  switch (status) {
    case "profile_ready":
      return { label: "Profile ready", tone: "blue" };
    case "generating":
      return { label: "Generating ads", tone: "amber" };
    case "completed":
      return { label: "Ads ready", tone: "green" };
    case "failed":
      return { label: "Needs attention", tone: "red" };
    case "draft":
    default:
      return { label: "Draft", tone: "slate" };
  }
}

export function adStatusMeta(status: string): { label: string; tone: Tone } {
  switch (status) {
    case "completed":
      return { label: "Ready", tone: "green" };
    case "failed":
      return { label: "Generation failed", tone: "red" };
    case "queued":
      return { label: "Queued", tone: "slate" };
    case "generating_background":
      return { label: "Creating visual", tone: "amber" };
    case "composing":
      return { label: "Composing ad", tone: "violet" };
    default:
      return { label: status || "Processing", tone: "blue" };
  }
}

export function isAdInProgress(status: string): boolean {
  return status === "queued" || status === "generating_background" || status === "composing";
}

export function isValidHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function cleanHex(value: string): string {
  const raw = value.trim().replace(/^#/, "");
  return `#${raw.toUpperCase()}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
  return [parseInt(full.slice(0, 2), 16) || 0, parseInt(full.slice(2, 4), 16) || 0, parseInt(full.slice(4, 6), 16) || 0];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function readableTextOn(hex: string): string {
  return relativeLuminance(hex) > 0.5 ? "#0B1220" : "#FFFFFF";
}

export function validateDimensions(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return "Enter valid width and height values.";
  if (!Number.isInteger(width) || !Number.isInteger(height)) return "Width and height must be whole numbers.";
  if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
    return `Width and height must be at least ${MIN_DIMENSION}px.`;
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    return `Width and height cannot exceed ${MAX_DIMENSION}px.`;
  }
  if (width * height > MAX_PIXEL_AREA) {
    return "That size is too large. Please choose smaller dimensions (max 25 million pixels).";
  }
  return null;
}

export function formatDimensions(width: number, height: number): string {
  return `${width} × ${height}px`;
}

export function aspectRatioLabel(width: number, height: number): string {
  const ratio = width / Math.max(1, height);
  if (Math.abs(ratio - 1) < 0.02) return "1:1";
  if (Math.abs(ratio - 1.91) < 0.06) return "1.91:1";
  if (Math.abs(ratio - 9 / 16) < 0.03) return "9:16";
  if (Math.abs(ratio - 16 / 9) < 0.03) return "16:9";
  if (Math.abs(ratio - 3.2) < 0.06) return "16:5";
  return `${ratio.toFixed(2)}:1`;
}

export function splitCommaLines(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function domainFromUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function initialsFromName(name: string | null | undefined): string {
  if (!name) return "AG";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "AG";
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : plural ?? `${singular}s`}`;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

import type { AdCopy } from "@/types";

export type CopyHandoffContext = {
  ad_type: string;
  platform: string;
  visual_style: string;
  marketing_objective: string;
  target_audience: string;
  language: string;
};

export type CopyHandoff = {
  copy: AdCopy;
  context: CopyHandoffContext;
  created_at: string;
};

const STORAGE_PREFIX = "adgenius:copy-handoff:";

function storageKey(projectId: string): string {
  return `${STORAGE_PREFIX}${projectId}`;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function parseCopy(value: unknown): AdCopy | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const copy: AdCopy = {
    headline: text(raw.headline),
    secondary_headline: text(raw.secondary_headline),
    description: text(raw.description),
    tagline: text(raw.tagline),
    cta: text(raw.cta),
    caption: text(raw.caption),
    hashtags: Array.isArray(raw.hashtags)
      ? raw.hashtags.filter((tag): tag is string => typeof tag === "string")
      : [],
  };
  if (!copy.headline.trim() || !copy.cta.trim()) return null;
  return copy;
}

function parseContext(value: unknown): CopyHandoffContext {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    ad_type: text(raw.ad_type),
    platform: text(raw.platform),
    visual_style: text(raw.visual_style),
    marketing_objective: text(raw.marketing_objective),
    target_audience: text(raw.target_audience),
    language: text(raw.language),
  };
}

export function saveCopyHandoff(projectId: string, handoff: Omit<CopyHandoff, "created_at">): boolean {
  if (typeof window === "undefined" || !projectId) return false;
  try {
    const record: CopyHandoff = {
      ...handoff,
      created_at: new Date().toISOString(),
    };
    window.sessionStorage.setItem(storageKey(projectId), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

export function loadCopyHandoff(projectId: string): CopyHandoff | null {
  if (typeof window === "undefined" || !projectId) return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const copy = parseCopy(parsed.copy);
    if (!copy) {
      window.sessionStorage.removeItem(storageKey(projectId));
      return null;
    }
    return {
      copy,
      context: parseContext(parsed.context),
      created_at: text(parsed.created_at),
    };
  } catch {
    try {
      window.sessionStorage.removeItem(storageKey(projectId));
    } catch {
      // Ignore storage failures and fall back to AI-written copy.
    }
    return null;
  }
}

export function clearCopyHandoff(projectId: string): void {
  if (typeof window === "undefined" || !projectId) return;
  try {
    window.sessionStorage.removeItem(storageKey(projectId));
  } catch {
    // Ignore storage failures.
  }
}

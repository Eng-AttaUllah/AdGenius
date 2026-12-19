import type {
  Ad,
  AdGeneratePayload,
  AdUpdatePayload,
  AdVersion,
  AnalysisResponse,
  Asset,
  BusinessProfile,
  CopyVariationsResponse,
  CreateProfilePayload,
  HealthStatus,
  ProjectDetail,
  ProjectSummary,
  UpdateProfilePayload,
  UploadResponse,
} from "@/types";

export class ApiError extends Error {
  code: string;
  status: number;
  fields: string[];

  constructor(message: string, code = "ERROR", status = 0, fields: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

type ErrorDetail = {
  code?: string;
  message?: string;
  fields?: string[];
};

function extractError(payload: unknown, status: number): ApiError {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (detail && typeof detail === "object") {
    const info = detail as ErrorDetail;
    return new ApiError(
      info.message || "Something went wrong while processing your request.",
      info.code || "ERROR",
      status,
      Array.isArray(info.fields) ? info.fields : [],
    );
  }
  if (typeof detail === "string") {
    return new ApiError(detail, "ERROR", status);
  }
  if (status === 404) {
    return new ApiError("We could not find what you were looking for.", "NOT_FOUND", status);
  }
  if (status === 422) {
    return new ApiError("Some of the information you entered is not valid. Please review it and try again.", "VALIDATION_ERROR", status);
  }
  if (status === 429) {
    return new ApiError("Too many requests. Please wait a moment and try again.", "RATE_LIMITED", status);
  }
  if (status >= 500) {
    return new ApiError("The server ran into a problem. Please try again in a moment.", "SERVER_ERROR", status);
  }
  return new ApiError("The request could not be completed.", "ERROR", status);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Unable to reach the AdGenius server. Make sure the backend is running and try again.",
      "NETWORK_ERROR",
      0,
    );
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    throw extractError(data, response.status);
  }
  return data as T;
}

function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export const api = {
  health(): Promise<HealthStatus> {
    return request<HealthStatus>("/api/health");
  },

  listProjects(): Promise<ProjectSummary[]> {
    return request<ProjectSummary[]>("/api/projects");
  },

  getProject(projectId: string): Promise<ProjectDetail> {
    return request<ProjectDetail>(`/api/projects/${encodeURIComponent(projectId)}`);
  },

  deleteProject(projectId: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: "DELETE",
    });
  },

  analyzeUrl(url: string, projectId?: string): Promise<AnalysisResponse> {
    return request<AnalysisResponse>("/api/business/analyze-url", json("POST", { url, project_id: projectId }));
  },

  createProfile(payload: CreateProfilePayload): Promise<AnalysisResponse> {
    return request<AnalysisResponse>("/api/business/create-profile", json("POST", payload));
  },

  updateProfile(payload: UpdateProfilePayload): Promise<AnalysisResponse> {
    return request<AnalysisResponse>("/api/business/update-profile", json("PUT", payload));
  },

  regenerateStrategy(projectId: string): Promise<AnalysisResponse> {
    return request<AnalysisResponse>(
      `/api/business/${encodeURIComponent(projectId)}/strategy`,
      json("POST", {}),
    );
  },

  uploadImages(files: File[], kind: "logo" | "product" | "other", projectId?: string): Promise<UploadResponse> {
    const form = new FormData();
    files.forEach((file) => form.append("files", file, file.name));
    form.append("kind", kind);
    if (projectId) form.append("project_id", projectId);
    return request<UploadResponse>("/api/uploads", { method: "POST", body: form });
  },

  generateCopy(payload: AdGeneratePayload): Promise<CopyVariationsResponse> {
    return request<CopyVariationsResponse>("/api/ads/generate-copy", json("POST", payload));
  },

  generateAds(payload: AdGeneratePayload): Promise<{ ads: Ad[]; message: string }> {
    return request<{ ads: Ad[]; message: string }>("/api/ads/generate", json("POST", payload));
  },

  getAd(adId: string): Promise<Ad> {
    return request<Ad>(`/api/ads/${encodeURIComponent(adId)}`);
  },

  updateAd(adId: string, payload: AdUpdatePayload): Promise<Ad> {
    return request<Ad>(`/api/ads/${encodeURIComponent(adId)}`, json("PUT", payload));
  },

  regenerateAd(adId: string): Promise<Ad> {
    return request<Ad>(`/api/ads/${encodeURIComponent(adId)}/regenerate`, { method: "POST" });
  },

  saveAd(adId: string, saved: boolean): Promise<Ad> {
    return request<Ad>(`/api/ads/${encodeURIComponent(adId)}/save`, json("POST", { saved }));
  },

  deleteAd(adId: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/ads/${encodeURIComponent(adId)}`, { method: "DELETE" });
  },

  getVersions(adId: string): Promise<AdVersion[]> {
    return request<AdVersion[]>(`/api/ads/${encodeURIComponent(adId)}/versions`);
  },

  restoreVersion(adId: string, versionId: string): Promise<Ad> {
    return request<Ad>(
      `/api/ads/${encodeURIComponent(adId)}/versions/${encodeURIComponent(versionId)}/restore`,
      { method: "POST" },
    );
  },

  downloadUrl(adId: string, format: "png" | "jpg" = "png"): string {
    return `/api/ads/${encodeURIComponent(adId)}/download?format=${format}`;
  },
};

export type { Asset, BusinessProfile };

/** Human-friendly helper for common API error codes shown in banners. */
export function errorHint(code: string): string | null {
  switch (code) {
    case "AI_NOT_CONFIGURED":
      return "Add OPENAI_API_KEY to the backend .env file and restart the API server to enable AI analysis and generation.";
    case "NETWORK_ERROR":
      return "Start the backend with: cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000";
    case "RATE_LIMITED":
      return "Wait about a minute before trying again.";
    default:
      return null;
  }
}

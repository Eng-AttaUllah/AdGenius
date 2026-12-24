import type {
  Account,
  AccountUpdatePayload,
  Ad,
  AdGeneratePayload,
  AdUpdatePayload,
  AdVersion,
  AnalysisResponse,
  Asset,
  AuthConfig,
  AuthUser,
  BusinessProfile,
  ChangePasswordPayload,
  CopyVariationsResponse,
  CreateProfilePayload,
  DevOutboxResponse,
  FavoritesResponse,
  FeedbackPayload,
  FeedbackReceipt,
  ForgotPasswordResponse,
  HealthStatus,
  LoginPayload,
  ProjectDetail,
  ProjectSummary,
  RegisterPayload,
  ResendVerificationResponse,
  TrashResponse,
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

export const UNAUTHORIZED_EVENT = "adgenius:unauthorized";

const SILENT_401_PATHS = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/me",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/auth/resend-verification",
  "/api/auth/change-password",
];

function extractError(payload: unknown, status: number): ApiError {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (detail && typeof detail === "object") {
    const info = detail as ErrorDetail;
    return new ApiError(
      info.message || "Something went wrong with that request.",
      info.code || "ERROR",
      status,
      Array.isArray(info.fields) ? info.fields : [],
    );
  }
  if (typeof detail === "string") {
    return new ApiError(detail, "ERROR", status);
  }
  if (status === 404) {
    return new ApiError("We couldn't find what you were looking for.", "NOT_FOUND", status);
  }
  if (status === 422) {
    return new ApiError("Some of the details you entered aren't valid. Check them and try again.", "VALIDATION_ERROR", status);
  }
  if (status === 429) {
    return new ApiError("Too many requests. Please wait a moment and try again.", "RATE_LIMITED", status);
  }
  if (status === 504) {
    return new ApiError("The API took too long to respond. Please try again.", "TIMEOUT", status);
  }
  if (status >= 500) {
    return new ApiError("The server hit a problem. Please try again in a moment.", "SERVER_ERROR", status);
  }
  return new ApiError("That request didn't go through.", "ERROR", status);
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function isHealthStatus(value: unknown): value is HealthStatus {
  if (!value || typeof value !== "object") return false;
  const health = value as Partial<HealthStatus>;
  return (
    (health.status === "ok" || health.status === "healthy") &&
    typeof health.ai_configured === "boolean"
  );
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
      credentials: "same-origin",
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw new ApiError(
        "The API took too long to respond. Check your connection and try again.",
        "TIMEOUT",
        0,
      );
    }
    throw new ApiError(
      "We couldn't reach the AdGenius API. Check your connection and try again.",
      "NETWORK_ERROR",
      0,
    );
  }

  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    if (isAbortError(error)) {
      throw new ApiError(
        "The API took too long to respond. Check your connection and try again.",
        "TIMEOUT",
        0,
      );
    }
    throw new ApiError(
      "We couldn't read the response from the AdGenius API. Please try again.",
      "NETWORK_ERROR",
      0,
    );
  }

  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !SILENT_401_PATHS.some((silentPath) => path === silentPath || path.startsWith(`${silentPath}?`))
    ) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw extractError(data, response.status);
  }
  return data as T;
}

function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export const api = {
  getAuthConfig(): Promise<AuthConfig> {
    return request<AuthConfig>("/api/auth/config");
  },

  getMe(): Promise<AuthUser> {
    return request<AuthUser>("/api/auth/me");
  },

  register(payload: RegisterPayload): Promise<AuthUser> {
    return request<AuthUser>("/api/auth/register", json("POST", payload));
  },

  login(payload: LoginPayload): Promise<AuthUser> {
    return request<AuthUser>("/api/auth/login", json("POST", payload));
  },

  logout(): Promise<{ message: string }> {
    return request<{ message: string }>("/api/auth/logout", { method: "POST" });
  },

  forgotPassword(email: string): Promise<ForgotPasswordResponse> {
    return request<ForgotPasswordResponse>("/api/auth/forgot-password", json("POST", { email }));
  },

  resetPassword(token: string, password: string, confirmPassword: string): Promise<{ message: string }> {
    return request<{ message: string }>(
      "/api/auth/reset-password",
      json("POST", { token, password, confirm_password: confirmPassword }),
    );
  },

  verifyEmail(token: string): Promise<{ message: string }> {
    return request<{ message: string }>("/api/auth/verify-email", json("POST", { token }));
  },

  resendVerification(email?: string): Promise<ResendVerificationResponse> {
    return request<ResendVerificationResponse>(
      "/api/auth/resend-verification",
      json("POST", email ? { email } : {}),
    );
  },

  getDevEmailOutbox(email: string): Promise<DevOutboxResponse> {
    const params = new URLSearchParams({ email });
    return request<DevOutboxResponse>(`/api/auth/dev/email-outbox?${params.toString()}`);
  },

  changePassword(payload: ChangePasswordPayload): Promise<{ message: string }> {
    return request<{ message: string }>("/api/auth/change-password", json("POST", payload));
  },

  uploadAvatar(file: File): Promise<AuthUser> {
    const form = new FormData();
    form.append("file", file, file.name);
    return request<AuthUser>("/api/auth/avatar", { method: "POST", body: form });
  },

  deleteAvatar(): Promise<AuthUser> {
    return request<AuthUser>("/api/auth/avatar", { method: "DELETE" });
  },

  unlinkGoogle(): Promise<AuthUser> {
    return request<AuthUser>("/api/auth/google/unlink", { method: "POST" });
  },

  googleLoginUrl(next = "/dashboard", intent: "login" | "link" = "login"): string {
    const params = new URLSearchParams({ next, intent });
    return `/api/auth/google/login?${params.toString()}`;
  },

  async health(timeoutMs = 8000): Promise<HealthStatus> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
    try {
      const data = await request<unknown>("/api/health", { signal: controller.signal });
      if (!isHealthStatus(data)) {
        throw new ApiError("The API returned an unexpected health response.", "INVALID_HEALTH_RESPONSE", 200);
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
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

  getFavorites(): Promise<FavoritesResponse> {
    return request<FavoritesResponse>("/api/favorites");
  },

  setProjectFavorite(projectId: string, favorite: boolean): Promise<ProjectSummary> {
    return request<ProjectSummary>(
      `/api/favorites/projects/${encodeURIComponent(projectId)}`,
      json("POST", { favorite }),
    );
  },

  getTrash(): Promise<TrashResponse> {
    return request<TrashResponse>("/api/trash");
  },

  restoreProject(projectId: string): Promise<ProjectDetail> {
    return request<ProjectDetail>(
      `/api/trash/projects/${encodeURIComponent(projectId)}/restore`,
      { method: "POST" },
    );
  },

  permanentlyDeleteProject(projectId: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/trash/projects/${encodeURIComponent(projectId)}`, {
      method: "DELETE",
    });
  },

  restoreAd(adId: string): Promise<Ad> {
    return request<Ad>(`/api/trash/ads/${encodeURIComponent(adId)}/restore`, { method: "POST" });
  },

  permanentlyDeleteAd(adId: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/trash/ads/${encodeURIComponent(adId)}`, {
      method: "DELETE",
    });
  },

  getAccount(): Promise<Account> {
    return request<Account>("/api/account");
  },

  updateAccount(payload: AccountUpdatePayload): Promise<Account> {
    return request<Account>("/api/account", json("PATCH", payload));
  },

  submitFeedback(payload: FeedbackPayload): Promise<FeedbackReceipt> {
    return request<FeedbackReceipt>("/api/feedback", json("POST", payload));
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
      return "Add OPENAI_API_KEY to the backend .env file and restart the API server to use AI features.";
    case "NETWORK_ERROR":
      return "We couldn't reach the AdGenius API. Check your connection and try again.";
    case "TIMEOUT":
      return "The API took too long to respond. Please try again.";
    case "RATE_LIMITED":
      return "Wait about a minute before trying again.";
    default:
      return null;
  }
}

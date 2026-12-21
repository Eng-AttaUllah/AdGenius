"use client";

import { Loader2 } from "lucide-react";

import { useAuth } from "@/components/auth/auth-context";
import { ApiError, api } from "@/services/api";
import { cn } from "@/lib/utils";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4.5 w-4.5 shrink-0">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.24 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.11A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.11V7.05H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.95l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z" />
    </svg>
  );
}

export function GoogleAuthButton({
  next = "/dashboard",
  intent = "login",
  label = "Continue with Google",
  className,
}: {
  next?: string;
  intent?: "login" | "link";
  label?: string;
  className?: string;
}) {
  const { config } = useAuth();
  const configured = config?.google_oauth_configured === true;

  if (configured) {
    return (
      <div className={cn("space-y-2", className)}>
        <a
          href={api.googleLoginUrl(next, intent)}
          className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          <GoogleMark />
          {label}
        </a>
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      <button
        type="button"
        disabled
        aria-describedby="google-not-configured-note"
        className="inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-400"
      >
        <GoogleMark />
        {label}
      </button>
      <p id="google-not-configured-note" className="text-center text-[11px] leading-relaxed text-slate-500">
        {config === null ? (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            Checking Google sign-in availability…
          </span>
        ) : (
          "Google sign-in isn't configured on this server yet. Add Google OAuth credentials to enable it."
        )}
      </p>
    </div>
  );
}

export function authErrorFromUnknown(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK_ERROR" || error.message) return error.message;
  }
  return fallback;
}

"use client";

import { ExternalLink, Inbox, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-context";
import { Alert, Badge, Button, Card, Skeleton, buttonClass } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { DevOutboxMessage } from "@/types";

type LocalEmailOutboxProps = {
  email: string;
  kind: "verification" | "reset";
  refreshKey?: string | number;
  className?: string;
};

function localTarget(link: string): string {
  try {
    const parsed = new URL(link);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return link;
  }
}

function linkLabel(link: string, kind: "verification" | "reset"): string {
  if (link.includes("/verify-email")) return "Open verification link";
  if (link.includes("/reset-password")) return "Open password reset link";
  return kind === "verification" ? "Open verification email link" : "Open reset email link";
}

export function LocalEmailOutbox({
  email,
  kind,
  refreshKey,
  className,
}: LocalEmailOutboxProps) {
  const { config } = useAuth();
  const enabled = config?.email_delivery_mode === "outbox";
  const [messages, setMessages] = useState<DevOutboxMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const trimmed = email.trim();
    if (!enabled || !trimmed) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await api.getDevEmailOutbox(trimmed);
      setMessages(response.messages);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "We couldn't read the local email outbox. Make sure the backend is running locally.",
      );
    } finally {
      setLoading(false);
    }
  }, [email, enabled]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (!enabled) return null;

  const path = kind === "verification" ? "/verify-email" : "/reset-password";
  const matching = messages.filter((message) => message.links.some((link) => link.includes(path)));
  const latest = matching[0];
  const label = kind === "verification" ? "verification" : "password-reset";

  return (
    <Card className={cn("border-brand-200 bg-brand-50/40 p-5 sm:p-6", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 ring-1 ring-brand-200">
            <Inbox className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">Local email outbox</h2>
              <Badge tone="amber">Development only</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Messages for <span className="font-semibold text-slate-800">{email.trim() || "this address"}</span> are
              saved on this machine instead of sent through SMTP.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={loading}
          onClick={() => void load()}
          leftIcon={loading ? undefined : RefreshCw}
          className="shrink-0"
        >
          Refresh
        </Button>
      </div>

      <div className="mt-4">
        {error ? (
          <Alert tone="warning" title="Local outbox unavailable">
            {error}
          </Alert>
        ) : loading && !latest ? (
          <Skeleton className="h-28 w-full rounded-xl" />
        ) : latest ? (
          <div className="rounded-xl border border-brand-100 bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
              {latest.subject || `Latest ${label} email`}
            </p>
            {latest.created_at ? (
              <p className="mt-1 text-[11px] text-slate-400">
                {new Date(latest.created_at).toLocaleString()}
              </p>
            ) : null}
            {latest.links.length > 0 ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {latest.links.map((link) => (
                  <a
                    key={link}
                    href={localTarget(link)}
                    className={buttonClass("primary", "sm", "justify-center")}
                  >
                    {linkLabel(link, kind)}
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ))}
              </div>
            ) : null}
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-slate-500 transition hover:text-slate-800">
                View message text
              </summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                {latest.body}
              </pre>
            </details>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-brand-200 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-500">
            No local {label} email for this address yet. Send one above, then refresh this outbox.
          </p>
        )}
      </div>
    </Card>
  );
}

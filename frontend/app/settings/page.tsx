"use client";

import {
  Bookmark,
  Check,
  CreditCard,
  FolderKanban,
  Images,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { useAccount } from "@/components/account/account-context";
import { AppShell } from "@/components/app-shell";
import { useSidebar } from "@/components/sidebar/sidebar-context";
import { Alert, Badge, Button, Card, Field, Input, Skeleton } from "@/components/ui";
import { cn, formatDateTime, initialsFromName } from "@/lib/utils";
import { ApiError, errorHint } from "@/services/api";
import type { Account } from "@/types";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type FieldErrors = {
  display_name?: string;
  email?: string;
};

type FormError = {
  message: string;
  hint?: string | null;
};

function usageStats(account: Account) {
  return [
    {
      label: "Active projects",
      value: account.usage.projects,
      icon: FolderKanban,
      href: "/projects",
    },
    {
      label: "Active ads",
      value: account.usage.ads,
      icon: Images,
      href: "/advertisements",
    },
    {
      label: "Favorite projects",
      value: account.usage.favorite_projects,
      icon: Star,
      href: "/favorites",
    },
    {
      label: "Saved ads",
      value: account.usage.saved_ads,
      icon: Bookmark,
      href: "/favorites",
    },
    {
      label: "Items in Trash",
      value: account.usage.trashed_items,
      icon: Trash2,
      href: "/trash",
    },
  ];
}

function SettingsContent() {
  const { account, loading, error, refresh, updateAccount } = useAccount();
  const { collapsed, setCollapsed } = useSidebar();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<FormError | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usageCheckedAt, setUsageCheckedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && account && !usageCheckedAt) {
      setUsageCheckedAt(new Date().toISOString());
    }
  }, [loading, account, usageCheckedAt]);

  const accountId = account?.id;
  const accountUpdatedAt = account?.updated_at;

  useEffect(() => {
    if (!account) return;
    setDisplayName(account.display_name || "");
    setEmail(account.email || "");
    setFieldErrors({});
    setFormError(null);
  }, [accountId, accountUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasAccount = Boolean(account);

  useEffect(() => {
    if (!hasAccount) return;
    const scrollToHash = () => {
      const rawHash = window.location.hash.replace(/^#/, "");
      if (!rawHash) return;
      let target: HTMLElement | null = null;
      try {
        target = document.getElementById(decodeURIComponent(rawHash));
      } catch {
        target = document.getElementById(rawHash);
      }
      if (!target) return;
      const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.requestAnimationFrame(() => target?.scrollIntoView({ behavior, block: "start" }));
    };
    const timer = window.setTimeout(scrollToHash, 80);
    window.addEventListener("hashchange", scrollToHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", scrollToHash);
    };
  }, [hasAccount]);

  const trimmedName = displayName.trim();
  const trimmedEmail = email.trim();
  const nextEmail = trimmedEmail || null;
  const dirty = Boolean(
    account && (trimmedName !== account.display_name || nextEmail !== (account.email || null)),
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!account) return;
    const nextErrors: FieldErrors = {};
    if (!trimmedName) nextErrors.display_name = "Enter a display name.";
    else if (trimmedName.length > 120) nextErrors.display_name = "Keep the display name under 120 characters.";
    if (trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address, or leave it blank.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    setSavedNotice(null);
    try {
      await updateAccount({ display_name: trimmedName, email: nextEmail });
      setSavedNotice("Profile details saved. Your sidebar and account menu now use this name.");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "EMAIL_IN_USE") {
          setFieldErrors({ email: err.message });
        } else {
          setFormError({ message: err.message, hint: errorHint(err.code) });
        }
      } else {
        setFormError({ message: "We couldn't save your account details. Please try again." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!account) return;
    setDisplayName(account.display_name || "");
    setEmail(account.email || "");
    setFieldErrors({});
    setFormError(null);
    setSavedNotice(null);
  };

  const handleRefreshUsage = async () => {
    setRefreshing(true);
    try {
      const next = await refresh();
      if (next) setUsageCheckedAt(new Date().toISOString());
    } finally {
      setRefreshing(false);
    }
  };

  const plan = account?.plan;

  return (
    <div className="space-y-7">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Workspace
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Settings</h1>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            Manage your profile, workspace preferences and plan details. This workspace runs as a single local account
            with no sign-in or online payment provider.
          </p>
        </div>

        {error && account ? (
          <Alert
            tone="warning"
            title="We couldn't refresh your account details"
            action={
              <Button variant="secondary" size="sm" onClick={() => void refresh()}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        ) : null}

        {loading && !account ? (
          <div className="space-y-6">
            <Skeleton className="h-52 w-full rounded-2xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        ) : error && !account ? (
          <Alert
            tone="error"
            title="We couldn't load your account"
            action={
              <Button variant="secondary" size="sm" onClick={() => void refresh()}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        ) : account && plan ? (
          <>
            <Card className="relative overflow-hidden border-0 bg-ink text-white shadow-glow">
              <div
                className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand-500/30 blur-3xl"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-28 left-1/4 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl"
                aria-hidden="true"
              />
              <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 via-sky-500 to-cyan-400 font-display text-xl font-extrabold tracking-wide text-white shadow-lg ring-2 ring-white/15">
                    {initialsFromName(account.display_name || "Workspace Owner")}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">My Account</p>
                    <h2 className="mt-1 truncate font-display text-2xl font-extrabold tracking-tight">
                      {account.display_name || "Workspace Owner"}
                    </h2>
                    <p className="mt-1 truncate text-sm text-slate-300">
                      {account.email || "No email added"} · Local workspace account
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    {plan.name}
                  </span>
                  <Link
                    href="#billing"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white transition hover:bg-white/10"
                  >
                    View usage &amp; plan
                  </Link>
                </div>
              </div>
            </Card>

            <Card as="section" id="profile" className="scroll-mt-24 p-6 sm:p-8">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Profile</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    How your name and contact email appear in the sidebar, account menu and feedback form.
                  </p>
                </div>
              </div>

              {savedNotice ? (
                <Alert
                  tone="success"
                  title="Profile saved"
                  className="mt-6"
                  action={
                    <button
                      type="button"
                      onClick={() => setSavedNotice(null)}
                      className="rounded-lg p-1 text-emerald-700/70 transition hover:bg-emerald-100 hover:text-emerald-900"
                      aria-label="Dismiss notification"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  }
                >
                  {savedNotice}
                </Alert>
              ) : null}

              {formError ? (
                <Alert tone="error" title="We couldn't save your profile" className="mt-6">
                  <p>{formError.message}</p>
                  {formError.hint ? <p className="mt-1.5 text-[13px] opacity-90">{formError.hint}</p> : null}
                </Alert>
              ) : null}

              <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <Field label="Display name" htmlFor="account-display-name" required error={fieldErrors.display_name}>
                    <Input
                      id="account-display-name"
                      value={displayName}
                      onChange={(event) => {
                        setDisplayName(event.target.value);
                        setFieldErrors((current) => ({ ...current, display_name: undefined }));
                        setFormError(null);
                        setSavedNotice(null);
                      }}
                      placeholder="Workspace Owner"
                      maxLength={120}
                      autoComplete="name"
                      disabled={saving}
                      aria-invalid={Boolean(fieldErrors.display_name)}
                    />
                  </Field>
                  <Field
                    label="Email address"
                    htmlFor="account-email"
                    optional
                    hint="Stored on this account only"
                    error={fieldErrors.email}
                  >
                    <Input
                      id="account-email"
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setFieldErrors((current) => ({ ...current, email: undefined }));
                        setFormError(null);
                        setSavedNotice(null);
                      }}
                      placeholder="you@example.com"
                      maxLength={320}
                      autoComplete="email"
                      disabled={saving}
                      aria-invalid={Boolean(fieldErrors.email)}
                    />
                  </Field>
                </div>

                <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-slate-500">
                    Your email is not used to send messages in this build; it simply labels your local account and can
                    prefill the feedback form.
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    {dirty ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleReset}
                        disabled={saving}
                        leftIcon={RotateCcw}
                      >
                        Reset
                      </Button>
                    ) : null}
                    <Button
                      type="submit"
                      size="sm"
                      loading={saving}
                      disabled={!dirty}
                      leftIcon={saving ? undefined : Save}
                      className="min-w-[128px]"
                    >
                      {saving ? "Saving…" : "Save profile"}
                    </Button>
                  </div>
                </div>
              </form>
            </Card>

            <Card as="section" id="account" className="scroll-mt-24 p-6 sm:p-8">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <Settings2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Account settings</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Workspace preferences and account details for this local installation.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                    <PanelLeft className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p id="sidebar-pref-label" className="text-sm font-semibold text-slate-900">
                      Compact sidebar by default
                    </p>
                    <p className="mt-0.5 max-w-md text-xs leading-relaxed text-slate-500">
                      Start desktop visits with the icon-only sidebar to give your workspace more room. You can still
                      expand it any time from the sidebar header.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={collapsed}
                  aria-labelledby="sidebar-pref-label"
                  onClick={() => setCollapsed(!collapsed)}
                  className={cn(
                    "inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
                    collapsed ? "justify-end bg-brand-600" : "justify-start bg-slate-300",
                  )}
                >
                  <span className="h-6 w-6 rounded-full bg-white shadow-sm transition-transform" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace mode</p>
                  <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    Local workspace
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    One account stored on this server. There is no password, sign-in session or multi-user access.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace ID</p>
                  <p className="mt-2 truncate font-mono text-sm font-semibold text-slate-800">{account.id}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Account created {formatDateTime(account.created_at)}.
                  </p>
                </div>
              </div>

              <p className="mt-4 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs leading-relaxed text-slate-500">
                Because this build has no sign-in system, Sign Out is shown in the profile menu as unavailable in local
                mode. Keep your server and database private to protect this workspace.
              </p>
            </Card>

            <Card as="section" id="billing" className="scroll-mt-24 p-6 sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                    <CreditCard className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">Billing &amp; subscription</h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      Your current plan, live usage counts and billing status.
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRefreshUsage()}
                  loading={refreshing}
                  leftIcon={refreshing ? undefined : RefreshCw}
                  className="shrink-0 self-start"
                >
                  Refresh usage
                </Button>
              </div>

              <div className="mt-6 overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-sky-50">
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="green" dot>
                        Active
                      </Badge>
                      <Badge tone="slate">Current plan</Badge>
                    </div>
                    <h3 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                      {plan.name}
                    </h3>
                    <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-600">{plan.description}</p>
                  </div>
                  <div className="shrink-0 rounded-2xl border border-brand-100 bg-white px-4 py-3 text-left shadow-sm sm:text-right">
                    <p className="font-display text-3xl font-extrabold tracking-tight text-slate-900">{plan.price}</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">{plan.cadence}</p>
                  </div>
                </div>
                <div className="border-t border-brand-100/80 bg-white/60 px-5 py-4 sm:px-6">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Included</p>
                  <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-700">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-7">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">Usage in this workspace</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Live counts of active items, updated when you refresh.</p>
                  </div>
                  <span className="text-xs font-medium text-slate-400">
                    Updated {formatDateTime(usageCheckedAt || account.updated_at)}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                  {usageStats(account).map((stat) => {
                    const Icon = stat.icon;
                    return (
                      <Link
                        key={stat.label}
                        href={stat.href}
                        className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-500 transition group-hover:bg-brand-50 group-hover:text-brand-600">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="font-display text-2xl font-extrabold tabular-nums tracking-tight text-slate-900">
                            {stat.value}
                          </span>
                        </div>
                        <p className="mt-2.5 text-xs font-medium leading-snug text-slate-500">{stat.label}</p>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <Alert
                tone="info"
                title={plan.billing_enabled ? "Billing status" : "No payment method, charges or invoices"}
                className="mt-6"
              >
                {plan.billing_enabled
                  ? "This workspace reports billing as enabled, but no billing portal is linked in this build. Contact your workspace administrator to change plans or payment details."
                  : "Online payments aren't connected to this local workspace, so there is no checkout, saved card or invoice history. You stay on the Free Plan and nothing is charged."}
              </Alert>

              <div className="mt-5 flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-4 text-[13px] text-slate-600 sm:flex-row sm:items-center sm:justify-between">
                <p>Need a feature that isn&apos;t on this plan or want to tell us what&apos;s missing?</p>
                <Link
                  href="/feedback?category=Feature%20request"
                  className="shrink-0 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                >
                  Share a feature request
                </Link>
              </div>
            </Card>
          </>
        ) : null}
      </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}

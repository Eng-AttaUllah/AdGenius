"use client";

import {
  Bookmark,
  Check,
  CheckCircle2,
  CreditCard,
  FolderKanban,
  Globe,
  Images,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  PanelLeft,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Star,
  Trash2,
  Unlink,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { useAccount } from "@/components/account/account-context";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth/auth-context";
import { PASSWORD_HELP, PASSWORD_PATTERN, authErrorMessage } from "@/components/auth/auth-messages";
import { useSidebar } from "@/components/sidebar/sidebar-context";
import { Alert, Badge, Button, Card, Field, Input, Skeleton } from "@/components/ui";
import { cn, formatDateTime, initialsFromName } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { Account, ResendVerificationResponse } from "@/types";

type FieldErrors = {
  display_name?: string;
  username?: string;
};

type PasswordErrors = {
  current_password?: string;
  new_password?: string;
  confirm_new_password?: string;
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

function ProviderStatus({
  icon: Icon,
  name,
  description,
  connected,
  statusLabel,
}: {
  icon: typeof Mail;
  name: string;
  description: string;
  connected: boolean;
  statusLabel: string;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-600 ring-1 ring-slate-200">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">{name}</p>
            <Badge tone={connected ? "green" : "slate"} dot>
              {statusLabel}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{description}</p>
        </div>
      </div>
    </div>
  );
}

function SettingsContent() {
  const router = useRouter();
  const { user, config, refreshUser, logout } = useAuth();
  const { account, loading, error, refresh, updateAccount } = useAccount();
  const { collapsed, setCollapsed } = useSidebar();

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<FormError | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [usageCheckedAt, setUsageCheckedAt] = useState<string | null>(null);

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendResult, setResendResult] = useState<ResendVerificationResponse | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const [providerBusy, setProviderBusy] = useState(false);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [googleQueryNotice, setGoogleQueryNotice] = useState<string | null>(null);
  const [googleQueryError, setGoogleQueryError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("google_linked") === "1") {
      setGoogleQueryNotice("Google account linked. You can now sign in with Google as well.");
    }
    const googleError = params.get("google_error");
    if (googleError) {
      setGoogleQueryError(authErrorMessage(googleError) || "We couldn't link your Google account. Please try again.");
    }
  }, []);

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
    setUsername(account.username || "");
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
  const normalizedUsername = username.trim().toLowerCase();
  const dirty = Boolean(
    account &&
      (trimmedName !== account.display_name ||
        normalizedUsername !== (account.username || "")),
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!account) return;
    const nextErrors: FieldErrors = {};
    if (!trimmedName) nextErrors.display_name = "Enter a display name.";
    else if (trimmedName.length > 120) nextErrors.display_name = "Keep the display name under 120 characters.";
    if (normalizedUsername && !/^[a-z0-9_.-]{3,30}$/.test(normalizedUsername)) {
      nextErrors.username = "Use 3–30 characters: letters, numbers, dots, dashes or underscores.";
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
      await updateAccount({
        display_name: trimmedName,
        username: normalizedUsername || null,
      });
      await refreshUser();
      setSavedNotice("Profile details saved. Your sidebar and account menu now use this name.");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "USERNAME_IN_USE") {
          setFieldErrors({ username: err.message });
        } else {
          setFormError({ message: authErrorMessage(err.code) || err.message, hint: errorHint(err.code) });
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
    setUsername(account.username || "");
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

  const refreshAccountState = async () => {
    await Promise.all([refresh(), refreshUser()]);
  };

  const handleAvatarSelected = async (file: File | undefined) => {
    if (!file) return;
    setAvatarError(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setAvatarError("Choose a PNG, JPG or WEBP image.");
      return;
    }
    setAvatarUploading(true);
    try {
      await api.uploadAvatar(file);
      await refreshAccountState();
    } catch (err) {
      setAvatarError(
        err instanceof ApiError ? err.message : "We couldn't upload your profile image. Please try again.",
      );
    } finally {
      setAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setAvatarUploading(true);
    try {
      await api.deleteAvatar();
      await refreshAccountState();
    } catch (err) {
      setAvatarError(
        err instanceof ApiError ? err.message : "We couldn't remove your profile image. Please try again.",
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!account) return;
    const nextErrors: PasswordErrors = {};
    if (account.has_password && !currentPassword) {
      nextErrors.current_password = "Enter your current password.";
    }
    if (!PASSWORD_PATTERN.test(newPassword)) nextErrors.new_password = PASSWORD_HELP;
    if (newPassword !== confirmNewPassword) {
      nextErrors.confirm_new_password = "New passwords do not match.";
    }
    setPasswordErrors(nextErrors);
    setPasswordError(null);
    setPasswordNotice(null);
    if (Object.keys(nextErrors).length > 0) return;

    setPasswordSaving(true);
    try {
      const response = await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_new_password: confirmNewPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordNotice(response.message);
      await refreshAccountState();
    } catch (err) {
      if (err instanceof ApiError) {
        setPasswordError(authErrorMessage(err.code) || err.message);
      } else {
        setPasswordError("We couldn't update your password. Please try again.");
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    setResendError(null);
    setResendResult(null);
    try {
      const response = await api.resendVerification();
      setResendResult(response);
    } catch (err) {
      setResendError(
        err instanceof ApiError ? err.message : "We couldn't resend the verification email. Please try again.",
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const handleUnlinkGoogle = async () => {
    if (!account || account.google_linked === false) return;
    setProviderBusy(true);
    setProviderNotice(null);
    setProviderError(null);
    try {
      await api.unlinkGoogle();
      await refreshAccountState();
      setProviderNotice("Google was disconnected from your account.");
    } catch (err) {
      setProviderError(
        err instanceof ApiError
          ? err.message
          : "We couldn't disconnect Google from your account. Please try again.",
      );
    } finally {
      setProviderBusy(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const plan = account?.plan;
  const googleConfigured = config?.google_oauth_configured === true;
  const emailDeliveryConfigured = config?.email_delivery_configured === true;
  const localEmailOutbox = config?.email_delivery_mode === "outbox";
  const profileImage = account?.profile_image || user?.profile_image || "";
  const emailVerified = account?.is_verified ?? user?.is_verified ?? false;
  const googleLinked = account?.google_linked ?? user?.google_linked ?? false;
  const hasPassword = account?.has_password ?? user?.has_password ?? false;
  const providerNames = account?.linked_providers || user?.linked_providers || [];

  return (
    <div className="space-y-7">
      <div>
        <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
          Workspace
        </p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Settings</h1>
        <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
          Manage your profile, sign-in methods, password and workspace preferences.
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
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 via-sky-500 to-cyan-400 font-display text-xl font-extrabold tracking-wide text-white shadow-lg ring-2 ring-white/15">
                  {profileImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profileImage} alt="" className="h-full w-full object-cover" />
                  ) : (
                    initialsFromName(account.display_name || "Account")
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">My Account</p>
                  <h2 className="mt-1 truncate font-display text-2xl font-extrabold tracking-tight">
                    {account.display_name || "Account"}
                  </h2>
                  <p className="mt-1 truncate text-sm text-slate-300">
                    {account.email || "No email on file"}
                    {account.username ? ` · @${account.username}` : ""}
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

          {/* Profile */}
          <Card as="section" id="profile" className="scroll-mt-24 p-6 sm:p-8">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                <UserRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Profile</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Your name, username, avatar and verified sign-in email.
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

            <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 via-sky-500 to-cyan-400 text-lg font-extrabold text-white shadow-sm">
                  {profileImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profileImage} alt="Profile avatar" className="h-full w-full object-cover" />
                  ) : (
                    initialsFromName(account.display_name || "Account")
                  )}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Profile photo</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                    PNG, JPG or WEBP. Shown in the sidebar and account settings.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => void handleAvatarSelected(event.target.files?.[0])}
                  disabled={avatarUploading}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={avatarUploading}
                  leftIcon={avatarUploading ? undefined : Upload}
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                >
                  {avatarUploading ? "Uploading…" : profileImage ? "Change photo" : "Upload photo"}
                </Button>
                {profileImage ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={Trash2}
                    onClick={() => void handleRemoveAvatar()}
                    disabled={avatarUploading}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
            {avatarError ? (
              <Alert tone="error" className="mt-4">
                {avatarError}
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
                    placeholder="Your name"
                    maxLength={120}
                    autoComplete="name"
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.display_name)}
                  />
                </Field>
                <Field
                  label="Username"
                  htmlFor="account-username"
                  optional
                  hint="3–30 characters"
                  error={fieldErrors.username}
                >
                  <Input
                    id="account-username"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      setFieldErrors((current) => ({ ...current, username: undefined }));
                      setFormError(null);
                      setSavedNotice(null);
                    }}
                    placeholder="your.username"
                    maxLength={30}
                    autoComplete="username"
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.username)}
                  />
                </Field>
              </div>

              <Field
                label="Email address"
                htmlFor="account-email"
                hint={emailVerified ? "Verified" : "Not verified"}
              >
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="account-email"
                    type="email"
                    value={account.email || ""}
                    readOnly
                    className="bg-slate-50 text-slate-600"
                    aria-describedby="account-email-note"
                  />
                  <div className="shrink-0">
                    {emailVerified ? (
                      <span className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Verified
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        size="md"
                        loading={resendingVerification}
                        leftIcon={resendingVerification ? undefined : Mail}
                        onClick={() => void handleResendVerification()}
                      >
                        {resendingVerification ? "Sending…" : "Resend verification"}
                      </Button>
                    )}
                  </div>
                </div>
              </Field>
              <p id="account-email-note" className="text-xs leading-relaxed text-slate-500">
                Your sign-in email is read-only here. Changing email requires verification and is not available in
                account settings.
              </p>

              {resendError ? (
                <Alert tone="error">{resendError}</Alert>
              ) : null}
              {resendResult ? (
                <Alert
                  tone={resendResult.delivery_configured ? "success" : "warning"}
                  title={
                    resendResult.delivery_configured
                      ? localEmailOutbox
                        ? "Local email captured"
                        : "Verification email sent"
                      : "Email delivery isn't configured"
                  }
                >
                  <p>{resendResult.message}</p>
                  {!resendResult.delivery_configured && resendResult.warning ? (
                    <p className="mt-1 text-xs">{resendResult.warning}</p>
                  ) : null}
                </Alert>
              ) : null}

              <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-slate-500">
                  Your name appears in the sidebar, account menu and feedback form.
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

          {/* Account settings & security */}
          <Card as="section" id="account" className="scroll-mt-24 p-6 sm:p-8">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                <Settings2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Account settings &amp; security</h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Manage workspace preferences, password and connected sign-in providers.
                </p>
              </div>
            </div>

            {googleQueryNotice ? (
              <Alert tone="success" className="mt-6" title="Google connected">
                {googleQueryNotice}
              </Alert>
            ) : null}
            {googleQueryError ? (
              <Alert tone="error" className="mt-6" title="Google connection unsuccessful">
                {googleQueryError}
              </Alert>
            ) : null}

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
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Account ID</p>
                <p className="mt-2 truncate font-mono text-sm font-semibold text-slate-800">{account.id}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Account created {formatDateTime(account.created_at)}.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Sign-in methods</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {providerNames.length > 0 ? (
                    providerNames.map((provider) => (
                      <Badge key={provider} tone="blue">
                        {provider === "google" ? "Google" : "Email & password"}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">None connected</span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  {account.email} · {emailVerified ? "Email verified" : "Email not verified yet"}
                </p>
              </div>
            </div>

            {/* Connected providers */}
            <div className="mt-8">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                <Link2 className="h-4.5 w-4.5 text-brand-600" aria-hidden="true" />
                Connected sign-in providers
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Use Google or email and password to sign in to the same account. Accounts are only linked while you are
                signed in.
              </p>
              <div className="mt-4 space-y-3">
                <ProviderStatus
                  icon={Mail}
                  name="Email and password"
                  description={
                    hasPassword
                      ? `${account.email}${emailVerified ? " · Verified" : " · Verification pending"}`
                      : "No password is set for this account yet."
                  }
                  connected={providerNames.includes("email") || hasPassword}
                  statusLabel={hasPassword ? (emailVerified ? "Connected" : "Unverified") : "Not set"}
                />
                <ProviderStatus
                  icon={Globe}
                  name="Google"
                  description={
                    googleLinked
                      ? "You can sign in with your Google account."
                      : "Connect the Google account with the same verified email address as this account."
                  }
                  connected={providerNames.includes("google") || googleLinked}
                  statusLabel={googleLinked ? "Connected" : "Not connected"}
                />
              </div>

              {providerNotice ? (
                <Alert tone="success" className="mt-4">
                  {providerNotice}
                </Alert>
              ) : null}
              {providerError ? (
                <Alert tone="error" className="mt-4">
                  {providerError}
                </Alert>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                {googleLinked ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={providerBusy}
                      disabled={providerBusy || !hasPassword}
                      leftIcon={providerBusy ? undefined : Unlink}
                      onClick={() => void handleUnlinkGoogle()}
                    >
                      {providerBusy ? "Disconnecting…" : "Disconnect Google"}
                    </Button>
                    {!hasPassword ? (
                      <p className="text-xs leading-relaxed text-slate-500">
                        Google is your only sign-in method. Set a password in the Password section below before
                        disconnecting Google.
                      </p>
                    ) : null}
                  </>
                ) : googleConfigured ? (
                  <a
                    href={api.googleLoginUrl("/settings", "link")}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                    Connect Google account
                  </a>
                ) : (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                    Google sign-in isn&apos;t configured on this server yet. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
                    and GOOGLE_REDIRECT_URI to the backend environment to enable linking.
                  </p>
                )}
              </div>
            </div>

            {/* Password */}
            <div className="mt-8 border-t border-slate-100 pt-7">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                <KeyRound className="h-4.5 w-4.5 text-brand-600" aria-hidden="true" />
                {hasPassword ? "Change password" : "Set a password"}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {hasPassword
                  ? "Choose a new password. Other active sessions will be signed out for your security."
                  : "This account currently signs in with Google. Add a password so you can also sign in with email and safely disconnect Google later."}
              </p>
              {passwordNotice ? (
                <Alert tone="success" title={hasPassword ? "Password updated" : "Password set"} className="mt-4">
                  {passwordNotice}
                </Alert>
              ) : null}
              {passwordError ? (
                <Alert tone="error" title="Password not updated" className="mt-4">
                  {passwordError}
                </Alert>
              ) : null}
              <form
                onSubmit={handleChangePassword}
                className={cn(
                  "mt-4 grid grid-cols-1 gap-4",
                  hasPassword ? "sm:grid-cols-3" : "sm:grid-cols-2",
                )}
                noValidate
              >
                {hasPassword ? (
                  <Field
                    label="Current password"
                    htmlFor="current-password"
                    required
                    error={passwordErrors.current_password}
                  >
                    <Input
                      id="current-password"
                      type="password"
                      value={currentPassword}
                      onChange={(event) => {
                        setCurrentPassword(event.target.value);
                        setPasswordErrors((current) => ({ ...current, current_password: undefined }));
                        setPasswordError(null);
                        setPasswordNotice(null);
                      }}
                      autoComplete="current-password"
                      maxLength={128}
                      disabled={passwordSaving}
                      aria-invalid={Boolean(passwordErrors.current_password)}
                    />
                  </Field>
                ) : null}
                <Field
                  label={hasPassword ? "New password" : "Password"}
                  htmlFor="new-password"
                  required
                  error={passwordErrors.new_password}
                  hint="Min. 10 characters"
                >
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setPasswordErrors((current) => ({ ...current, new_password: undefined }));
                      setPasswordError(null);
                      setPasswordNotice(null);
                    }}
                    autoComplete="new-password"
                    maxLength={128}
                    disabled={passwordSaving}
                    aria-invalid={Boolean(passwordErrors.new_password)}
                  />
                </Field>
                <Field
                  label="Confirm new password"
                  htmlFor="confirm-new-password"
                  required
                  error={passwordErrors.confirm_new_password}
                >
                  <Input
                    id="confirm-new-password"
                    type="password"
                    value={confirmNewPassword}
                    onChange={(event) => {
                      setConfirmNewPassword(event.target.value);
                      setPasswordErrors((current) => ({ ...current, confirm_new_password: undefined }));
                      setPasswordError(null);
                      setPasswordNotice(null);
                    }}
                    autoComplete="new-password"
                    maxLength={128}
                    disabled={passwordSaving}
                    aria-invalid={Boolean(passwordErrors.confirm_new_password)}
                  />
                </Field>
                <div
                  className={cn(
                    "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
                    hasPassword && "sm:col-span-3",
                  )}
                >
                  <p className="text-xs leading-relaxed text-slate-500">{PASSWORD_HELP}</p>
                  <Button type="submit" size="sm" loading={passwordSaving} className="shrink-0">
                    {passwordSaving
                      ? hasPassword
                        ? "Updating…"
                        : "Saving…"
                      : hasPassword
                        ? "Update password"
                        : "Set password"}
                  </Button>
                </div>
              </form>
            </div>

            {/* Session / sign out */}
            <div className="mt-8 flex flex-col gap-4 border-t border-slate-100 pt-7 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500 ring-1 ring-slate-200">
                  <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Current session</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                    Signed in as {account.email}. Signing out ends this session on this browser.
                  </p>
                  {config && localEmailOutbox ? (
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Local development outbox is active, so verification and reset emails are captured locally
                      instead of sent through SMTP.
                    </p>
                  ) : config && !emailDeliveryConfigured ? (
                    <p className="mt-1 text-xs leading-relaxed text-amber-700">
                      Email delivery isn&apos;t configured on this server yet, so verification and reset emails
                      can&apos;t be sent until SMTP settings are added.
                    </p>
                  ) : null}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={signingOut}
                leftIcon={signingOut ? undefined : LogOut}
                onClick={() => void handleSignOut()}
                className="shrink-0 self-start sm:self-auto"
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </div>
          </Card>

          {/* Billing & usage */}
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
                  <h3 className="font-display text-base font-bold text-slate-900">Usage in your account</h3>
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
                ? "Billing is marked as enabled, but no billing portal is linked. Contact support to change plans or payment details."
                : "Online payments aren't connected yet, so there is no checkout, saved card or invoice history. You stay on the Free Plan and nothing is charged."}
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

"use client";

import { ArrowRight, CheckCircle2, MailCheck, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { useAuth } from "@/components/auth/auth-context";
import { authErrorMessage, safeNextPath } from "@/components/auth/auth-messages";
import { LocalEmailOutbox } from "@/components/auth/local-email-outbox";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiError, api } from "@/services/api";
import type { ResendVerificationResponse } from "@/types";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const { user, config, refreshUser } = useAuth();
  const queryToken = searchParams.get("token") || "";
  const fromRegister = searchParams.get("from") === "register";
  const next = safeNextPath(searchParams.get("next"));

  const [token, setToken] = useState(queryToken);
  const [email, setEmail] = useState(searchParams.get("email") || user?.email || "");
  const [verifying, setVerifying] = useState(Boolean(queryToken));
  const [verified, setVerified] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendResult, setResendResult] = useState<ResendVerificationResponse | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const startedToken = useRef<string | null>(null);

  useEffect(() => {
    if (user?.email) setEmail(user.email);
  }, [user?.email]);

  useEffect(() => {
    if (!queryToken || startedToken.current === queryToken) return;
    startedToken.current = queryToken;
    setVerifying(true);
    void (async () => {
      try {
        const response = await api.verifyEmail(queryToken);
        setVerified(true);
        setVerifyError(null);
        setResendResult({ message: response.message, delivery_configured: true, warning: null });
        void refreshUser();
      } catch (err) {
        setVerifyError(
          err instanceof ApiError
            ? authErrorMessage(err.code) || err.message
            : "We couldn't verify this email link. Please try again.",
        );
      } finally {
        setVerifying(false);
      }
    })();
  }, [queryToken, refreshUser]);

  const handleVerify = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setVerifyError("Paste the verification token from your email.");
      return;
    }
    setVerifying(true);
    setVerifyError(null);
    try {
      await api.verifyEmail(trimmed);
      setVerified(true);
      if (user) void refreshUser();
    } catch (err) {
      setVerifyError(
        err instanceof ApiError
          ? authErrorMessage(err.code) || err.message
          : "We couldn't verify this email token. Please try again.",
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    const trimmed = email.trim();
    if (!user && !trimmed) {
      setResendError("Enter your email address so we can resend the verification link.");
      return;
    }
    setResending(true);
    setResendError(null);
    setResendResult(null);
    try {
      const response = await api.resendVerification(user ? undefined : trimmed);
      setResendResult(response);
    } catch (err) {
      if (err instanceof ApiError) {
        setResendError(authErrorMessage(err.code) || err.message);
      } else {
        setResendError("We couldn't resend the verification email. Please try again.");
      }
    } finally {
      setResending(false);
    }
  };

  const deliveryConfigured = config?.email_delivery_configured === true;
  const localOutbox = config?.email_delivery_mode === "outbox";
  const emailMissingConfig = config !== null && !deliveryConfigured;

  return (
    <AuthShell
      title={verified ? "Email verified" : "Verify your email"}
      subtitle={
        verified
          ? "Thanks for confirming your email address. Your account is ready to use."
          : "Confirm your email address to secure your account and enable password recovery."
      }
      footer={
        user ? (
          <Link href={next} className="font-semibold text-brand-700 hover:underline">
            Continue to your workspace
          </Link>
        ) : (
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Back to sign in
          </Link>
        )
      }
    >
      <div className="space-y-5">
        {verified ? (
          <Card className="p-6 sm:p-7">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
              Your email is verified
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {user ? "You can now continue to your workspace." : "You can now sign in to your account."}
            </p>
            <Link
              href={user ? next : "/login"}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-sky-500 px-4 text-sm font-semibold text-white shadow-sm transition hover:from-brand-700 hover:to-sky-600"
            >
              {user ? "Continue to dashboard" : "Sign in"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        ) : (
          <>
            {fromRegister ? (
              <Card className="p-6 sm:p-7">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <MailCheck className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
                  {emailMissingConfig
                    ? "Your account is ready"
                    : localOutbox
                      ? "Local verification email ready"
                      : "Check your inbox"}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {emailMissingConfig ? (
                    <>
                      We created your account
                      {email ? (
                        <>
                          {" "}for <span className="font-semibold text-slate-800">{email}</span>
                        </>
                      ) : null}
                      . Email delivery isn&apos;t configured yet, so you can continue to your
                      dashboard now and verify later.
                    </>
                  ) : localOutbox ? (
                    <>
                      We created your account and captured the verification email
                      {email ? (
                        <>
                          {" "}for <span className="font-semibold text-slate-800">{email}</span>
                        </>
                      ) : null}{" "}
                      in the local outbox below. Open the local link to verify your address.
                    </>
                  ) : (
                    <>
                      We created your account and issued a verification link
                      {email ? (
                        <>
                          {" "}for <span className="font-semibold text-slate-800">{email}</span>
                        </>
                      ) : null}
                      . Open the link in the email to verify your address.
                    </>
                  )}
                </p>
                {emailMissingConfig ? (
                  <Alert tone="warning" title="Email delivery isn't configured" className="mt-4">
                    Add SMTP settings to the backend environment so verification links can reach
                    your inbox.
                  </Alert>
                ) : null}
                {user ? (
                  <Link
                    href={next}
                    className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-sky-500 px-4 text-sm font-semibold text-white shadow-sm transition hover:from-brand-700 hover:to-sky-600"
                  >
                    Continue to dashboard
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link
                    href="/login"
                    className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
                  >
                    Go to sign in
                  </Link>
                )}
              </Card>
            ) : null}

            {localOutbox ? (
              <LocalEmailOutbox
                email={email}
                kind="verification"
                refreshKey={resendResult?.message || ""}
              />
            ) : null}

            <Card className="p-6 sm:p-7">
              {!fromRegister || verifyError ? (
                <>
                  <div className="mb-4 flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                      <ShieldAlert className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {queryToken ? "Verifying your link" : "Verify with a token"}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {queryToken
                          ? "We're checking your verification link."
                          : "Paste the token from your verification email."}
                      </p>
                    </div>
                  </div>
                  {verifyError ? (
                    <Alert tone="error" title="Verification unsuccessful" className="mb-4">
                      {verifyError}
                    </Alert>
                  ) : null}
                  <form onSubmit={handleVerify} className="space-y-4" noValidate>
                    <Field label="Verification token" htmlFor="verify-token">
                      <Input
                        id="verify-token"
                        value={token}
                        onChange={(event) => {
                          setToken(event.target.value);
                          setVerifyError(null);
                        }}
                        placeholder="Paste the token from your email"
                        autoComplete="off"
                        disabled={verifying}
                      />
                    </Field>
                    <Button type="submit" loading={verifying} className="w-full">
                      {verifying ? "Verifying…" : "Verify email"}
                    </Button>
                  </form>
                </>
              ) : null}

              <div className={fromRegister && !verifyError ? "" : "mt-6 border-t border-slate-100 pt-5"}>
                <h3 className="text-sm font-semibold text-slate-900">Didn&apos;t get the email?</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {user
                    ? "Send a fresh verification link to your account email."
                    : "Enter your email and we'll send a new verification link if your account needs one."}
                </p>
                {!user ? (
                  <div className="mt-3">
                    <Field label="Email address" htmlFor="verify-email">
                      <Input
                        id="verify-email"
                        type="email"
                        value={email}
                        onChange={(event) => {
                          setEmail(event.target.value);
                          setResendError(null);
                          setResendResult(null);
                        }}
                        placeholder="you@example.com"
                        autoComplete="email"
                        disabled={resending}
                      />
                    </Field>
                  </div>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  loading={resending}
                  onClick={() => void handleResend()}
                  className="mt-3 w-full"
                >
                  Resend verification email
                </Button>

                {resendError ? (
                  <Alert tone="error" className="mt-4">
                    {resendError}
                  </Alert>
                ) : null}
                {resendResult ? (
                  <Alert
                    tone={resendResult.delivery_configured ? "success" : "warning"}
                    title={
                      resendResult.delivery_configured
                        ? localOutbox
                          ? "Local email captured"
                          : "Email sent"
                        : "Email delivery isn't configured"
                    }
                    className="mt-4"
                  >
                    <p>{resendResult.message}</p>
                    {!resendResult.delivery_configured && resendResult.warning ? (
                      <p className="mt-1 text-xs">{resendResult.warning}</p>
                    ) : null}
                  </Alert>
                ) : null}
              </div>
            </Card>
          </>
        )}
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}

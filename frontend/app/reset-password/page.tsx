"use client";

import { ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { PASSWORD_HELP, PASSWORD_PATTERN, authErrorMessage } from "@/components/auth/auth-messages";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiError, api } from "@/services/api";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";

  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    token?: string;
    password?: string;
    confirm_password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: typeof fieldErrors = {};
    if (!token.trim()) nextErrors.token = "This reset link is missing its token.";
    if (!PASSWORD_PATTERN.test(password)) nextErrors.password = PASSWORD_HELP;
    if (password !== confirmPassword) nextErrors.confirm_password = "Passwords do not match.";
    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const response = await api.resetPassword(token.trim(), password, confirmPassword);
      setSuccess(response.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(authErrorMessage(err.code) || err.message);
      } else {
        setFormError("We couldn't reset your password. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Set a strong password for your AdGenius account. Other active sessions will be signed out."
      footer={
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <Card className="p-6 sm:p-7">
        {success ? (
          <div className="space-y-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="font-display text-lg font-bold text-slate-900">Password updated</h2>
            <p className="text-sm leading-relaxed text-slate-600">{success}</p>
            <Link
              href="/login"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-sky-500 px-4 text-sm font-semibold text-white shadow-sm transition hover:from-brand-700 hover:to-sky-600"
            >
              Continue to sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <>
            {formError ? (
              <Alert tone="error" title="Password not reset" className="mb-5">
                {formError}
              </Alert>
            ) : null}
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {!initialToken ? (
                <Field
                  label="Reset token"
                  htmlFor="reset-token"
                  required
                  error={fieldErrors.token}
                  hint="From your reset email"
                >
                  <Input
                    id="reset-token"
                    value={token}
                    onChange={(event) => {
                      setToken(event.target.value);
                      setFieldErrors((current) => ({ ...current, token: undefined }));
                      setFormError(null);
                    }}
                    placeholder="Paste your reset token"
                    autoComplete="off"
                    disabled={submitting}
                    aria-invalid={Boolean(fieldErrors.token)}
                  />
                </Field>
              ) : null}

              <Field
                label="New password"
                htmlFor="reset-password"
                required
                error={fieldErrors.password}
                hint="Min. 10 characters"
              >
                <Input
                  id="reset-password"
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setFieldErrors((current) => ({ ...current, password: undefined }));
                    setFormError(null);
                  }}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  maxLength={128}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.password)}
                />
              </Field>
              <p className="-mt-1 text-[11px] leading-relaxed text-slate-500">{PASSWORD_HELP}</p>

              <Field
                label="Confirm new password"
                htmlFor="reset-confirm"
                required
                error={fieldErrors.confirm_password}
              >
                <Input
                  id="reset-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setFieldErrors((current) => ({ ...current, confirm_password: undefined }));
                    setFormError(null);
                  }}
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  maxLength={128}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.confirm_password)}
                />
              </Field>

              <Button type="submit" loading={submitting} leftIcon={submitting ? undefined : KeyRound} className="mt-2 w-full">
                {submitting ? "Updating password…" : "Reset password"}
              </Button>
            </form>
          </>
        )}
      </Card>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}

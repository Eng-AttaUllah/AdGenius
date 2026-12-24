"use client";

import { ArrowLeft, MailCheck } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { useAuth } from "@/components/auth/auth-context";
import { authErrorMessage } from "@/components/auth/auth-messages";
import { LocalEmailOutbox } from "@/components/auth/local-email-outbox";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiError, api } from "@/services/api";
import type { ForgotPasswordResponse } from "@/types";

export default function ForgotPasswordPage() {
  const { config } = useAuth();
  const localOutbox = config?.email_delivery_mode === "outbox";
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ForgotPasswordResponse | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setFieldError("Enter the email address for your account.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
      setFieldError("Enter a valid email address.");
      return;
    }
    setFieldError(null);
    setFormError(null);
    setSubmitting(true);
    try {
      const response = await api.forgotPassword(trimmed);
      setResult(response);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(authErrorMessage(err.code) || err.message);
      } else {
        setFormError("We couldn't process that request. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a secure link to choose a new password."
      footer={
        <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      }
    >
      <div className="space-y-5">
        <Card className="p-6 sm:p-7">
          {result ? (
            <div className="space-y-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <MailCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {localOutbox && result.delivery_configured ? "Check your local outbox" : "Check your email"}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">{result.message}</p>
              {!result.delivery_configured ? (
                <Alert tone="warning" title="Email delivery isn't configured">
                  {result.warning ||
                    "This server cannot send email yet. Set the SMTP settings in the backend environment to deliver reset links."}
                </Alert>
              ) : null}
              <Button variant="secondary" className="w-full" onClick={() => setResult(null)}>
                Send to a different email
              </Button>
            </div>
          ) : (
          <>
            {formError ? (
              <Alert tone="error" title="Request not sent" className="mb-5">
                {formError}
              </Alert>
            ) : null}
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <Field label="Email address" htmlFor="forgot-email" required error={fieldError}>
                <Input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFieldError(null);
                    setFormError(null);
                  }}
                  placeholder="you@example.com"
                  autoComplete="email"
                  maxLength={320}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldError)}
                />
              </Field>
              <Button type="submit" loading={submitting} className="w-full">
                {submitting ? "Sending reset link…" : "Send reset link"}
              </Button>
            </form>
            <p className="mt-5 text-xs leading-relaxed text-slate-500">
              For your security, the response is the same whether or not an account exists for that email.
            </p>
          </>
        )}
        </Card>
        {result && localOutbox && result.delivery_configured ? (
          <LocalEmailOutbox email={email.trim()} kind="reset" />
        ) : null}
      </div>
    </AuthShell>
  );
}

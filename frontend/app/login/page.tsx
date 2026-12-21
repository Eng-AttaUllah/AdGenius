"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { useAuth } from "@/components/auth/auth-context";
import {
  EMAIL_PATTERN,
  USERNAME_PATTERN,
  authErrorMessage,
  safeNextPath,
} from "@/components/auth/auth-messages";
import { GoogleAuthButton } from "@/components/auth/google-button";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiError } from "@/services/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));
  const { user, loading, login } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const queryError = searchParams.get("error");
  const queryMessage = authErrorMessage(queryError);
  const registerHref =
    next !== "/dashboard" ? `/register?next=${encodeURIComponent(next)}` : "/register";

  useEffect(() => {
    if (!loading && user) {
      router.replace(next);
    }
  }, [loading, user, next, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: { identifier?: string; password?: string } = {};
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      nextErrors.identifier = "Enter your email or username.";
    } else if (trimmedIdentifier.includes("@")) {
      if (!EMAIL_PATTERN.test(trimmedIdentifier)) {
        nextErrors.identifier = "Enter a valid email address.";
      }
    } else if (!USERNAME_PATTERN.test(trimmedIdentifier.toLowerCase())) {
      nextErrors.identifier =
        "Enter a valid username: 3–30 letters, numbers, dots, dashes or underscores.";
    }
    if (!password) nextErrors.password = "Enter your password.";
    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await login({ identifier: trimmedIdentifier, password, remember_me: remember });
      router.replace(next);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(authErrorMessage(err.code) || err.message);
      } else {
        setFormError("We couldn't sign you in. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to pick up your projects, ads and brand kits where you left off."
      footer={
        <>
          New to AdGenius?{" "}
          <Link href={registerHref} className="font-semibold text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {queryMessage ? (
        <Alert tone="warning" title="Google sign-in" className="mb-5">
          {queryMessage}
        </Alert>
      ) : queryError ? (
        <Alert tone="error" title="Google sign-in" className="mb-5">
          We couldn&apos;t finish Google sign-in. Please try again.
        </Alert>
      ) : null}

      {formError ? (
        <Alert tone="error" title="Sign-in unsuccessful" className="mb-5">
          {formError}
        </Alert>
      ) : null}

      <Card className="p-6 sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Email or username" htmlFor="login-identifier" required error={errors.identifier}>
            <Input
              id="login-identifier"
              type="text"
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                setErrors((current) => ({ ...current, identifier: undefined }));
                setFormError(null);
              }}
              placeholder="you@example.com or your username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={320}
              disabled={submitting}
              autoFocus
              aria-invalid={Boolean(errors.identifier)}
            />
          </Field>

          <Field
            label="Password"
            htmlFor="login-password"
            required
            error={errors.password}
            hint={
              <Link href="/forgot-password" className="font-semibold text-brand-700 hover:underline">
                Forgot password?
              </Link>
            }
          >
            <Input
              id="login-password"
              type="password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
                setFormError(null);
              }}
              placeholder="Enter your password"
              autoComplete="current-password"
              maxLength={128}
              disabled={submitting}
              aria-invalid={Boolean(errors.password)}
            />
          </Field>

          <label className="flex cursor-pointer items-center gap-2.5 pt-0.5 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              disabled={submitting}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600 focus:ring-brand-500"
            />
            Keep me signed in for 30 days
          </label>

          <Button type="submit" loading={submitting} rightIcon={submitting ? undefined : ArrowRight} className="mt-2 w-full">
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <GoogleAuthButton next={next} />

        <p className="mt-5 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
          <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          Sign in is protected with secure sessions. Use your email or username with your password. Forgot your password? You can reset it by email.
        </p>
      </Card>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <LoginForm />
    </Suspense>
  );
}

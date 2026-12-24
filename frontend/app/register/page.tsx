"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { useAuth } from "@/components/auth/auth-context";
import {
  EMAIL_PATTERN,
  PASSWORD_HELP,
  PASSWORD_PATTERN,
  USERNAME_PATTERN,
  authErrorMessage,
  safeNextPath,
} from "@/components/auth/auth-messages";
import { GoogleAuthButton } from "@/components/auth/google-button";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiError } from "@/services/api";

type RegisterErrors = {
  full_name?: string;
  username?: string;
  email?: string;
  password?: string;
  confirm_password?: string;
  accept_terms?: string;
};

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get("next"));
  const { user, loading, register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const registrationInFlight = useRef(false);

  const loginHref = next !== "/dashboard" ? `/login?next=${encodeURIComponent(next)}` : "/login";

  useEffect(() => {
    if (!loading && user && !registrationInFlight.current) {
      router.replace(next);
    }
  }, [loading, user, next, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: RegisterErrors = {};
    const trimmedName = fullName.trim().replace(/\s+/g, " ");
    const trimmedUsername = username.trim().toLowerCase();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) nextErrors.full_name = "Enter your full name.";
    else if (trimmedName.length > 120) nextErrors.full_name = "Keep your name under 120 characters.";
    if (trimmedUsername && !USERNAME_PATTERN.test(trimmedUsername)) {
      nextErrors.username = "Use 3–30 characters: letters, numbers, dots, dashes or underscores.";
    }
    if (!trimmedEmail) nextErrors.email = "Enter your email address.";
    else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!PASSWORD_PATTERN.test(password)) nextErrors.password = PASSWORD_HELP;
    if (password !== confirmPassword) nextErrors.confirm_password = "Passwords do not match.";
    if (!acceptTerms) nextErrors.accept_terms = "Please accept the Terms of Service and Privacy Policy.";

    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    registrationInFlight.current = true;
    try {
      await register({
        full_name: trimmedName,
        username: trimmedUsername || null,
        email: trimmedEmail,
        password,
        confirm_password: confirmPassword,
        accept_terms: acceptTerms,
      });
      const verifyParams = new URLSearchParams({ email: trimmedEmail, from: "register" });
      if (next !== "/dashboard") verifyParams.set("next", next);
      router.replace(`/verify-email?${verifyParams.toString()}`);
      router.refresh();
    } catch (err) {
      registrationInFlight.current = false;
      if (err instanceof ApiError) {
        setFormError(authErrorMessage(err.code) || err.message);
      } else {
        setFormError("We couldn't create your account. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start turning your business into polished ads in a private workspace."
      footer={
        <>
          Already have an account?{" "}
          <Link href={loginHref} className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {formError ? (
        <Alert tone="error" title="Account not created" className="mb-5">
          {formError}
        </Alert>
      ) : null}

      <Card className="p-6 sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="register-name" required error={errors.full_name}>
              <Input
                id="register-name"
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                  setErrors((current) => ({ ...current, full_name: undefined }));
                  setFormError(null);
                }}
                placeholder="Ada Lovelace"
                autoComplete="name"
                autoFocus
                maxLength={120}
                disabled={submitting}
                aria-invalid={Boolean(errors.full_name)}
              />
            </Field>
            <Field
              label="Username"
              htmlFor="register-username"
              optional
              error={errors.username}
              hint="For sign-in"
            >
              <Input
                id="register-username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  setErrors((current) => ({ ...current, username: undefined }));
                  setFormError(null);
                }}
                placeholder="ada.lovelace"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={30}
                disabled={submitting}
                aria-invalid={Boolean(errors.username)}
              />
            </Field>
          </div>

          <Field label="Email address" htmlFor="register-email" required error={errors.email}>
            <Input
              id="register-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrors((current) => ({ ...current, email: undefined }));
                setFormError(null);
              }}
              placeholder="you@example.com"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={320}
              disabled={submitting}
              aria-invalid={Boolean(errors.email)}
            />
          </Field>

          <Field label="Password" htmlFor="register-password" required error={errors.password} hint="Min. 10 characters">
            <Input
              id="register-password"
              type="password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((current) => ({ ...current, password: undefined }));
                setFormError(null);
              }}
              placeholder="Create a strong password"
              autoComplete="new-password"
              maxLength={128}
              disabled={submitting}
              aria-invalid={Boolean(errors.password)}
            />
          </Field>
          <p className="-mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
            <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" aria-hidden="true" />
            {PASSWORD_HELP}
          </p>

          <Field
            label="Confirm password"
            htmlFor="register-confirm"
            required
            error={errors.confirm_password}
          >
            <Input
              id="register-confirm"
              type="password"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setErrors((current) => ({ ...current, confirm_password: undefined }));
                setFormError(null);
              }}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              maxLength={128}
              disabled={submitting}
              aria-invalid={Boolean(errors.confirm_password)}
            />
          </Field>

          <div>
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-600">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(event) => {
                  setAcceptTerms(event.target.checked);
                  setErrors((current) => ({ ...current, accept_terms: undefined }));
                }}
                disabled={submitting}
                aria-invalid={Boolean(errors.accept_terms)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600 focus:ring-brand-500"
              />
              <span>
                I agree to the{" "}
                <a href="/#terms" className="font-semibold text-brand-700 hover:underline">
                  Terms of Service
                </a>{" "}
                and{" "}
                <a href="/#privacy" className="font-semibold text-brand-700 hover:underline">
                  Privacy Policy
                </a>
                .
              </span>
            </label>
            {errors.accept_terms ? (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.accept_terms}</p>
            ) : null}
          </div>

          <Button type="submit" loading={submitting} rightIcon={submitting ? undefined : ArrowRight} className="mt-2 w-full">
            {submitting ? "Creating account…" : "Create account"}
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>

        <GoogleAuthButton next={next} label="Sign up with Google" />
      </Card>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <RegisterForm />
    </Suspense>
  );
}

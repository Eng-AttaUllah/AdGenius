"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  Clock,
  Lightbulb,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { useAccount } from "@/components/account/account-context";
import { AppShell } from "@/components/app-shell";
import { Alert, Badge, Button, Card, Field, Input, Textarea, buttonClass } from "@/components/ui";
import { cn, formatDateTime } from "@/lib/utils";
import { ApiError, api, errorHint } from "@/services/api";
import type { FeedbackCategory, FeedbackPayload, FeedbackReceipt } from "@/types";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const CATEGORIES: {
  value: FeedbackCategory;
  description: string;
  icon: typeof MessageSquare;
}[] = [
  {
    value: "General feedback",
    description: "Thoughts on using AdGenius",
    icon: MessageSquare,
  },
  {
    value: "Feature request",
    description: "Something you'd like to see added",
    icon: Lightbulb,
  },
  {
    value: "Bug report",
    description: "Something didn't work as expected",
    icon: AlertCircle,
  },
  {
    value: "Help and support",
    description: "A question you need help with",
    icon: CircleHelp,
  },
];

type FeedbackErrors = {
  message?: string;
  email?: string;
  name?: string;
};

function FeedbackContent() {
  const { account } = useAccount();
  const [category, setCategory] = useState<FeedbackCategory>("General feedback");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FeedbackErrors>({});
  const [submitError, setSubmitError] = useState<{ message: string; hint: string | null } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<FeedbackReceipt | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("category")?.trim().toLowerCase();
    if (!requested) return;
    const match = CATEGORIES.find((item) => item.value.toLowerCase() === requested);
    if (match) setCategory(match.value);
  }, []);

  useEffect(() => {
    if (!account || prefilled) return;
    setName((current) => current || account.display_name || "");
    setEmail((current) => current || account.email || "");
    setPrefilled(true);
  }, [account, prefilled]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();
    const nextErrors: FeedbackErrors = {};
    if (!trimmedMessage) nextErrors.message = "Write a short message so we know what this is about.";
    else if (trimmedMessage.length < 5) nextErrors.message = "Tell us a little more — at least 5 characters.";
    else if (trimmedMessage.length > 4000) nextErrors.message = "Keep your feedback under 4,000 characters.";
    if (trimmedName.length > 120) nextErrors.name = "Keep your name under 120 characters.";
    if (trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address, or leave it blank.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const payload: FeedbackPayload = {
      name: trimmedName || null,
      email: trimmedEmail || null,
      category,
      message: trimmedMessage,
      page_path: typeof window !== "undefined" ? window.location.pathname : "/feedback",
    };

    setSubmitting(true);
    setErrors({});
    setSubmitError(null);
    try {
      const response = await api.submitFeedback(payload);
      setReceipt(response);
      setMessage("");
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError({ message: err.message, hint: errorHint(err.code) });
      } else {
        setSubmitError({ message: "We couldn't send your feedback. Please try again.", hint: null });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setReceipt(null);
    setSubmitError(null);
    setErrors({});
  };

  return (
    <div className="space-y-7">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            Support
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Feedback</h1>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            Tell us what&apos;s working, what&apos;s missing or what didn&apos;t go as planned. Feedback is saved to
            your account&apos;s workspace database for review.
          </p>
        </div>

        {receipt ? (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
            <Card className="p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <Badge tone="green" dot>
                    Saved
                  </Badge>
                  <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-900">
                    Thanks for the feedback
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{receipt.note}</p>
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Category</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">{receipt.category}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Reference</dt>
                  <dd className="mt-1 truncate font-mono text-xs font-semibold text-slate-700">{receipt.id}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Submitted</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {formatDateTime(receipt.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Status</dt>
                  <dd className="mt-1 text-sm font-semibold capitalize text-slate-800">{receipt.status}</dd>
                </div>
              </dl>

              <div className="mt-5 rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Your message</p>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{receipt.message}</p>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button onClick={resetForm} leftIcon={MessageSquare}>
                  Send more feedback
                </Button>
                <Link href="/dashboard" className={buttonClass("secondary", "md")}>
                  Back to dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </Card>

            <aside className="space-y-5">
              <Card className="p-6">
                <h2 className="font-display text-base font-bold text-slate-900">What happens next</h2>
                <ul className="mt-4 space-y-3 text-[13px] leading-relaxed text-slate-600">
                  <li className="flex gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    Your note is stored locally with status &ldquo;{receipt.status}&rdquo;. Nothing is sent to an
                    external service.
                  </li>
                  <li className="flex gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    This build has no automated email replies, live chat or ticket portal, so there isn&apos;t a
                    guaranteed response time.
                  </li>
                  <li className="flex gap-2.5">
                    <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    Looking for an immediate answer? Check the{" "}
                    <Link href="/help" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                      Help &amp; Support page
                    </Link>
                    .
                  </li>
                </ul>
              </Card>
            </aside>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
            <Card as="section" className="p-6 sm:p-8">
              <div className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">Share your feedback</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Pick the closest category and add as much context as you can. All fields except the message are
                    optional.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-6" noValidate>
                {submitError ? (
                  <Alert tone="error" title="We couldn't save your feedback">
                    <p>{submitError.message}</p>
                    {submitError.hint ? <p className="mt-1.5 text-[13px] opacity-90">{submitError.hint}</p> : null}
                  </Alert>
                ) : null}

                <fieldset disabled={submitting}>
                  <legend className="mb-2.5 text-sm font-medium text-slate-800">What is this about?</legend>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {CATEGORIES.map((item) => {
                      const Icon = item.icon;
                      const selected = category === item.value;
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => {
                            setCategory(item.value);
                            setSubmitError(null);
                          }}
                          aria-pressed={selected}
                          className={cn(
                            "flex items-center gap-3 rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                            selected
                              ? "border-brand-400 bg-brand-50/60 ring-2 ring-brand-500/15"
                              : "border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50/70",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                              selected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500",
                            )}
                          >
                            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-slate-900">{item.value}</span>
                            <span className="mt-0.5 block text-xs text-slate-500">{item.description}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Your name" htmlFor="feedback-name" optional error={errors.name}>
                    <Input
                      id="feedback-name"
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        setErrors((current) => ({ ...current, name: undefined }));
                        setSubmitError(null);
                      }}
                      placeholder="How should we address you?"
                      maxLength={120}
                      autoComplete="name"
                      disabled={submitting}
                      aria-invalid={Boolean(errors.name)}
                    />
                  </Field>
                  <Field label="Email address" htmlFor="feedback-email" optional error={errors.email}>
                    <Input
                      id="feedback-email"
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setErrors((current) => ({ ...current, email: undefined }));
                        setSubmitError(null);
                      }}
                      placeholder="you@example.com"
                      maxLength={320}
                      autoComplete="email"
                      disabled={submitting}
                      aria-invalid={Boolean(errors.email)}
                    />
                  </Field>
                </div>

                <Field
                  label="Message"
                  htmlFor="feedback-message"
                  required
                  hint={`${message.length}/4000`}
                  error={errors.message}
                >
                  <Textarea
                    id="feedback-message"
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      setErrors((current) => ({ ...current, message: undefined }));
                      setSubmitError(null);
                    }}
                    rows={7}
                    maxLength={4000}
                    placeholder="Tell us what happened, what you expected, or what would make this better…"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.message)}
                  />
                </Field>

                <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-slate-500">
                    Saved to your account&apos;s workspace database. No email is sent automatically.
                  </p>
                  <Button
                    type="submit"
                    loading={submitting}
                    leftIcon={submitting ? undefined : Send}
                    className="shrink-0 sm:min-w-[150px]"
                  >
                    {submitting ? "Saving…" : "Send feedback"}
                  </Button>
                </div>
              </form>
            </Card>

            <aside className="space-y-5">
              <Card className="p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-base font-bold text-slate-900">How feedback is handled</h2>
                <ul className="mt-4 space-y-3 text-[13px] leading-relaxed text-slate-600">
                  <li>Your message is stored in this workspace&apos;s local database with a new status.</li>
                  <li>Nothing is sent to an external service, and no automated reply is generated.</li>
                  <li>
                    Include the page you were on and what you clicked if you&apos;re reporting a bug — that makes it
                    easier to reproduce.
                  </li>
                  <li>You can pick &ldquo;Help and support&rdquo; above for a support question.</li>
                </ul>
              </Card>

              <Card className="p-5">
                <div className="flex items-start gap-3">
                  <CircleHelp className="mt-0.5 h-4.5 w-4.5 shrink-0 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Looking for a quick answer?</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Browse setup guides and frequently asked questions on the Help &amp; Support page.
                    </p>
                    <Link
                      href="/help"
                      className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                    >
                      Open Help &amp; Support
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>

              <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white/70 p-4 text-xs leading-relaxed text-slate-500">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                Your name, email and message are optional context for review. Avoid including passwords or private
                keys.
              </div>
            </aside>
          </div>
        )}
      </div>
  );
}

export default function FeedbackPage() {
  return (
    <AppShell>
      <FeedbackContent />
    </AppShell>
  );
}

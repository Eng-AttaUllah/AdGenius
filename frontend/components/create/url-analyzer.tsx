"use client";

import { ArrowRight, Globe, Lock, Search, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiError, errorHint } from "@/services/api";

function normalizeUrlInput(raw: string): { url?: string; error?: string } {
  let value = raw.trim();
  if (!value) return { error: "Enter your website link to continue." };
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value)) {
    value = `https://${value.replace(/^\/+/, "")}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { error: "That doesn't look like a valid website address. Try something like yourbusiness.com." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { error: "We can only read public websites that start with http:// or https://." };
  }
  if (!parsed.hostname || (!parsed.hostname.includes(".") && !parsed.hostname.includes(":"))) {
    return { error: "Enter a full public website address, such as yourbusiness.com." };
  }
  return { url: parsed.toString() };
}

const CHECKLIST = [
  { icon: Search, title: "Pages and wording", text: "Page titles, descriptions, headings and readable text." },
  { icon: Sparkles, title: "Brand details", text: "Possible logos, images, colors and font cues." },
  { icon: ShieldCheck, title: "Contact details", text: "Public social links, email addresses and phone numbers shown on the site." },
];

export function UrlAnalyzer({
  onSubmit,
  busy,
}: {
  onSubmit: (url: string) => Promise<void>;
  busy: boolean;
}) {
  const [url, setUrl] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<ApiError | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldError(null);
    setApiError(null);
    const result = normalizeUrlInput(url);
    if (!result.url) {
      setFieldError(result.error || "Enter a valid website URL.");
      return;
    }
    try {
      await onSubmit(result.url);
    } catch (err) {
      if (err instanceof ApiError) setApiError(err);
      else setApiError(new ApiError("Something went wrong while reading that website. Please try again.", "ERROR", 0));
    }
  };

  const hint = apiError ? errorHint(apiError.code) : null;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_0.65fr]">
      <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-sky-500 text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.8)]">
            <Globe className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Learn from your website</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Paste your public website link. We&apos;ll read your pages, look for your brand details and use them to
              build your profile and ad plan.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
          <Field
            label="Website link"
            htmlFor="website-url"
            error={fieldError ?? undefined}
            hint="Public websites only"
          >
            <div className="relative">
              <Globe
                className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                id="website-url"
                name="url"
                type="text"
                inputMode="url"
                autoComplete="url"
                spellCheck={false}
                placeholder="yourbusiness.com"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (fieldError) setFieldError(null);
                  if (apiError) setApiError(null);
                }}
                aria-invalid={Boolean(fieldError)}
                className="h-13 pl-11 pr-4 text-base"
                disabled={busy}
              />
            </div>
          </Field>

          {apiError ? (
            <Alert tone="error" title="We couldn't read that website">
              <p>{apiError.message}</p>
              {hint ? <p className="mt-1.5 text-[13px] opacity-90">{hint}</p> : null}
            </Alert>
          ) : null}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
            <Button type="submit" size="lg" loading={busy} rightIcon={busy ? undefined : ArrowRight} className="h-12 px-6 text-[15px] sm:h-12">
              {busy ? "Reading website…" : "Read My Website"}
            </Button>
            <p className="flex items-center gap-2 text-xs leading-relaxed text-slate-500">
              <Timer className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              Usually takes 15–60 seconds. Once it&apos;s ready, you can review and edit your profile.
            </p>
          </div>
        </form>

        <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Sparkles className="h-4 w-4 text-brand-600" aria-hidden="true" />
            What AdGenius looks for
          </p>
          <ul className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {CHECKLIST.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex gap-2.5 sm:flex-col sm:gap-2">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="text-[13px] font-semibold text-slate-800">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{item.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <h3 className="font-display text-base font-bold text-slate-900">What happens next</h3>
          <ol className="mt-4 space-y-4">
            {[
              { title: "Safe fetching", text: "We check the link, block private network addresses, follow robots.txt and cap the number of pages." },
              { title: "Gathering brand details", text: "We collect readable text, colors, possible logo files, images and contact links from up to six pages." },
              { title: "Building your profile and plan", text: "We organize only what we found, then draft a direction for your ads." },
            ].map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700 ring-1 ring-brand-100">
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-800">No website yet?</p>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
                That&apos;s fine. Switch to <span className="font-medium text-slate-700">Enter details</span> and tell us
                about your business directly. We&apos;ll take it from there.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

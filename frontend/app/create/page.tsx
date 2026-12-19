"use client";

import { ArrowLeft, Building2, Globe, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { ManualBusinessForm } from "@/components/create/manual-form";
import { UrlAnalyzer } from "@/components/create/url-analyzer";
import { Alert, Tabs } from "@/components/ui";
import { WorkflowSteps } from "@/components/workflow-steps";
import { api } from "@/services/api";
import type { CreateProfilePayload } from "@/types";

type TabValue = "url" | "manual";

type BusyState = {
  title: string;
  subtitle: string;
  steps: string[];
};

export default function CreatePage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabValue>("url");
  const [busy, setBusy] = useState<BusyState | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    api
      .health()
      .then((health) => {
        if (active) setAiConfigured(health.ai_configured);
      })
      .catch(() => {
        if (active) setAiConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAnalyzeUrl = async (url: string) => {
    setBusy({
      title: "Analyzing your website",
      subtitle: "Reading public pages and building your business profile.",
      steps: [
        "Fetching public pages safely",
        "Extracting brand colors, logo & content",
        "Understanding your business with AI",
        "Drafting your advertising strategy",
      ],
    });
    try {
      const response = await api.analyzeUrl(url);
      router.push(`/projects/${response.project_id}`);
    } catch (err) {
      setBusy(null);
      throw err;
    }
  };

  const handleCreateManual = async (payload: CreateProfilePayload) => {
    setBusy({
      title: "Building your business profile",
      subtitle: "Structuring your details and shaping a campaign direction.",
      steps: [
        "Structuring your business profile",
        "Writing your advertising strategy",
        "Preparing your workspace",
      ],
    });
    try {
      const response = await api.createProfile(payload);
      router.push(`/projects/${response.project_id}`);
    } catch (err) {
      setBusy(null);
      throw err;
    }
  };

  return (
    <AppShell>
      <div className="space-y-7">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <WorkflowSteps current={1} />
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to dashboard
            </Link>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Create Advertisement</p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Let&apos;s learn about your business
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Start with your website URL for automatic brand discovery, or enter your business information
              manually. Either way, you&apos;ll review and edit the profile before generating ads.
            </p>
          </div>
        </div>

        {aiConfigured === false ? (
          <Alert tone="warning" title="AI engine not configured yet">
            <span>
              Add <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">OPENAI_API_KEY</code> to{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">backend/.env</code> and restart
              the API server. You can fill in the form now, but analysis will return a configuration error until the
              key is set.
            </span>
          </Alert>
        ) : null}

        <div>
          <Tabs<TabValue>
            ariaLabel="Business information source"
            value={tab}
            onChange={setTab}
            className="w-full sm:w-auto"
            options={[
              { value: "url", label: "Website URL", icon: Globe },
              { value: "manual", label: "Manual Business Info", icon: Building2 },
            ]}
          />
        </div>

        <div role="tabpanel" aria-label={tab === "url" ? "Website URL" : "Manual Business Info"}>
          {tab === "url" ? (
            <UrlAnalyzer onSubmit={handleAnalyzeUrl} busy={busy !== null} />
          ) : (
            <ManualBusinessForm onSubmit={handleCreateManual} busy={busy !== null} />
          )}
        </div>

        <p className="text-center text-xs text-slate-400">
          Prefer to browse first?{" "}
          <Link href="/dashboard" className="font-medium text-slate-600 underline underline-offset-2 hover:text-brand-700">
            Go to your dashboard
          </Link>
        </p>
      </div>

      {/* Processing overlay */}
      {busy ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-ink/75 p-4 backdrop-blur-sm"
          role="status"
          aria-live="polite"
          aria-label={busy.title}
        >
          <div className="my-auto w-full max-w-md animate-fade-up rounded-3xl bg-white p-7 text-center shadow-lift sm:p-8">
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-4 border-brand-100" aria-hidden="true" />
              <span
                className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-brand-600"
                aria-hidden="true"
              />
              <Sparkles className="h-6 w-6 text-brand-600" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-xl font-bold text-slate-900">{busy.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{busy.subtitle}</p>
            <ul className="mt-6 space-y-2 text-left">
              {busy.steps.map((step, index) => (
                <li
                  key={step}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-600"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
                    {index + 1}
                  </span>
                  <span className="flex-1">{step}</span>
                  <span
                    className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-brand-400"
                    style={{ animationDelay: `${index * 220}ms` }}
                    aria-hidden="true"
                  />
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs text-slate-400">
              This can take up to a minute. Please keep this tab open.
            </p>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

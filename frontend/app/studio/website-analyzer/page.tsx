"use client";

import { ArrowUpRight, Globe, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { UrlAnalyzer } from "@/components/create/url-analyzer";
import { Alert, buttonClass } from "@/components/ui";
import { api } from "@/services/api";
import type { ProjectSummary } from "@/types";

export default function WebsiteAnalyzerPage() {
  const router = useRouter();
  const [analyzing, setAnalyzing] = useState(false);
  const [recent, setRecent] = useState<ProjectSummary[] | null>(null);
  const [recentError, setRecentError] = useState<string | null>(null);

  const loadRecent = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setRecent(list.slice(0, 4));
      setRecentError(null);
    } catch {
      setRecent((current) => current ?? []);
      setRecentError("We couldn't load your recent projects right now.");
    }
  }, []);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  const handleAnalyze = async (url: string) => {
    setAnalyzing(true);
    try {
      const response = await api.analyzeUrl(url);
      router.push(`/projects/${response.project_id}`);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              AI Studio
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Website Analyzer
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Paste a public website link and AdGenius will read the key pages, look for brand details and turn what
              it finds into a business profile and ad plan you can edit.
            </p>
          </div>
          <Link href="/create" className={buttonClass("secondary", "md", "shrink-0")}>
            <Sparkles className="h-4 w-4 text-brand-600" aria-hidden="true" />
            Enter details instead
          </Link>
        </div>

        <UrlAnalyzer onSubmit={handleAnalyze} busy={analyzing} />

        {recentError ? (
          <Alert
            tone="warning"
            title="Recent projects unavailable"
            action={
              <button
                type="button"
                onClick={() => void loadRecent()}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
              >
                Try again
              </button>
            }
          >
            {recentError}
          </Alert>
        ) : null}

        {recent && recent.length > 0 ? (
          <section aria-labelledby="recent-projects-heading">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="recent-projects-heading" className="font-display text-lg font-bold text-slate-900">
                Recent projects
              </h2>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
              >
                All projects
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {recent.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-sky-100 font-display text-sm font-extrabold text-brand-700">
                    {(project.business_name || project.name || "A").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 group-hover:text-brand-700">
                      {project.business_name || project.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {project.category || "Draft project"}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-brand-600"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {recent && recent.length === 0 && !recentError ? (
          <Alert tone="info" title="Nothing saved yet">
            When you analyze a website, its business profile will appear here and in{" "}
            <Link href="/projects" className="font-semibold underline underline-offset-2">
              My Projects
            </Link>
            .
          </Alert>
        ) : null}
      </div>
    </AppShell>
  );
}

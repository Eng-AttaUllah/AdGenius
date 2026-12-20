"use client";

import { FolderKanban, Plus, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { ProjectCard } from "@/components/projects/project-card";
import { Alert, Button, EmptyState, Input, Select, Skeleton, buttonClass } from "@/components/ui";
import { pluralize } from "@/lib/utils";
import { ApiError, api } from "@/services/api";
import type { ProjectSummary } from "@/types";

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "profile_ready", label: "Profile ready" },
  { value: "generating", label: "Creating" },
  { value: "completed", label: "Ads ready" },
  { value: "draft", label: "Draft" },
  { value: "failed", label: "Needs attention" },
];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [favoriteBusyId, setFavoriteBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listProjects();
      setProjects(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "We couldn't load your projects. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const list = projects ?? [];
    const needle = query.trim().toLowerCase();
    return list.filter((project) => {
      if (status !== "all" && project.status !== status) return false;
      if (!needle) return true;
      return [project.name, project.business_name, project.category, project.website_url]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [projects, query, status]);

  const handleToggleFavorite = async (project: ProjectSummary) => {
    setFavoriteBusyId(project.id);
    setActionError(null);
    try {
      const updated = await api.setProjectFavorite(project.id, !project.is_favorite);
      setProjects((current) =>
        current?.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)) ?? current,
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "We couldn't update that favorite. Please try again.",
      );
    } finally {
      setFavoriteBusyId(null);
    }
  };

  const handleDelete = async (project: ProjectSummary) => {
    const confirmed = window.confirm(
      `Move "${project.name}" to Trash?\n\nYou can restore the project, its profile and active ads from Trash later. Any ad you moved to Trash separately stays in Trash until you restore it.`,
    );
    if (!confirmed) return;
    setDeletingId(project.id);
    setActionError(null);
    try {
      await api.deleteProject(project.id);
      setProjects((current) => current?.filter((item) => item.id !== project.id) ?? current);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "That project couldn't be moved to Trash. Please try again.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const hasFilters = query.trim().length > 0 || status !== "all";

  return (
    <AppShell>
      <div className="space-y-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Workspace</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Projects
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            Each business you add gets its own space, with a profile, plan, ads and version history.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Button
            variant="secondary"
            onClick={load}
            loading={loading && projects !== null}
            leftIcon={RefreshCw}
            aria-label="Refresh projects"
          >
            Refresh
          </Button>
          <Link href="/create" className={buttonClass("primary", "md")}>
            <Plus className="h-4.5 w-4.5" aria-hidden="true" />
            Create Ad
          </Link>
        </div>
      </div>

      {error ? (
        <Alert
          tone="error"
          title="Couldn't load projects"
          action={
            <Button variant="secondary" size="sm" onClick={load}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}
      {actionError ? (
        <Alert
          tone="error"
          title="That didn't work"
          action={
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs font-semibold underline underline-offset-2"
            >
              Dismiss
            </button>
          }
        >
          {actionError}
        </Alert>
      ) : null}

      {projects !== null && projects.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search projects, businesses or categories…"
              className="pl-10 pr-9"
              aria-label="Search projects"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            wrapperClassName="sm:w-52"
            aria-label="Filter by status"
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      {loading && projects === null ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
              <Skeleton className="aspect-[16/9] w-full rounded-none" />
              <div className="space-y-3 p-5">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-9 w-full rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error && projects === null ? null : (projects?.length ?? 0) === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Start your first one by checking a website or entering your business details yourself."
          action={
            <Link href="/create" className={buttonClass("primary", "md")}>
              <Plus className="h-4.5 w-4.5" aria-hidden="true" />
              Start a Project
            </Link>
          }
          className="bg-white"
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No projects match those filters"
          description="Try a different search or reset the status filter."
          action={
            hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setStatus("all");
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
          className="bg-white"
        />
      ) : (
        <>
          <p className="text-sm text-slate-500">
            Showing {filtered.length} of {pluralize(projects?.length ?? 0, "project")}
          </p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onDelete={handleDelete}
                deleting={deletingId === project.id}
                onToggleFavorite={handleToggleFavorite}
                favoriteBusy={favoriteBusyId === project.id}
              />
            ))}
          </div>
        </>
      )}
      </div>
    </AppShell>
  );
}

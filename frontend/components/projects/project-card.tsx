import { ArrowUpRight, FolderOpen, Globe, Images, Star, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";

import { Badge, buttonClass } from "@/components/ui";
import { cn, formatDateTime, initialsFromName, pluralize, projectStatusMeta, timeAgo } from "@/lib/utils";
import type { ProjectSummary } from "@/types";

export function ProjectCard({
  project,
  onDelete,
  deleting = false,
  onToggleFavorite,
  favoriteBusy = false,
}: {
  project: ProjectSummary;
  onDelete?: (project: ProjectSummary) => void;
  deleting?: boolean;
  onToggleFavorite?: (project: ProjectSummary) => void;
  favoriteBusy?: boolean;
}) {
  const status = projectStatusMeta(project.status);
  const hasProfile = Boolean(project.business_name);

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift">
      <Link
        href={`/projects/${project.id}`}
        className="relative block aspect-[16/9] overflow-hidden bg-slate-100"
        aria-label={`Open project ${project.name}`}
      >
        {project.thumbnail_url ? (
          <img
            src={project.thumbnail_url}
            alt={`Ad preview for ${project.name}`}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-ink via-ink-700 to-brand-800">
            <div className="absolute inset-0 bg-grid opacity-40" aria-hidden="true" />
            <div
              className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-sky-400/25 blur-2xl"
              aria-hidden="true"
            />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/10 font-display text-xl font-extrabold text-white shadow-inner backdrop-blur">
              {initialsFromName(project.business_name || project.name)}
            </span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur">
            {project.source === "url" ? (
              <Globe className="h-3 w-3 text-brand-600" aria-hidden="true" />
            ) : (
              <FolderOpen className="h-3 w-3 text-brand-600" aria-hidden="true" />
            )}
            {project.source === "url" ? "Website" : "Manual"}
          </span>
        </div>
        <div className="absolute right-3 top-3">
          <Badge tone={status.tone} dot className="bg-white/95 shadow-sm backdrop-blur">
            {status.label}
          </Badge>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-display text-[17px] font-bold text-slate-900">
              <Link href={`/projects/${project.id}`} className="hover:text-brand-700">
                {project.name}
              </Link>
            </h3>
            <p className="mt-0.5 truncate text-sm text-slate-500">
              {project.category || (hasProfile ? "Business profile ready" : "Draft, no profile yet")}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {onToggleFavorite ? (
              <button
                type="button"
                onClick={() => onToggleFavorite(project)}
                disabled={favoriteBusy}
                aria-label={project.is_favorite ? `Remove ${project.name} from favorites` : `Add ${project.name} to favorites`}
                aria-pressed={project.is_favorite}
                title={project.is_favorite ? "Remove from favorites" : "Add to favorites"}
                className={cn(
                  "rounded-lg p-2 transition disabled:opacity-50",
                  project.is_favorite
                    ? "text-amber-500 hover:bg-amber-50 hover:text-amber-600"
                    : "text-slate-400 hover:bg-amber-50 hover:text-amber-600",
                )}
              >
                <Star
                  className={cn("h-4 w-4", project.is_favorite && "fill-current", favoriteBusy && "animate-pulse")}
                  aria-hidden="true"
                />
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(project)}
                disabled={deleting}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                aria-label={`Move project ${project.name} to Trash`}
                title="Move to Trash"
              >
                <Trash2 className={cn("h-4 w-4", deleting && "animate-pulse")} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Images className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {project.ad_count > 0
              ? `${pluralize(project.ad_count, "ad")} · ${project.completed_ads} ready`
              : "No ads yet"}
          </span>
          <span title={formatDateTime(project.updated_at)}>Updated {timeAgo(project.updated_at)}</span>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
          <Link href={`/projects/${project.id}`} className={buttonClass("secondary", "sm", "flex-1")}>
            Open project
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {hasProfile ? (
            project.ad_count > 0 ? (
              <Link
                href={`/projects/${project.id}/results`}
                className={buttonClass("subtle", "sm", "flex-1")}
              >
                View ads
              </Link>
            ) : (
              <Link
                href={`/projects/${project.id}/generate`}
                className={buttonClass("primary", "sm", "flex-1")}
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Create Ads
              </Link>
            )
          ) : (
            <Link href="/create" className={buttonClass("primary", "sm", "flex-1")}>
              Add details
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

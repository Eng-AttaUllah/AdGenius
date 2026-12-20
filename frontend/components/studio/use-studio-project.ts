"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiError, api } from "@/services/api";
import type { ProjectDetail, ProjectSummary } from "@/types";

export function useStudioProject() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState("");
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [projectError, setProjectError] = useState<ApiError | null>(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const items = await api.listProjects();
      const usable = items.filter((item) => Boolean(item.business_name));
      setProjects(usable);
      setProjectId((current) => (usable.some((item) => item.id === current) ? current : usable[0]?.id || ""));
    } catch (err) {
      setListError(err instanceof ApiError ? err.message : "We couldn't load your business profiles.");
      setProjects(null);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!projectId) {
      setProject(null);
      setProjectError(null);
      setLoadingProject(false);
      return;
    }
    let cancelled = false;
    setLoadingProject(true);
    setProjectError(null);
    setProject(null);
    api
      .getProject(projectId)
      .then((detail) => {
        if (!cancelled) setProject(detail);
      })
      .catch((err) => {
        if (!cancelled) {
          setProject(null);
          setProjectError(
            err instanceof ApiError ? err : new ApiError("We couldn't load this business profile.", "ERROR", 0),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProject(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const refreshProject = useCallback(async (): Promise<ProjectDetail | null> => {
    if (!projectId) return null;
    try {
      const detail = await api.getProject(projectId);
      setProject(detail);
      setProjectError(null);
      return detail;
    } catch (err) {
      setProjectError(
        err instanceof ApiError ? err : new ApiError("We couldn't load this business profile.", "ERROR", 0),
      );
      return null;
    }
  }, [projectId]);

  return {
    projects,
    loadingList,
    listError,
    reloadList: loadList,
    projectId,
    setProjectId,
    project,
    loadingProject,
    projectError,
    refreshProject,
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, api } from "@/services/api";
import type { HealthStatus } from "@/types";

export type HealthConnectionState = "checking" | "connected" | "disconnected";

export type HealthState = {
  status: HealthConnectionState;
  data: HealthStatus | null;
  error: string | null;
  checkedAt: number | null;
  retry: () => void;
};

const HEALTH_TIMEOUT_MS = 8000;
const POLL_INTERVAL_MS = 60000;

export function useHealth(): HealthState {
  const [state, setState] = useState<Omit<HealthState, "retry">>({
    status: "checking",
    data: null,
    error: null,
    checkedAt: null,
  });
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const load = useCallback(async (showChecking = false) => {
    if (showChecking) {
      setState((current) => ({ ...current, status: "checking", error: null }));
    }
    if (inFlight.current) return;
    inFlight.current = true;

    try {
      const data = await api.health(HEALTH_TIMEOUT_MS);
      if (!mounted.current) return;
      setState({ status: "connected", data, error: null, checkedAt: Date.now() });
    } catch (error) {
      if (!mounted.current) return;
      const message =
        error instanceof ApiError && error.code === "TIMEOUT"
          ? "The API took too long to respond."
          : error instanceof ApiError && error.code === "INVALID_HEALTH_RESPONSE"
            ? "The API returned an unexpected response."
            : "We couldn't reach the AdGenius API. Check your connection and try again.";
      setState({ status: "disconnected", data: null, error: message, checkedAt: Date.now() });
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load(true);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(false);
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [load]);

  const retry = useCallback(() => {
    void load(true);
  }, [load]);

  return { ...state, retry };
}

"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/services/api";
import type { HealthStatus } from "@/types";

export type HealthState = {
  loading: boolean;
  data: HealthStatus | null;
  offline: boolean;
};

export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ loading: true, data: null, offline: false });

  const load = useCallback(async () => {
    try {
      const data = await api.health();
      setState({ loading: false, data, offline: false });
    } catch {
      setState({ loading: false, data: null, offline: true });
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  return state;
}

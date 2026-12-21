"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  ApiError,
  UNAUTHORIZED_EVENT,
  api,
} from "@/services/api";
import type {
  AuthConfig,
  AuthUser,
  LoginPayload,
  RegisterPayload,
} from "@/types";

type AuthContextValue = {
  user: AuthUser | null;
  config: AuthConfig | null;
  loading: boolean;
  error: string | null;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const next = await api.getMe();
      setUser(next);
      setError(null);
      return next;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setUser(null);
        setError(null);
        return null;
      }
      setError(err instanceof ApiError ? err.message : "We couldn't verify your session.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const next = await api.getMe();
        if (!active) return;
        setUser(next);
        setError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setUser(null);
          setError(null);
        } else {
          setUser(null);
          setError(err instanceof ApiError ? err.message : "We couldn't verify your session.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    void api
      .getAuthConfig()
      .then((next) => {
        if (active) setConfig(next);
      })
      .catch(() => {
        // The auth pages still render; provider availability is reported there.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<AuthUser> => {
    const next = await api.login(payload);
    setUser(next);
    setError(null);
    return next;
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<AuthUser> => {
    const next = await api.register(payload);
    setUser(next);
    setError(null);
    return next;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setError(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, config, loading, error, login, register, logout, refreshUser }),
    [user, config, loading, error, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return context;
}

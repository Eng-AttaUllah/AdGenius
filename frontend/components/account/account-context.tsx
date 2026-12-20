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

import { ApiError, api } from "@/services/api";
import type { Account, AccountUpdatePayload } from "@/types";

type AccountContextValue = {
  account: Account | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<Account | null>;
  updateAccount: (payload: AccountUpdatePayload) => Promise<Account>;
};

const AccountContext = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<Account | null> => {
    try {
      const next = await api.getAccount();
      setAccount(next);
      setError(null);
      return next;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Account details aren't available right now.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateAccount = useCallback(async (payload: AccountUpdatePayload): Promise<Account> => {
    const updated = await api.updateAccount(payload);
    setAccount(updated);
    setError(null);
    return updated;
  }, []);

  const value = useMemo<AccountContextValue>(
    () => ({ account, loading, error, refresh, updateAccount }),
    [account, loading, error, refresh, updateAccount],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  const context = useContext(AccountContext);
  if (!context) {
    throw new Error("useAccount must be used inside an AccountProvider.");
  }
  return context;
}

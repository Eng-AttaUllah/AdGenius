"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-20">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-900/[0.04] sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Something went wrong</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">The page could not be displayed.</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          An unexpected client error occurred. Try again — your saved projects, uploads and generated advertisements are stored safely on the backend.
        </p>
        {error?.digest ? (
          <p className="mt-3 font-mono text-[11px] text-slate-400">Reference: {error.digest}</p>
        ) : null}
        <div className="mt-6 flex justify-center">
          <Button variant="primary" onClick={reset}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </div>
    </main>
  );
}

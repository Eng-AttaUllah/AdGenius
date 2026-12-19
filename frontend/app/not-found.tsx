import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

import { buttonClass } from "@/lib/styles";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink px-6 py-20 text-white">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-brand-500/20 blur-3xl" aria-hidden="true" />
      <div className="relative w-full max-w-xl rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center shadow-2xl backdrop-blur sm:p-12">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/15 text-sky-300">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">404 — Page not found</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">This page has moved off the canvas.</h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          The page you are looking for does not exist or was removed. Head back to your dashboard to continue working on your campaigns.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/dashboard" className={buttonClass("primary", "md")}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>
          <Link href="/" className={buttonClass("outline", "md")}>
            Go to homepage
          </Link>
        </div>
      </div>
    </main>
  );
}

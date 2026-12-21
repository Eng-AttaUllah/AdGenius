import type { ReactNode } from "react";
import { Check, ShieldCheck, Sparkles, WandSparkles } from "lucide-react";

import { Logo } from "@/components/logo";

const HIGHLIGHTS = [
  "Turn a website or a quick business brief into ready-to-run ads",
  "Write on-brand copy, design finished images and edit every detail",
  "Keep projects, brand kits, favorites and exports private to your account",
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-ink px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div
          className="pointer-events-none absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-brand-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 -right-20 h-[28rem] w-[28rem] rounded-full bg-sky-400/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <Logo dark href="/" />
        </div>

        <div className="relative max-w-xl py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-200">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Workspace access
          </span>
          <h2 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight xl:text-5xl">
            Your AI ad studio, ready when inspiration strikes.
          </h2>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
            Plan smarter campaigns, generate polished ad designs and keep your whole ad library organized in one
            secure workspace.
          </p>
          <ul className="mt-8 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-slate-200">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
          Protected by secure password hashing and server-side sessions
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8 lg:hidden">
          <Logo href="/" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
            <WandSparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AdGenius AI
          </span>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-2 sm:px-8 lg:px-12 lg:py-12">
          <div className="w-full max-w-md">
            <div className="mb-7">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-[2.1rem]">
                {title}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-[15px]">{subtitle}</p>
            </div>
            {children}
            {footer ? <div className="mt-7 text-center text-sm text-slate-600">{footer}</div> : null}
          </div>
        </div>

        <footer className="px-5 pb-6 text-center text-xs text-slate-400 sm:px-8">
          <LinkText />
        </footer>
      </main>
    </div>
  );
}

function LinkText() {
  return (
    <span>
      By continuing you agree to our{" "}
      <a href="/#terms" className="font-medium text-slate-600 underline-offset-2 hover:underline">
        Terms of Service
      </a>{" "}
      and{" "}
      <a href="/#privacy" className="font-medium text-slate-600 underline-offset-2 hover:underline">
        Privacy Policy
      </a>
      .
    </span>
  );
}

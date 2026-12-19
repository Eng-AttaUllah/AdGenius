import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BrainCircuit,
  Check,
  Download,
  Globe,
  History,
  LayoutTemplate,
  Palette,
  PenLine,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { ExampleAdCard } from "@/components/landing/example-ads";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/lib/styles";
import { AD_FORMATS, BUSINESS_CATEGORIES, CAPABILITIES, HOW_IT_WORKS } from "@/lib/constants";

const CAPABILITY_ICONS: Record<string, LucideIcon> = {
  Globe,
  BrainCircuit,
  PenLine,
  Palette,
  LayoutTemplate,
  History,
};

const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#capabilities", label: "Capabilities" },
  { href: "#examples", label: "Examples" },
  { href: "#formats", label: "Formats" },
];

const HERO_POINTS = [
  "Analyzes your website or business details",
  "Writes strategy and multiple ad variations",
  "Compose-ready designs you can fully customize",
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      {/* ---------------------------------------------------------------- */}
      {/* Header + Hero                                                    */}
      {/* ---------------------------------------------------------------- */}
      <section className="relative isolate overflow-hidden bg-ink text-white">
        <div className="absolute inset-0 bg-hero-glow" aria-hidden="true" />
        <div className="absolute inset-0 bg-grid opacity-60" aria-hidden="true" />
        <div
          className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent"
          aria-hidden="true"
        />

        <header className="relative z-20 mx-auto flex h-20 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <Logo dark href="/" />
          <nav aria-label="Primary" className="hidden items-center gap-8 lg:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-slate-300 transition hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard"
              className="hidden items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/5 hover:text-white sm:inline-flex"
            >
              Dashboard
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/create" className={buttonClass("primary", "sm", "px-4 sm:h-10")}>
              Create Your First Ad
            </Link>
          </div>
        </header>

        <div className="relative z-10 mx-auto grid grid-cols-1 w-full max-w-7xl items-center gap-14 px-5 pb-24 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8 lg:pb-32 lg:pt-20">
          <div className="max-w-2xl">
            <div className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pl-2 pr-4 text-xs font-medium text-slate-200 backdrop-blur">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-sky-400">
                <Sparkles className="h-3 w-3 text-white" aria-hidden="true" />
              </span>
              AI marketing agents · from business to finished ad
            </div>

            <h1 className="mt-6 animate-fade-up font-display text-[2.65rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-balance text-white animation-delay-150 sm:text-6xl lg:text-[4.15rem]">
              Turn Any Business Into a{" "}
              <span className="text-gradient">Stunning Advertisement</span> With AI.
            </h1>

            <p className="mt-6 max-w-xl animate-fade-up text-lg leading-relaxed text-slate-300 animation-delay-300 sm:text-xl">
              AdGenius AI analyzes your website or business details, builds a marketing strategy, writes on-brand
              copy, and designs ready-to-publish advertisements in minutes.
            </p>

            <div className="mt-8 flex animate-fade-up flex-col gap-3 animation-delay-450 sm:flex-row sm:items-center">
              <Link href="/create" className={buttonClass("primary", "lg", "group h-13 px-7 text-base")}>
                Create Your First Ad
                <ArrowRight
                  className="h-4.5 w-4.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link href="/dashboard" className={buttonClass("outline", "lg", "h-13 px-7 text-base")}>
                <PlayCircle className="h-4.5 w-4.5" aria-hidden="true" />
                Explore Dashboard
              </Link>
            </div>

            <ul className="mt-8 flex animate-fade-up flex-col gap-2.5 text-sm text-slate-300 animation-delay-450 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {HERO_POINTS.map((point) => (
                <li key={point} className="flex items-center gap-2">
                  <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-sky-400/15">
                    <Check className="h-3 w-3 text-sky-300" strokeWidth={3} aria-hidden="true" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>

          {/* Hero visual */}
          <div className="relative mx-auto w-full max-w-[560px] animate-fade-up animation-delay-300 lg:max-w-none">
            <div
              className="absolute left-1/2 top-1/2 h-[110%] w-[110%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(56,189,248,0.28),transparent)]"
              aria-hidden="true"
            />
            <div className="relative mx-auto aspect-[1.02/1] w-full max-w-[540px]">
              {/* Back plate */}
              <div
                className="absolute left-[8%] top-[7%] h-[78%] w-[62%] rotate-[-9deg] rounded-[2rem] border border-white/10 bg-white/[0.04] backdrop-blur-sm"
                aria-hidden="true"
              />

              {/* Coffee card */}
              <div className="absolute left-[2%] top-[6%] w-[50%] -rotate-[5deg] animate-float-slow">
                <div className="rounded-[1.6rem] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)]">
                  <ExampleAdCard variant="coffee" />
                </div>
              </div>

              {/* Studio card */}
              <div className="absolute right-[0%] top-[20%] w-[52%] rotate-[4deg] animate-float-slower">
                <div className="rounded-[1.6rem] shadow-[0_40px_90px_-25px_rgba(2,12,40,0.9)]">
                  <ExampleAdCard variant="studio" />
                </div>
              </div>

              {/* Floating UI chips */}
              <div className="absolute right-[4%] top-[3%] flex rotate-[3deg] items-center gap-3 rounded-2xl border border-white/15 bg-ink-800/85 px-4 py-3 shadow-2xl backdrop-blur-md">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <WandSparkles className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Generated</p>
                  <p className="text-sm font-semibold text-white">3 ad variations ready</p>
                </div>
              </div>

              <div className="absolute bottom-[3%] left-[8%] flex -rotate-[2deg] items-center gap-3 rounded-2xl border border-white/15 bg-ink-800/85 px-4 py-3 shadow-2xl backdrop-blur-md">
                <div className="flex -space-x-1.5" aria-hidden="true">
                  {["#0B1F3A", "#E0A45B", "#7C3AED", "#0EA5E9"].map((color) => (
                    <span
                      key={color}
                      className="h-6 w-6 rounded-full border-2 border-ink-800"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
                <div className="leading-tight">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Brand-matched</p>
                  <p className="text-sm font-semibold text-white">Colors · logo · product</p>
                </div>
              </div>

              <div className="absolute bottom-[8%] right-[2%] flex rotate-[3deg] items-center gap-2.5 rounded-2xl border border-white/15 bg-ink-800/85 px-4 py-3 shadow-2xl backdrop-blur-md">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-400/15 text-sky-300">
                  <Download className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-white">PNG &amp; JPG</p>
                  <p className="text-[11px] text-slate-400">Export in one click</p>
                </div>
              </div>
            </div>
            <p className="relative mt-2 text-center text-[11px] text-slate-500">
              Illustrative examples — your ads are generated from your own business.
            </p>
          </div>
        </div>

        {/* Categories strip */}
        <div className="relative z-10 border-t border-white/10 bg-black/15">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-5 py-6 sm:px-8 lg:flex-row lg:justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
              Built for every kind of business
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {BUSINESS_CATEGORIES.filter((category) => category !== "Other").slice(0, 9).map((category) => (
                <span
                  key={category}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300"
                >
                  {category}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* How it works                                                     */}
      {/* ---------------------------------------------------------------- */}
      <section id="how-it-works" className="relative scroll-mt-20 bg-white py-24 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">From link to launch</p>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-balance text-slate-900 sm:text-4xl">
              Your entire ad studio, working as one team
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Four specialized AI agents and a precision design engine turn what makes your business unique into
              finished creative — while keeping you in control of every word and pixel.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item, index) => (
              <div
                key={item.step}
                className="group relative rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-4xl font-extrabold tracking-tight text-brand-100 transition-colors group-hover:text-brand-200">
                    {item.step}
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    {index === 0 ? (
                      <Globe className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : index === 1 ? (
                      <BrainCircuit className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : index === 2 ? (
                      <PenLine className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <Palette className="h-4.5 w-4.5" aria-hidden="true" />
                    )}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-lg font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 flex justify-center">
            <Link href="/create" className={buttonClass("primary", "md", "group")}>
              Start with your business
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Capabilities                                                     */}
      {/* ---------------------------------------------------------------- */}
      <section id="capabilities" className="relative scroll-mt-20 overflow-hidden bg-ink py-24 text-white sm:py-28">
        <div className="absolute inset-0 bg-grid opacity-35" aria-hidden="true" />
        <div
          className="absolute left-1/2 top-0 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-brand-600/20 blur-[110px]"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">Capabilities</p>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-balance text-white sm:text-4xl">
              Everything you need to go from idea to finished ad
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
              Purpose-built agents for research, strategy and copy. A deterministic design engine for layout,
              typography and exports. Each step is visible, editable and saved to your project.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((capability) => {
              const Icon = CAPABILITY_ICONS[capability.icon] ?? Sparkles;
              return (
                <div key={capability.title} className="group bg-ink/95 p-7 transition-colors hover:bg-ink-800">
                  <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-brand-500/25 to-sky-400/10 text-sky-300 transition-transform duration-300 group-hover:scale-105">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-lg font-bold text-white">{capability.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-400">{capability.description}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, title: "Careful by design", text: "The analyzer respects robots.txt and blocks private network addresses." },
              { icon: Zap, title: "No invented offers", text: "Copy is grounded in your real profile — no fabricated prices, awards or reviews." },
              { icon: Bookmark, title: "Your work is saved", text: "Profiles, ads, saved favorites and version history live in your local workspace." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-400">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Examples                                                         */}
      {/* ---------------------------------------------------------------- */}
      <section id="examples" className="scroll-mt-20 bg-mist py-24 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">A glimpse of the output</p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-balance text-slate-900 sm:text-4xl">
                One platform. Every visual identity.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
                Color palettes, typography, layouts and imagery adapt to each business — a cozy café, a B2B studio
                or a skincare label should never look the same.
              </p>
            </div>
            <Link href="/create" className={buttonClass("dark", "md", "shrink-0 group")}>
              Design yours
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-3">
            {(
              [
                { variant: "coffee", category: "Restaurant / Café", name: "Harbor & Hearth", style: "Warm · Modern" },
                { variant: "studio", category: "Software / SaaS", name: "Northwind Studio", style: "Corporate · Bold" },
                { variant: "bloom", category: "Beauty & Fashion", name: "Bloom Skincare", style: "Minimalist · Soft" },
              ] as const
            ).map((example) => (
              <figure key={example.variant} className="group">
                <div className="overflow-hidden rounded-[1.7rem] bg-white p-3 shadow-card ring-1 ring-slate-200/70 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:shadow-lift">
                  <ExampleAdCard variant={example.variant} />
                </div>
                <figcaption className="mt-4 flex items-center justify-between gap-4 px-1">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{example.name}</p>
                    <p className="text-xs text-slate-500">{example.category}</p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                    {example.style}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-8 text-center text-xs text-slate-500">
            Illustrative design examples created for this page. Your generated ads are built from your own business
            profile and brand assets.
          </p>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Formats                                                          */}
      {/* ---------------------------------------------------------------- */}
      <section id="formats" className="scroll-mt-20 bg-white py-24 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Formats &amp; export</p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-balance text-slate-900 sm:text-4xl">
                Made for the places your customers actually look
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
                Pick a ready-made format or dial in custom dimensions. The layout engine adapts typography, product
                placement and spacing to every canvas, then exports crisp PNG or JPG files.
              </p>
              <ul className="mt-7 space-y-3">
                {[
                  "Five presets: Instagram Square & Story, Facebook Post, LinkedIn Post, Website Banner",
                  "Custom sizes from 320 to 4096 pixels with automatic layout suggestions",
                  "Logo, product image, colors, typography, copy and layout all editable",
                  "Version history on every edit and regeneration — restore any earlier look",
                ].map((point) => (
                  <li key={point} className="flex items-start gap-3 text-sm leading-relaxed text-slate-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-mist p-6 shadow-card sm:p-8">
              <div className="mb-6 flex items-center justify-between">
                <p className="font-display text-sm font-bold text-slate-800">Ready-made formats</p>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                  + Custom size
                </span>
              </div>
              <div className="space-y-3">
                {AD_FORMATS.map((format) => (
                  <div
                    key={format.key}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/70 bg-white px-4 py-3.5 shadow-sm transition hover:border-brand-200"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                        <span
                          className="rounded-[3px] bg-gradient-to-br from-brand-500 to-sky-400 shadow-sm"
                          style={{
                            width: format.width >= format.height ? (format.width / format.height >= 2 ? 30 : 26) : 14,
                            height: format.width >= format.height ? (format.width / format.height >= 2 ? 9 : 18) : 25,
                          }}
                          aria-hidden="true"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{format.label}</p>
                        <p className="truncate text-xs text-slate-500">{format.use}</p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-medium text-slate-500">
                      {format.width}×{format.height}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 px-4 py-3.5 text-sm text-brand-900">
                <Download className="h-4.5 w-4.5 shrink-0 text-brand-600" aria-hidden="true" />
                Export any finished ad as <span className="font-semibold">PNG</span> or{" "}
                <span className="font-semibold">JPG</span>.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* CTA                                                              */}
      {/* ---------------------------------------------------------------- */}
      <section className="bg-white px-5 pb-24 sm:px-8 sm:pb-28">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-cta-glow px-6 py-16 text-center text-white shadow-lift sm:px-12 sm:py-20">
          <div className="absolute inset-0 bg-grid opacity-30" aria-hidden="true" />
          <div className="relative mx-auto max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">Your next campaign starts here</p>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">
              Ready to turn your business into its next great ad?
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Share a website link or a few details about what you do. In minutes you&apos;ll have a strategy, copy
              variations and finished designs you can refine and export.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/create" className={buttonClass("primary", "lg", "group h-13 px-8 text-base")}>
                Create Your First Ad
                <ArrowRight className="h-4.5 w-4.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link href="/dashboard" className={buttonClass("outline", "lg", "h-13 px-8 text-base")}>
                Open Dashboard
              </Link>
            </div>
            <p className="mt-6 text-xs text-slate-400">
              No design skills needed · Editable copy, colors &amp; layouts · PNG and JPG export
            </p>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Footer                                                           */}
      {/* ---------------------------------------------------------------- */}
      <footer className="border-t border-slate-200 bg-mist">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-12 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              An AI advertising studio that understands your business, writes the strategy and copy, and composes
              finished ads you can customize.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-10 gap-y-6">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Product</p>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#how-it-works" className="text-slate-600 transition hover:text-brand-600">How it works</a>
                </li>
                <li>
                  <a href="#capabilities" className="text-slate-600 transition hover:text-brand-600">Capabilities</a>
                </li>
                <li>
                  <a href="#formats" className="text-slate-600 transition hover:text-brand-600">Formats</a>
                </li>
              </ul>
            </div>
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link href="/create" className="text-slate-600 transition hover:text-brand-600">Create an ad</Link>
                </li>
                <li>
                  <Link href="/dashboard" className="text-slate-600 transition hover:text-brand-600">Dashboard</Link>
                </li>
                <li>
                  <Link href="/projects" className="text-slate-600 transition hover:text-brand-600">Projects</Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-200">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p>© {new Date().getFullYear()} AdGenius AI. All rights reserved.</p>
            <p>AI-generated drafts should be reviewed before publishing.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

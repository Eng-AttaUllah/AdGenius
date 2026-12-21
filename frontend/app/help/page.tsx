"use client";

import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  FolderKanban,
  Globe,
  ImagePlus,
  Lightbulb,
  MessageSquare,
  Palette,
  PenLine,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { Card, buttonClass } from "@/components/ui";

type FaqItem = {
  question: string;
  answer: string;
  category: string;
};

const FAQ_ITEMS: FaqItem[] = [
  {
    category: "Getting started",
    question: "How do I create my first advertisement?",
    answer:
      "Open Create New Ad from the sidebar. Paste a public website link or enter your business details manually, then finish the business profile. Once the profile is saved, open the project and choose Create Ads, or use Image Generator in AI Studio to pick the format, visual style and number of ads. When generation finishes, each design appears in the project results and in My Advertisements.",
  },
  {
    category: "Getting started",
    question: "What do I need before generating ads?",
    answer:
      "You need a saved business profile and a working AI provider. The profile gives AdGenius your business name, description, audience, brand colors and tone. AI copy and image generation also require OPENAI_API_KEY to be configured on the backend; the status chip at the bottom of the sidebar shows whether the AI connection is ready. Without a key, you can still edit your profile, manage brand kits, organize favorites and Trash, and adjust workspace settings.",
  },
  {
    category: "Brand & design",
    question: "How do brand fonts work?",
    answer:
      "Open Brand Kit, choose a business, and select up to three supported fonts: Sans, Display and Serif. The first selected font becomes the primary default for newly generated ads for that business. Use Make default to move another selected font to the front. Each individual ad can still override the font while editing, and clearing all fonts returns ads to the style-based default.",
  },
  {
    category: "Brand & design",
    question: "Where do I change brand colors, logos or business details?",
    answer:
      "Brand Kit gives you an overview of each business and quick control over fonts. For full edits — description, colors, logo, product photos, audience, services and other profile fields — open the project from Brand Kit or My Projects and use the profile editor there. Changes are saved to that business and used in future copy, plans and ad designs.",
  },
  {
    category: "Ads & library",
    question: "Where do deleted projects and ads go?",
    answer:
      "Moving a project or ad to Trash is a soft delete: it disappears from your active workspace but stays in Trash. Open Trash from the Library section to restore it or delete it permanently. Restoring a trashed project brings back its profile, plan and active ads; any ad you moved to Trash separately stays in Trash and becomes visible there again once its project is restored. Permanent deletion removes the database records and stored files and cannot be undone.",
  },
  {
    category: "Ads & library",
    question: "How do Favorites work?",
    answer:
      "Click the star on any project card to add that project to Favorites. Use the bookmark button on a finished ad to save the ad. Favorites lists both favorited projects and saved ads in one place. Removing a favorite or unsaving an ad does not delete anything — the item remains available in My Projects or My Advertisements.",
  },
  {
    category: "Ads & library",
    question: "What sizes can I generate, and how do downloads work?",
    answer:
      "Image Generator includes five handy presets for Instagram Square, Instagram Story, Facebook Post, LinkedIn Post and Website Banner, and the full ad generator also lets you enter a custom width and height from 320 to 4096 pixels. Finished ads offer PNG and JPG downloads. Edits and new backgrounds are saved as versions you can restore from the ad editor.",
  },
  {
    category: "Account & billing",
    question: "What is included in the Free Plan?",
    answer:
      "This workspace runs on the Free Plan, which includes unlimited business profiles, AI ad plans, copy and designs, the image editor with version history, Favorites, Trash and downloads. There is no online payment provider connected in this build, so there is no checkout, saved card, subscription renewal or invoice history, and nothing is charged.",
  },
  {
    category: "Account & billing",
    question: "How do I manage my account or sign out?",
    answer:
      "Open Settings from the profile menu in the sidebar to update your name, username, profile photo, password and connected sign-in providers. You can also resend email verification and review your plan and usage there. Use Sign Out in the profile menu or Settings to end your session on this browser. If you sign in with Google, set a password by email before disconnecting Google so you don't lose access to your account.",
  },
  {
    category: "Troubleshooting",
    question: "Why didn't I receive a verification or password reset email?",
    answer:
      "Transactional email requires SMTP settings in the backend environment (SMTP_HOST, SMTP_FROM_EMAIL and related variables). If email delivery isn't configured, the app will report that instead of pretending a message was sent. Once SMTP is configured, check your spam folder and use Resend verification in Settings or request another password reset email.",
  },
  {
    category: "Troubleshooting",
    question: "Why did copy or image generation fail?",
    answer:
      "Check the AI status chip at the bottom of the sidebar. If it says the AI provider isn't configured, add OPENAI_API_KEY to the backend environment and restart the API server. Temporary rate limits or provider errors can be retried from the same screen; if an ad fails after its copy was created, the copy is kept so you can try a new background without rewriting it. Your business profile and library remain unaffected.",
  },
  {
    category: "Troubleshooting",
    question: "How do I send feedback or get support?",
    answer:
      "Use the Feedback link in the sidebar or the Help & Support page to open the feedback form. Feedback is saved to your account's workspace database so it can be reviewed later. This build does not include live chat or a support email inbox, so the feedback form is the support channel available here.",
  },
];

const QUICK_START = [
  {
    step: "01",
    title: "Add a business",
    description: "Analyze a website or enter the details yourself. Your profile becomes the source for every ad.",
    href: "/create",
    action: "Create New Ad",
    icon: Sparkles,
  },
  {
    step: "02",
    title: "Shape your brand kit",
    description: "Choose brand fonts and keep colors, logos and business details up to date before you generate.",
    href: "/brand-kit",
    action: "Open Brand Kit",
    icon: Palette,
  },
  {
    step: "03",
    title: "Generate ads",
    description: "Pick a business, format, visual style and goal. AdGenius writes copy, creates visuals and lays them out.",
    href: "/studio/image-generator",
    action: "Open Image Generator",
    icon: ImagePlus,
  },
  {
    step: "04",
    title: "Organize & reuse",
    description: "Find every design across projects in My Advertisements, save favorites and restore anything from Trash.",
    href: "/advertisements",
    action: "My Advertisements",
    icon: FolderKanban,
  },
];

const STUDIO_TOOLS = [
  {
    title: "Website Analyzer",
    description: "Turn a public website into a business profile, plan and ad-ready brand details.",
    href: "/studio/website-analyzer",
    icon: Globe,
  },
  {
    title: "AI Ad Copywriter",
    description: "Write several ready-to-use headline, description, caption and hashtag options.",
    href: "/studio/copywriter",
    icon: PenLine,
  },
  {
    title: "Image Generator",
    description: "Create finished ad designs in the right size with backgrounds, copy and brand assets.",
    href: "/studio/image-generator",
    icon: ImagePlus,
  },
  {
    title: "Marketing Strategy",
    description: "Review positioning, audience, visual direction and recommended ad types for a business.",
    href: "/studio/marketing-strategy",
    icon: Lightbulb,
  },
];

export default function HelpPage() {
  const [query, setQuery] = useState("");

  const filteredFaqs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return FAQ_ITEMS;
    return FAQ_ITEMS.filter((item) =>
      `${item.question} ${item.answer} ${item.category}`.toLowerCase().includes(needle),
    );
  }, [query]);

  return (
    <AppShell>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
              <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
              Support
            </p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Help &amp; Support
            </h1>
            <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              Quick answers about creating ads, brand kits, favorites, Trash and your account.
            </p>
          </div>
          <Link
            href="/feedback?category=Help%20and%20support"
            className={buttonClass("primary", "md", "shrink-0 self-start lg:self-auto")}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            Get help
          </Link>
        </div>

        <section aria-labelledby="quick-start-heading">
          <div className="mb-4 flex items-center gap-2">
            <BookOpen className="h-4.5 w-4.5 text-brand-600" aria-hidden="true" />
            <h2 id="quick-start-heading" className="font-display text-xl font-extrabold text-slate-900">
              Quick start
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {QUICK_START.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.step} className="flex flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-xs font-extrabold tracking-[0.16em] text-slate-300">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-slate-600">{item.description}</p>
                  <Link
                    href={item.href}
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
                  >
                    {item.action}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Card>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="studio-tools-heading">
          <div className="mb-4">
            <h2 id="studio-tools-heading" className="font-display text-xl font-extrabold text-slate-900">
              AI Studio tools
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Start from a public website or one of your saved business profiles; each tool works with your real
              profile details.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STUDIO_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className="group flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-sky-100 text-brand-600 ring-1 ring-brand-100">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900 group-hover:text-brand-700">
                    {tool.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-slate-600">{tool.description}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                    Open tool
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="faq-heading">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="faq-heading" className="font-display text-xl font-extrabold text-slate-900">
                Frequently asked questions
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                {filteredFaqs.length} of {FAQ_ITEMS.length} answers
              </p>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search help topics…"
                aria-label="Search frequently asked questions"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          {filteredFaqs.length === 0 ? (
            <Card className="p-8 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Search className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-lg font-bold text-slate-900">No answers match that search</h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
                Try a different word, or send us the question through the feedback form and we&apos;ll take a look.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className={buttonClass("secondary", "sm")}
                >
                  Clear search
                </button>
                <Link href="/feedback?category=Help%20and%20support" className={buttonClass("primary", "sm")}>
                  Ask for help
                </Link>
              </div>
            </Card>
          ) : (
            <Card className="divide-y divide-slate-100 overflow-hidden">
              {filteredFaqs.map((item, index) => (
                <details key={item.question} className="group" open={index === 0 && !query}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/70 sm:px-6 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-brand-600">
                        {item.category}
                      </span>
                      <span className="mt-1 block text-sm font-semibold text-slate-900 sm:text-[15px]">
                        {item.question}
                      </span>
                    </span>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition group-open:rotate-45 group-open:border-brand-200 group-open:text-brand-600">
                      <span className="relative block h-3.5 w-3.5" aria-hidden="true">
                        <span className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 rounded bg-current" />
                        <span className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 rounded bg-current" />
                      </span>
                    </span>
                  </summary>
                  <div className="px-5 pb-5 sm:px-6">
                    <p className="max-w-4xl text-sm leading-relaxed text-slate-600">{item.answer}</p>
                  </div>
                </details>
              ))}
            </Card>
          )}
        </section>

        <Card className="relative overflow-hidden border-0 bg-ink p-6 text-white shadow-glow sm:p-8">
          <div
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-sky-300">
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                Still need a hand?
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight">
                Send us a note through Feedback
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Describe what happened, what you expected and which page you were on. Requests are saved in this local
                workspace database for review. There is no live chat or external support inbox configured in this
                build.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link
                href="/feedback?category=Help%20and%20support"
                className={buttonClass("primary", "md")}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                Open feedback form
              </Link>
              <Link
                href="/feedback?category=Bug%20report"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <Star className="h-4 w-4" aria-hidden="true" />
                Report a bug
              </Link>
              <Link
                href="/trash"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Restore something
              </Link>
            </div>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}

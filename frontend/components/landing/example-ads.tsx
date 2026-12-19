import { cn } from "@/lib/utils";

type Variant = "coffee" | "studio" | "bloom";

/**
 * Purely decorative, CSS-illustrated ad concepts used on the landing page.
 * They are labelled as illustrative examples in the UI and are not generated
 * results from the backend.
 */
export function ExampleAdCard({ variant, className }: { variant: Variant; className?: string }) {
  if (variant === "coffee") return <CoffeeAd className={className} />;
  if (variant === "studio") return <StudioAd className={className} />;
  return <BloomAd className={className} />;
}

function CoffeeAd({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "@container relative aspect-[4/5] w-full select-none overflow-hidden rounded-[1.4rem] bg-[#2b160c] text-white shadow-lift ring-1 ring-white/10",
        className,
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0" style={{ background: "linear-gradient(155deg,#1d0f08 0%,#4a2513 46%,#b56d35 100%)" }} />
      <div className="absolute -right-[18%] top-[4%] aspect-square w-[72%] rounded-full bg-[#f5b46a]/30 blur-2xl" />
      <div className="absolute left-[6%] top-[22%] aspect-square w-[46%] rounded-full border border-[#f3d2a2]/25" />

      <div className="relative flex h-full flex-col p-[7cqw]">
        <div className="flex items-center justify-between text-[2.7cqw] font-semibold uppercase tracking-[0.24em] text-[#f6e3c9]">
          <span className="flex items-center gap-1.5">
            <span className="flex h-[5.6cqw] w-[5.6cqw] items-center justify-center rounded-full border border-[#f5d7af]/60 text-[2.6cqw] font-bold">
              H
            </span>
            Harbor &amp; Hearth
          </span>
          <span className="opacity-70">Café</span>
        </div>

        {/* Cup illustration */}
        <div className="pointer-events-none absolute right-[4%] top-[17%] h-[46%] w-[58%]">
          <div className="absolute bottom-[3%] left-[2%] h-[17%] w-[86%] rounded-[50%] bg-[#120804]/45 blur-sm" />
          <div className="absolute bottom-[7%] left-[10%] h-[16%] w-[80%] rounded-[50%] border border-[#f3d6ae]/60 bg-gradient-to-b from-[#f0d9bd] to-[#b78a5d] shadow-xl" />
          <div className="absolute left-[19%] top-[15%] h-[60%] w-[58%] rotate-[-6deg] rounded-b-[46%] rounded-t-[16%] bg-gradient-to-br from-[#fbf1e3] via-[#e8cba9] to-[#b78152] shadow-[0_28px_50px_-16px_rgba(0,0,0,0.75)]">
            <div className="absolute -top-[7%] left-[2%] right-[2%] h-[20%] rounded-[50%] bg-[#2f170b] shadow-[inset_0_4px_10px_rgba(255,255,255,0.18)] ring-[3px] ring-[#f4e3cd]" />
            <div className="absolute left-[12%] top-[34%] h-[42%] w-[8%] rounded-full bg-white/25 blur-[1px]" />
          </div>
          <div className="absolute right-[4%] top-[23%] h-[36%] w-[28%] rotate-[-6deg] rounded-full border-[1.4cqw] border-[#d7b58a]" />
          <svg viewBox="0 0 80 60" className="absolute left-[25%] top-[-9%] h-[24%] w-[48%] opacity-55">
            <path d="M14 52 C4 36 24 28 16 8" fill="none" stroke="#fbe9d2" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M40 50 C30 34 50 26 42 4" fill="none" stroke="#fbe9d2" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M64 52 C54 36 74 28 66 8" fill="none" stroke="#fbe9d2" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        </div>

        <div className="mt-auto">
          <p className="mb-[3cqw] inline-flex items-center gap-2 rounded-full border border-[#f3d2a2]/35 bg-black/20 px-[3.2cqw] py-[1.4cqw] text-[2.5cqw] font-semibold uppercase tracking-[0.2em] text-[#f8dfbe] backdrop-blur-sm">
            Freshly roasted daily
          </p>
          <h3 className="font-display text-[12.4cqw] font-extrabold leading-[0.94] tracking-[-0.03em] text-[#fff7ec] drop-shadow-sm">
            Slow mornings.
            <br />
            Better coffee.
          </h3>
          <p className="mt-[3.6cqw] max-w-[82%] text-[3.25cqw] leading-[1.45] text-[#f5dfc6]/85">
            Small-batch roasts and seasonal brunch in your neighbourhood café.
          </p>
          <div className="mt-[5cqw] inline-flex items-center gap-[2.2cqw] rounded-full bg-gradient-to-r from-[#f6c177] to-[#e59a4b] px-[5.4cqw] py-[2.9cqw] text-[3.4cqw] font-bold text-[#2a1408] shadow-lg">
            Visit us today
            <span className="text-[4cqw] leading-none">→</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function StudioAd({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "@container relative aspect-[4/5] w-full select-none overflow-hidden rounded-[1.4rem] bg-[#081229] text-white shadow-lift ring-1 ring-white/10",
        className,
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0" style={{ background: "radial-gradient(90% 70% at 85% 5%, #2563eb 0%, transparent 55%), radial-gradient(80% 60% at 0% 100%, #0ea5e9 0%, transparent 55%), linear-gradient(160deg,#060d20 0%,#0c1c46 100%)" }} />
      <div
        className="absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.4) 1px, transparent 1px)",
          backgroundSize: "9% 7%",
        }}
      />

      <div className="relative flex h-full flex-col p-[7cqw]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-[2.4cqw] text-[3cqw] font-bold uppercase tracking-[0.2em]">
            <span className="flex h-[6.4cqw] w-[6.4cqw] items-center justify-center rounded-[1.8cqw] bg-gradient-to-br from-sky-300 to-blue-500 text-[3.2cqw] font-black text-[#07122e]">
              N
            </span>
            Northwind
          </div>
          <span className="rounded-full border border-white/20 px-[3cqw] py-[1.2cqw] text-[2.4cqw] font-medium uppercase tracking-[0.18em] text-sky-200">
            Studio
          </span>
        </div>

        {/* Dashboard illustration */}
        <div className="relative mt-[7cqw] h-[35%] w-full">
          <div className="absolute left-[2%] top-[4%] h-[78%] w-[74%] -rotate-3 rounded-[3cqw] border border-white/15 bg-white/[0.07] p-[4cqw] shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between">
              <div className="h-[2.2cqw] w-[26%] rounded-full bg-white/40" />
              <div className="flex gap-[1.2cqw]">
                <span className="h-[2cqw] w-[2cqw] rounded-full bg-sky-300" />
                <span className="h-[2cqw] w-[2cqw] rounded-full bg-white/25" />
              </div>
            </div>
            <div className="mt-[4cqw] flex h-[52%] items-end gap-[2.6cqw]">
              {[34, 52, 44, 68, 82, 100].map((height, index) => (
                <div
                  key={height}
                  className={cn(
                    "flex-1 rounded-t-[1.4cqw] bg-gradient-to-t",
                    index === 5 ? "from-sky-400 to-cyan-200" : "from-blue-500/70 to-sky-300/70",
                  )}
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
          </div>
          <div className="absolute right-[0%] top-[0%] flex rotate-3 items-center gap-[2cqw] rounded-[3cqw] border border-white/20 bg-white/10 px-[3.6cqw] py-[2.6cqw] shadow-xl backdrop-blur-md">
            <div className="flex h-[8cqw] w-[8cqw] items-center justify-center rounded-full bg-emerald-400/20 text-[4cqw] font-black text-emerald-300">
              ↗
            </div>
            <div>
              <div className="text-[2.5cqw] uppercase tracking-[0.14em] text-sky-200/80">Websites</div>
              <div className="text-[3.6cqw] font-bold">Built to convert</div>
            </div>
          </div>
          <div className="absolute bottom-[2%] right-[6%] flex -rotate-2 items-center gap-[2cqw] rounded-[2.6cqw] border border-white/20 bg-[#0b1c45]/85 px-[3.4cqw] py-[2.2cqw] shadow-xl">
            <span className="flex h-[6cqw] w-[6cqw] items-center justify-center rounded-full bg-sky-400/20 text-[3.2cqw]">✦</span>
            <div>
              <div className="text-[2.4cqw] uppercase tracking-[0.14em] text-sky-200/80">Brand systems</div>
              <div className="text-[3.3cqw] font-semibold">Clear &amp; consistent</div>
            </div>
          </div>
        </div>

        <div className="mt-auto">
          <p className="mb-[3cqw] text-[2.6cqw] font-semibold uppercase tracking-[0.24em] text-sky-300">
            Strategy · Design · Development
          </p>
          <h3 className="font-display text-[11.6cqw] font-extrabold leading-[0.96] tracking-[-0.03em]">
            Ideas that move
            <br />
            your business
            <br />
            <span className="bg-gradient-to-r from-sky-300 to-cyan-200 bg-clip-text text-transparent">forward.</span>
          </h3>
          <p className="mt-[3.4cqw] max-w-[86%] text-[3.2cqw] leading-[1.5] text-slate-300">
            Digital products and brands designed with clarity, built for growth.
          </p>
          <div className="mt-[5cqw] inline-flex items-center gap-[2.2cqw] rounded-full bg-white px-[5.2cqw] py-[2.9cqw] text-[3.4cqw] font-bold text-[#0a1634] shadow-lg">
            Book a free consultation
            <span className="text-[4cqw] leading-none">→</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function BloomAd({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "@container relative aspect-[4/5] w-full select-none overflow-hidden rounded-[1.4rem] bg-[#eef3ea] shadow-lift ring-1 ring-black/5",
        className,
      )}
      aria-hidden="true"
      style={{ fontFamily: "Inter, ui-sans-serif, sans-serif" }}
    >
      <div className="absolute inset-0" style={{ background: "linear-gradient(160deg,#f7f3ec 0%,#e7efe2 52%,#f3dfe0 100%)" }} />
      <div className="absolute -right-[16%] top-[8%] aspect-square w-[62%] rounded-full bg-[#f4c7cc]/55 blur-2xl" />
      <div className="absolute -left-[12%] top-[36%] aspect-square w-[48%] rounded-full bg-white/60 blur-2xl" />

      {/* Leafy stems */}
      <div className="absolute left-[6%] top-[14%] h-[36%] w-[28%] rotate-[-18deg] rounded-[100%_0_100%_0] bg-gradient-to-br from-[#9eb595]/80 to-[#5d7c62]/70" />
      <div className="absolute left-[17%] top-[23%] h-[22%] w-[20%] rotate-[24deg] rounded-[0_100%_0_100%] bg-gradient-to-br from-[#b6c9ad]/85 to-[#769177]/70" />

      <div className="relative flex h-full flex-col p-[7cqw]">
        <div className="flex items-center justify-between text-[#2e4638]">
          <span className="text-[4.4cqw] font-bold uppercase tracking-[0.38em]">Bloom</span>
          <span className="rounded-full border border-[#2e4638]/20 px-[3cqw] py-[1.2cqw] text-[2.4cqw] font-medium uppercase tracking-[0.2em] text-[#2e4638]/70">
            Skincare
          </span>
        </div>

        {/* Jar illustration */}
        <div className="pointer-events-none absolute right-[7%] top-[17%] h-[42%] w-[46%]">
          <div className="absolute bottom-0 left-[6%] right-[0%] h-[16%] rounded-[50%] bg-[#5b7261]/25 blur-md" />
          <div className="absolute left-[12%] top-[16%] h-[78%] w-[74%] rotate-[5deg] overflow-hidden rounded-[22%_22%_30%_30%/14%_14%_18%_18%] bg-gradient-to-br from-[#f3b8be] via-[#e99aa5] to-[#c87587] shadow-[0_28px_46px_-18px_rgba(91,58,58,0.55)]">
            <div className="absolute inset-x-0 top-0 h-[30%] rounded-b-[24%] bg-gradient-to-b from-[#fbd3d6] to-[#f0aab3]" />
            <div className="absolute left-[16%] top-[42%] flex h-[36%] w-[68%] items-center justify-center rounded-[1.8cqw] bg-[#fdf8f0]/90 text-center text-[2.6cqw] font-semibold uppercase leading-[1.4] tracking-[0.2em] text-[#7c4d55] shadow-inner">
              Glow
              <br />
              serum
            </div>
          </div>
          <div className="absolute left-[15%] top-[3%] h-[20%] w-[68%] rotate-[5deg] rounded-[30%] bg-gradient-to-b from-[#fefaf3] to-[#e7d9c8] shadow-md" />
        </div>

        <div className="mt-auto">
          <p className="mb-[3cqw] inline-flex items-center gap-[2cqw] text-[3cqw] font-semibold uppercase tracking-[0.22em] text-[#68806c]">
            <span className="h-px w-[7cqw] bg-[#68806c]/60" />
            Daily ritual
          </p>
          <h3
            className="text-[12.2cqw] font-semibold leading-[0.98] tracking-[-0.02em] text-[#22382b]"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            Skin, softly
            <br />
            glowing.
          </h3>
          <p className="mt-[3.4cqw] max-w-[84%] text-[3.25cqw] leading-[1.55] text-[#405748]">
            Gentle botanical formulas for a calm, everyday glow.
          </p>
          <div className="mt-[5cqw] inline-flex items-center gap-[2.2cqw] rounded-full bg-[#22382b] px-[5.4cqw] py-[2.9cqw] text-[3.4cqw] font-semibold text-[#f7f3ea] shadow-lg">
            Shop the ritual
            <span className="text-[4cqw] leading-none">→</span>
          </div>
        </div>
      </div>
    </div>
  );
}

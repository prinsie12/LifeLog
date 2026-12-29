import Link from 'next/link';
import { ThemeToggle } from '@/components/layout/theme-toggle';

function LifeLogMark() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5 shrink-0 text-ink"
      aria-hidden="true"
      fill="currentColor"
    >
      <rect x="2" y="2" width="4" height="4" rx="0.5" />
      <rect x="8" y="2" width="4" height="4" rx="0.5" opacity="0.35" />
      <rect x="14" y="2" width="4" height="4" rx="0.5" />
      <rect x="2" y="8" width="4" height="4" rx="0.5" opacity="0.35" />
      <rect x="8" y="8" width="4" height="4" rx="0.5" />
      <rect x="14" y="8" width="4" height="4" rx="0.5" opacity="0.35" />
      <rect x="2" y="14" width="4" height="4" rx="0.5" />
      <rect x="8" y="14" width="4" height="4" rx="0.5" />
      <rect x="14" y="14" width="4" height="4" rx="0.5" opacity="0.2" />
    </svg>
  );
}

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-dvh bg-surface text-ink flex flex-col lg:flex-row lg:p-4 xl:p-5">
      {/* Left Architectural Brand Card (Matches Reference Split Panel) */}
      <aside
        aria-label="About LIFELOG"
        className="relative hidden lg:flex lg:w-[370px] xl:w-[410px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-line bg-canvas p-8 xl:p-9"
      >
        {/* Crisp monochrome architectural grid backdrop (zero color, zero shadow) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(to right, color-mix(in srgb, var(--border-subtle) 45%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--border-subtle) 45%, transparent) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />

        {/* Top-left brand mark */}
        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2 focus-visible:rounded-md"
          >
            <LifeLogMark />
            <span className="text-base font-bold tracking-tight text-ink">lifelog</span>
          </Link>
        </div>

        {/* Center-left hero headline */}
        <div className="relative z-10 my-auto space-y-3 py-12">
          <h2 className="text-[28px] xl:text-[30px] font-bold leading-[1.15] tracking-tight text-ink">
            Start your
            <br />
            journey with Us.
          </h2>
          <p className="max-w-[28ch] text-sm leading-relaxed text-ink-secondary">
            Your private chronological timeline connecting memories, daily plans, and life
            insights.
          </p>
        </div>

        {/* Bottom-left architectural trust footer */}
        <div className="relative z-10 space-y-2.5 pt-6">
          <p className="text-xs text-ink-muted">Built for private permanence</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold tracking-tight text-ink">
            <span>RLS Isolated</span>
            <span className="text-ink-muted font-normal" aria-hidden="true">
              ·
            </span>
            <span>Private Vault</span>
            <span className="text-ink-muted font-normal" aria-hidden="true">
              ·
            </span>
            <span>Web &amp; Mobile</span>
          </div>
        </div>
      </aside>

      {/* Right Centered Auth Surface */}
      <div className="relative flex flex-1 flex-col min-h-dvh lg:min-h-0">
        {/* Top bar: Mobile logo + unobtrusive Theme Toggle */}
        <header className="flex items-center justify-between px-5 py-4 lg:justify-end lg:px-6 lg:py-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 lg:hidden focus-visible:rounded-md"
          >
            <LifeLogMark />
            <span className="text-sm font-bold tracking-tight text-ink">lifelog</span>
          </Link>
          <ThemeToggle />
        </header>

        {/* Centered Compact Form Column */}
        <main className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8">
          <div className="w-full max-w-[356px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

import Link from 'next/link';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  Bell,
  Clock3,
  Cpu,
  Database,
  Download,
  KeyRound,
  Lock,
  Mic,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Volume2,
} from 'lucide-react';
import { HeroInteractivePreview } from '@/features/website/components/hero-interactive-preview';
import { SunriseGrainBackdrop } from '@/features/website/components/sunrise-grain-backdrop';
import { WebsiteFaq } from '@/features/website/components/website-faq';
import { WebsiteFooter } from '@/features/website/components/website-footer';
import {
  WebsiteHeader,
  type WebsiteSessionState,
} from '@/features/website/components/website-header';
import { WebsiteSideRails } from '@/features/website/components/website-side-rails';

const CORE_PILLARS = [
  {
    index: '01',
    title: 'Living Timeline',
    Icon: Clock3,
    summary: 'Past, present, and future in one chronological stream.',
  },
  {
    index: '02',
    title: 'Quick Capture',
    Icon: Plus,
    summary: 'Save notes, photos, voice clips, or reminders in seconds.',
  },
  {
    index: '03',
    title: 'LIFE PULSE 2.0',
    Icon: Bell,
    summary: 'Durable cloud alerts with custom sounds and pixel pop-ups.',
  },
  {
    index: '04',
    title: 'Memory Vault',
    Icon: Archive,
    summary: 'Private media gallery with On This Day resurfacing.',
  },
  {
    index: '05',
    title: 'Grounded AI',
    Icon: Cpu,
    summary: 'Optional, cited, approval-gated—works 100% without AI.',
  },
  {
    index: '06',
    title: 'Reflections & Insights',
    Icon: BarChart3,
    summary: 'Daily check-ins, goals, and real completion analytics.',
  },
] as const;

const PULSE_GUARANTEES = [
  {
    Icon: RefreshCw,
    title: 'Cloud Scheduled',
    description: 'Fires via PostgreSQL pg_cron even with tabs closed.',
  },
  {
    Icon: Mic,
    title: 'Voice Dictation',
    description: 'Speak a reminder; review and confirm before saving.',
  },
  {
    Icon: Volume2,
    title: 'Custom Sounds & Repeat',
    description: 'Built-in chimes or 30s recordings with repeat controls.',
  },
  {
    Icon: Clock3,
    title: 'Quiet Hours',
    description: 'Defers cleanly in your timezone—never dropped.',
  },
] as const;

const SECURITY_PILLARS = [
  {
    Icon: Database,
    title: 'Row Level Security',
    description: 'Every table strictly isolated to your session.',
  },
  {
    Icon: Lock,
    title: 'Private Signed Media',
    description: 'Short-lived signed URLs—never public links.',
  },
  {
    Icon: KeyRound,
    title: 'Zero-Content AI Logs',
    description: 'Server-only keys. Prompts and memories stay private.',
  },
  {
    Icon: Download,
    title: 'Export & Erase',
    description: 'Download JSON or permanently delete anytime.',
  },
] as const;

export function LandingPageView({
  sessionState = 'signedOut',
  isAdmin = false,
  supabaseMissingNotice = false,
  localPreviewAvailable = false,
}: {
  sessionState?: WebsiteSessionState;
  isAdmin?: boolean;
  supabaseMissingNotice?: boolean;
  localPreviewAvailable?: boolean;
}) {
  const primaryHref =
    sessionState === 'signedOut'
      ? '/signup'
      : sessionState === 'needsOnboarding'
        ? '/onboarding'
        : '/home';

  const primaryLabel =
    sessionState === 'signedOut'
      ? 'Sign Up'
      : sessionState === 'needsOnboarding'
        ? 'Continue Setup'
        : 'Open LIFELOG';

  return (
    <div className="min-h-dvh w-full bg-canvas text-ink flex flex-col">
      <WebsiteHeader sessionState={sessionState} isAdmin={isAdmin} />

      <main className="relative w-full flex-1">
        <WebsiteSideRails />
        {supabaseMissingNotice && (
          <div className="w-full border-b border-status-warning-border bg-status-warning-bg px-6 py-3 text-xs text-status-warning sm:px-10 lg:px-16">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Add Supabase keys in <code className="font-mono">.env.local</code> to enable cloud
                auth.
              </span>
            </div>
          </div>
        )}

        {/* 1. HERO + TRANSPARENT INTERACTIVE STAGE (feathered seamlessly into next section) */}
        <section className="relative w-full overflow-hidden px-6 pb-20 pt-16 sm:px-10 sm:pb-28 sm:pt-24 lg:px-16 lg:pb-32 lg:pt-28">
          <SunriseGrainBackdrop variant="hero" />

          <div className="relative z-10 space-y-12 lg:space-y-16">
            <div className="mx-auto flex max-w-3xl flex-col items-center text-center space-y-6">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-ink/75">
                Personal Timeline · Web PWA &amp; Mobile
              </p>

              <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-6xl lg:text-[64px] lg:leading-[1.05]">
                Your Life, Remembered.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-ink/80 sm:text-lg">
                Memories, daily plans, and dependable cloud reminders—united in one private
                timeline.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  href={primaryHref}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-6 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover"
                >
                  <span>{primaryLabel}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>

                {sessionState === 'signedOut' && (
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-ink/20 bg-canvas/55 backdrop-blur-sm px-6 text-sm font-medium text-ink transition-colors hover:bg-canvas/85 dark:border-white/20"
                  >
                    Sign In
                  </Link>
                )}

                {localPreviewAvailable && sessionState === 'signedOut' && (
                  <Link
                    href="/home"
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-ink/15 bg-canvas/40 backdrop-blur-sm px-4 font-mono text-xs text-ink-secondary hover:bg-canvas/70 hover:text-ink dark:border-white/15"
                  >
                    Local Preview
                  </Link>
                )}
              </div>
            </div>

            <div className="mx-auto w-full max-w-6xl">
              <HeroInteractivePreview />
            </div>
          </div>
        </section>

        {/* CONTINUOUS MIDDLE FLOW WITH SOFT BLUE ATMOSPHERE WEAVING THROUGH SECTIONS */}
        <div className="relative w-full">
          <SunriseGrainBackdrop variant="ambient" />

          {/* 2. CORE PILLARS — OPEN TRANSPARENT HAIRLINE GRID */}
          <section
            id="features"
            aria-labelledby="features-heading"
            className="relative z-10 w-full px-6 py-20 sm:px-10 lg:px-16 lg:py-28"
          >
          <div className="mx-auto w-full max-w-6xl space-y-12">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                  01 — Modules
                </p>
                <h2
                  id="features-heading"
                  className="text-2xl font-semibold tracking-tight text-ink sm:text-4xl"
                >
                  Everything in one place.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-ink-secondary">
                Six focused tools built around a single chronological timeline.
              </p>
            </div>

            <div className="grid border-t border-line md:grid-cols-2 lg:grid-cols-3">
              {CORE_PILLARS.map(({ index, title, Icon, summary }) => (
                <article
                  key={index}
                  className="flex flex-col justify-between border-b border-line bg-transparent py-7 pr-6 space-y-4 md:odd:pr-8 lg:px-6 lg:first:pl-0 lg:[&:nth-child(4)]:pl-0 lg:border-r lg:[&:nth-child(3n)]:border-r-0"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-ink-muted">{index}</span>
                    <Icon className="size-4 text-ink-secondary" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold tracking-tight text-ink">{title}</h3>
                    <p className="text-sm leading-relaxed text-ink-secondary">{summary}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 3. LIFE PULSE 2.0 — CLEAN BALANCED SPLIT */}
        <section
          id="life-pulse"
          aria-labelledby="pulse-heading"
          className="relative z-10 w-full border-t border-line/60 px-6 py-20 sm:px-10 lg:px-16 lg:py-28"
        >
          <div className="mx-auto grid w-full max-w-6xl gap-12 lg:grid-cols-2 lg:items-center">
            <div className="space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                02 — LIFE PULSE 2.0
              </p>
              <h2
                id="pulse-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-4xl"
              >
                Reminders that actually arrive.
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-ink-secondary sm:text-base">
                Server-scheduled alerts with voice dictation, custom recorded chimes, and quiet
                hours—never tied to an open tab.
              </p>
            </div>

            <div className="grid gap-px border border-line bg-line sm:grid-cols-2 rounded-2xl overflow-hidden">
              {PULSE_GUARANTEES.map(({ Icon, title, description }) => (
                <div
                  key={title}
                  className="bg-canvas/75 backdrop-blur-xs p-6 space-y-2.5"
                >
                  <Icon className="size-4 text-ink" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-ink">{title}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. CROSS-PLATFORM — TRANSPARENT WIREFRAME SHOWCASE */}
        <section
          id="platforms"
          aria-labelledby="platforms-heading"
          className="relative z-10 w-full border-t border-line/60 px-6 py-20 sm:px-10 lg:px-16 lg:py-28"
        >
          <div className="mx-auto w-full max-w-6xl space-y-12">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                  03 — Sync Everywhere
                </p>
                <h2
                  id="platforms-heading"
                  className="text-2xl font-semibold tracking-tight text-ink sm:text-4xl"
                >
                  Web PWA &amp; Mobile, in realtime.
                </h2>
              </div>
              <p className="max-w-sm text-sm text-ink-secondary">
                Capture on mobile. Review on desktop. Always in sync.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
              {/* Desktop Wireframe */}
              <div className="rounded-2xl border border-line bg-transparent p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Monitor className="size-4 text-ink" aria-hidden="true" />
                    <span className="text-sm font-semibold text-ink">Desktop &amp; Web PWA</span>
                  </div>
                  <span className="font-mono text-[10.5px] text-ink-muted">Ctrl K · Web Push</span>
                </div>

                <div className="grid gap-3 sm:grid-cols-[164px_1fr]">
                  <div className="rounded-xl border border-line bg-transparent p-3 space-y-1 font-mono text-[11px]">
                    {['Home', 'Timeline', 'Life Pulse', 'Vault', 'Insights'].map((nav, idx) => (
                      <div
                        key={nav}
                        className={
                          idx === 1
                            ? 'rounded-md bg-accent px-2.5 py-1.5 font-medium text-accent-foreground'
                            : 'px-2.5 py-1.5 text-ink-secondary'
                        }
                      >
                        {nav}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-line bg-transparent p-4 space-y-2.5">
                    {[
                      '08:00 · Morning reflection',
                      '13:30 · Project milestone',
                      '18:00 · Evening walk · Photo',
                    ].map((row) => (
                      <div
                        key={row}
                        className="rounded-lg border border-line/80 px-3 py-2 font-mono text-[11px] text-ink-secondary"
                      >
                        {row}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mobile Wireframe */}
              <div className="rounded-2xl border border-line bg-transparent p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="size-4 text-ink" aria-hidden="true" />
                  <span className="text-sm font-semibold text-ink">Mobile App</span>
                </div>

                <div className="rounded-2xl border border-line bg-transparent p-4 space-y-3">
                  <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted">
                    <span className="font-semibold text-ink">LIFELOG</span>
                    <span>Live Sync</span>
                  </div>
                  <div className="space-y-2">
                    <div className="rounded-lg border border-line/80 p-2.5 text-xs text-ink">
                      Text · Photo · Voice
                    </div>
                    <div className="rounded-lg border border-line/80 p-2.5 text-xs text-ink-secondary">
                      Daily Reflection
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1 rounded-xl border border-line p-1 text-center font-mono text-[9px] text-ink-muted">
                    <span>HOME</span>
                    <span className="rounded bg-accent py-0.5 text-accent-foreground">TIME</span>
                    <span className="text-ink">+</span>
                    <span>PULSE</span>
                    <span>VAULT</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. PRIVACY — CENTERED HEADER + TRANSPARENT 4-COLUMN STRIP */}
        <section
          id="privacy"
          aria-labelledby="privacy-heading"
          className="relative z-10 w-full border-t border-line/60 px-6 py-20 sm:px-10 lg:px-16 lg:py-28"
        >
          <div className="mx-auto w-full max-w-6xl space-y-12">
            <div className="mx-auto max-w-2xl text-center space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                04 — Privacy
              </p>
              <h2
                id="privacy-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-4xl"
              >
                Your history belongs only to you.
              </h2>
              <div className="flex items-center justify-center gap-4 pt-1 text-xs">
                <Link href="/privacy" className="font-medium text-ink underline underline-offset-4">
                  Privacy Policy
                </Link>
                <Link
                  href="/terms"
                  className="text-ink-secondary underline underline-offset-4 hover:text-ink"
                >
                  Terms of Service
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SECURITY_PILLARS.map(({ Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-xl border border-line bg-transparent p-5 space-y-2.5"
                >
                  <Icon className="size-4 text-ink" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-ink">{title}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. FAQ — CLEAN 40/60 SPLIT (no hard bottom cut before CTA aura) */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="relative z-10 w-full border-t border-line/60 px-6 pb-12 pt-20 sm:px-10 lg:px-16 lg:pb-16 lg:pt-28"
        >
          <div className="mx-auto grid w-full max-w-6xl gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:items-start">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                05 — FAQ
              </p>
              <h2
                id="faq-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                Common questions.
              </h2>
            </div>

            <WebsiteFaq />
          </div>
        </section>
        </div>

        {/* 7. CLOSING CTA — SEAMLESSLY BLENDED GRAINY BLUE & CREAM SUNRISE */}
        <section className="relative w-full overflow-hidden px-6 py-28 sm:px-10 sm:py-36 lg:px-16 lg:py-40">
          <SunriseGrainBackdrop variant="cta" />

          {/* Soft centered contrast glaze directly behind white CTA typography */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(58% 58% at 50% 50%, rgba(14, 42, 118, 0.56) 0%, rgba(14, 42, 118, 0.24) 55%, rgba(14, 42, 118, 0) 82%)',
            }}
          />

          <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center text-center space-y-6">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-white/85">
              Less, but better
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              Start your timeline today.
            </h2>
            <p className="max-w-md text-sm font-medium leading-relaxed text-white/90 sm:text-base">
              Everything you need to remember what matters. Nothing more.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href={primaryHref}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-6 text-sm font-semibold text-[#0B1736] transition-colors hover:bg-white/90"
              >
                <span>{primaryLabel}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              {sessionState === 'signedOut' && (
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-white/40 bg-white/15 backdrop-blur-sm px-6 text-sm font-semibold text-white transition-colors hover:bg-white/25"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      <WebsiteFooter />
    </div>
  );
}

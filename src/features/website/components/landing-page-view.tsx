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
  ShieldCheck,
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

const CORE_PILLARS = [
  {
    index: '01',
    title: 'Living Timeline',
    Icon: Clock3,
    summary:
      'One unified chronological index across past, present, and future. Record memories, activities, events, goals, reflections, and milestones—and browse by Stream, Day, Week, Month, or Year.',
    detail: 'Unfinished activities preserve their original scheduled date until you explicitly reschedule them.',
  },
  {
    index: '02',
    title: 'Quick Capture',
    Icon: Plus,
    summary:
      'Save a written thought, photograph, voice recording, or scheduled reminder from anywhere with Ctrl K or a single tap on mobile—no bloated forms required.',
    detail: 'Voice clips are always preserved as original audio files; transcription remains optional.',
  },
  {
    index: '03',
    title: 'LIFE PULSE 2.0',
    Icon: Bell,
    summary:
      'A dependable cloud reminder engine powered by PostgreSQL, pg_cron, and Web Push. Includes Voice-to-Reminder dictation, built-in & custom recorded alert sounds, and animated 11×11 pixel alerts.',
    detail: 'Configurable repeat counts (1×–5× or Loop), max duration (5s–60s), and Quiet Hours deferral.',
  },
  {
    index: '04',
    title: 'Memory Vault & On This Day',
    Icon: Archive,
    summary:
      'A private gallery and archive for your photos, audio clips, and written entries—filtered by date, tags, and collections—paired with exact calendar-date historical resurfacing.',
    detail: 'Only real historical records from your timeline ever resurface on On This Day.',
  },
  {
    index: '05',
    title: 'Grounded AI (Optional)',
    Icon: Cpu,
    summary:
      'Semantic memory retrieval, related-memory connections, and weekly/monthly summaries backed by server-side providers and pgvector—strictly cited to your actual entries.',
    detail: 'Every AI-proposed reminder is approval-gated. Turn AI completely off anytime in Settings.',
  },
  {
    index: '06',
    title: 'Reflections & Life Insights',
    Icon: BarChart3,
    summary:
      'Structured daily reflections linked directly into your timeline, alongside goal milestones and deterministic completion analytics grounded in real database records.',
    detail: 'Zero fabricated metrics or synthetic scores—just clear personal progress over time.',
  },
] as const;

const PULSE_GUARANTEES = [
  {
    Icon: RefreshCw,
    title: 'Durable Cloud Execution',
    description:
      'Server-side pg_cron and atomic FOR UPDATE SKIP LOCKED claiming fire reminders even when every browser tab or mobile screen is closed.',
  },
  {
    Icon: Mic,
    title: 'Voice-to-Reminder Dictation',
    description:
      'Speak naturally to draft a reminder with parsed date, time, and recurrence—always reviewed and confirmed by you before saving.',
  },
  {
    Icon: Volume2,
    title: 'Custom Sound, Repeat & Duration',
    description:
      'Choose offline built-in chimes or record your own 30-second sound clip, then set exact repeats (1× to Loop) and maximum ring duration.',
  },
  {
    Icon: Clock3,
    title: 'Timezone-Aware Quiet Hours',
    description:
      'Quiet hours defer delivery until your next permitted window in your exact IANA timezone without ever dropping or duplicating a reminder.',
  },
] as const;

const SECURITY_PILLARS = [
  {
    Icon: Database,
    title: 'PostgreSQL Row Level Security',
    description:
      'Every user-owned table enforces strict RLS policies scoped to your authenticated server session—cross-account reads or mutations are blocked at the database layer.',
  },
  {
    Icon: Lock,
    title: 'Private Media & Signed URLs',
    description:
      'Personal photos, voice memos, and custom sounds live in a private Supabase Storage bucket accessed exclusively via short-lived signed URLs—never public links.',
  },
  {
    Icon: KeyRound,
    title: 'Server-Only AI & Zero-Content Logs',
    description:
      'AI keys never reach web or mobile clients. Operational telemetry tracks token volume and latency without logging private prompts or personal memories.',
  },
  {
    Icon: ShieldCheck,
    title: 'Admin Privacy Firewall',
    description:
      'Internal operations tooling is restricted strictly to aggregate health and counts—personal timeline text, reflections, reminders, and media are never queried.',
  },
  {
    Icon: Download,
    title: 'Full Export & Permanent Deletion',
    description:
      'Export your complete personal archive as structured JSON or permanently delete your account, records, and storage files directly from Settings.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Capture in seconds',
    description:
      'Jot down a thought, snap a photo, record a voice note, or dictate a reminder using Quick Capture from desktop or mobile.',
  },
  {
    step: '02',
    title: 'Live on one timeline',
    description:
      'Everything settles chronologically into your Living Timeline and private Memory Vault—searchable across days, months, and years.',
  },
  {
    step: '03',
    title: 'Remember when it matters',
    description:
      'LIFE PULSE delivers dependable alerts on schedule while On This Day and Reflections reconnect your past with what comes next.',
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

      <main className="w-full flex-1">
        {supabaseMissingNotice && (
          <div className="w-full border-b border-status-warning-border bg-status-warning-bg px-5 py-3 text-xs text-status-warning sm:px-8 lg:px-12">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Connect <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in{' '}
                <code className="font-mono">.env.local</code> to enable live authentication and cloud
                persistence.
              </span>
            </div>
          </div>
        )}

        {/* 1. HERO + INTERACTIVE PRODUCT STAGE (with LIFELOG Blue & Cream grainy sunrise aura) */}
        <section className="relative w-full overflow-hidden border-b border-line px-5 py-14 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
          <SunriseGrainBackdrop variant="hero" />

          <div className="relative z-10">
            <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-end">
              <div className="space-y-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-secondary">
                  Personal Intelligence Platform · Web PWA &amp; Mobile
                </p>
                <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-ink sm:text-5xl lg:text-6xl">
                  Your Life, Remembered.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
                  LIFELOG unites your chronological memories, daily activities, durable cloud
                  reminders, and optional grounded AI into one continuously evolving private
                  timeline—connecting your past, present, and future.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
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
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-line-strong bg-canvas/90 backdrop-blur-xs px-5 text-sm font-medium text-ink transition-colors hover:bg-canvas"
                  >
                    Sign In
                  </Link>
                )}

                {localPreviewAvailable && sessionState === 'signedOut' && (
                  <Link
                    href="/home"
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-line bg-canvas/85 backdrop-blur-xs px-4 font-mono text-xs font-medium text-ink-secondary hover:bg-canvas hover:text-ink"
                  >
                    Local Preview
                  </Link>
                )}
              </div>
            </div>

            {/* Honest Architecture Summary Strip */}
            <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-line bg-line/80 backdrop-blur-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Core Principle', value: 'Useful 100% without AI' },
                { label: 'Reminder Engine', value: 'Durable pg_cron + Web Push' },
                { label: 'Media Isolation', value: 'Private Bucket + Signed URLs' },
                { label: 'Platforms', value: 'Next.js Web PWA + Expo Mobile' },
              ].map((spec) => (
                <div key={spec.label} className="bg-canvas/85 px-4 py-3.5 space-y-0.5">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                    {spec.label}
                  </p>
                  <p className="text-sm font-semibold text-ink">{spec.value}</p>
                </div>
              ))}
            </div>

            {/* Interactive 4-Tab Product Stage */}
            <div className="mt-10">
              <HeroInteractivePreview />
            </div>
          </div>
        </section>

        {/* 2. SIX CORE PRODUCT PILLARS */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="w-full border-b border-line px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                01 — Product Architecture
              </p>
              <h2
                id="features-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                One living timeline. Six integrated modules.
              </h2>
            </div>
            <p className="max-w-md text-sm text-ink-secondary">
              Built as a personal intelligence system—not a generic to-do list, diary, or
              disconnected calendar.
            </p>
          </div>

          <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-2 lg:grid-cols-3">
            {CORE_PILLARS.map(({ index, title, Icon, summary, detail }) => (
              <article key={index} className="flex flex-col justify-between bg-canvas p-6 space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold tracking-widest text-ink-muted">
                      {index}
                    </span>
                    <div className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-ink">
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight text-ink">{title}</h3>
                  <p className="text-sm leading-relaxed text-ink-secondary">{summary}</p>
                </div>
                <p className="border-t border-line pt-3 font-mono text-[11px] leading-relaxed text-ink-muted">
                  {detail}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* 3. LIFE PULSE 2.0 SPOTLIGHT */}
        <section
          id="life-pulse"
          aria-labelledby="pulse-heading"
          className="w-full border-b border-line bg-surface px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
        >
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div className="space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                02 — LIFE PULSE 2.0
              </p>
              <h2
                id="pulse-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                Dependable reminders before intelligent ones.
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
                Browser timers fail the moment you close a tab. LIFELOG moves scheduling into a
                durable server-side PostgreSQL pipeline—complete with atomic claiming, delivery
                logs, custom sounds, voice dictation, and an unmistakable monochrome pixel alert.
              </p>
              <div className="rounded-xl border border-line bg-canvas p-4 font-mono text-xs text-ink-secondary space-y-1.5">
                <p className="text-[10.5px] uppercase tracking-widest text-ink-muted">
                  Execution Pipeline
                </p>
                <p className="text-ink">
                  PostgreSQL → pg_cron → claim_due_reminders → Edge Worker → Quiet Hours →
                  Idempotent Notification → Web Push &amp; Delivery Log
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {PULSE_GUARANTEES.map(({ Icon, title, description }) => (
                <div
                  key={title}
                  className="rounded-xl border border-line bg-canvas p-5 space-y-2.5"
                >
                  <div className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-ink">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{title}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. CROSS-PLATFORM: WEB PWA + MOBILE */}
        <section
          id="platforms"
          aria-labelledby="platforms-heading"
          className="w-full border-b border-line px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                03 — Cross-Platform Parity
              </p>
              <h2
                id="platforms-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                One personal timeline across Web PWA and Mobile.
              </h2>
            </div>
            <p className="max-w-md text-sm text-ink-secondary">
              Capture on your phone in the moment; organize, reflect, and review on your desktop—
              synchronized live over Supabase Realtime.
            </p>
          </div>

          <div className="mt-10 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
            {/* Web PWA Frame */}
            <div className="rounded-2xl border border-line bg-surface p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink">
                    <Monitor className="size-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Next.js 16 Web PWA</h3>
                    <p className="font-mono text-[11px] text-ink-muted">
                      Installable Desktop &amp; Browser App · Service Worker Web Push
                    </p>
                  </div>
                </div>
                <span className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                  Full-Width Workspace
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                <div className="rounded-xl border border-line bg-canvas p-3 space-y-1.5 font-mono text-[11px]">
                  <p className="px-2 py-1 text-[10px] uppercase tracking-wider text-ink-muted">
                    Sidebar
                  </p>
                  {['Home', 'Timeline', 'Life Pulse', 'Memory Vault', 'Calendar', 'Insights'].map(
                    (nav, idx) => (
                      <div
                        key={nav}
                        className={
                          idx === 1
                            ? 'rounded-md bg-accent px-2.5 py-1.5 font-medium text-accent-foreground'
                            : 'rounded-md px-2.5 py-1.5 text-ink-secondary'
                        }
                      >
                        {nav}
                      </div>
                    )
                  )}
                </div>

                <div className="rounded-xl border border-line bg-canvas p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-line pb-2.5">
                    <p className="text-xs font-semibold text-ink">Living Timeline · Today</p>
                    <span className="font-mono text-[10px] text-ink-muted">Ctrl K · Capture</span>
                  </div>
                  <div className="space-y-2">
                    {[
                      '08:00 · Morning journaling & reflection',
                      '13:30 · Architecture review milestone',
                      '18:00 · Evening walk · Photo attached',
                    ].map((row) => (
                      <div
                        key={row}
                        className="rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[11px] text-ink-secondary"
                      >
                        {row}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Expo Mobile Frame */}
            <div className="rounded-2xl border border-line bg-surface p-6 space-y-5">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-lg border border-line bg-canvas text-ink">
                  <Smartphone className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-ink">Expo SDK 54 Mobile</h3>
                  <p className="font-mono text-[11px] text-ink-muted">
                    Native Camera · Mic · Local Alerts
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-line-strong bg-canvas p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-ink">
                    LIFELOG
                  </span>
                  <span className="font-mono text-[10px] text-ink-muted">Realtime Sync</span>
                </div>
                <div className="space-y-2">
                  <div className="rounded-lg border border-line bg-surface p-2.5">
                    <p className="font-mono text-[10px] text-ink-muted">QUICK CAPTURE</p>
                    <p className="text-xs font-medium text-ink">Text · Photo · Voice Note</p>
                  </div>
                  <div className="rounded-lg border border-line bg-surface p-2.5">
                    <p className="font-mono text-[10px] text-ink-muted">DAILY REFLECTION</p>
                    <p className="text-xs font-medium text-ink">
                      Synced to Timeline &amp; Reflections
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1 rounded-xl border border-line bg-surface p-1.5 text-center font-mono text-[9px] text-ink-muted">
                  <span>HOME</span>
                  <span className="rounded-md bg-accent py-0.5 text-accent-foreground">TIME</span>
                  <span className="rounded-md border border-line py-0.5 text-ink">+</span>
                  <span>PULSE</span>
                  <span>VAULT</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. PRIVACY & SECURITY ARCHITECTURE */}
        <section
          id="privacy"
          aria-labelledby="privacy-heading"
          className="w-full border-b border-line bg-surface px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                04 — Privacy &amp; Data Ownership
              </p>
              <h2
                id="privacy-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                Built for years of personal history.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/privacy"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-3.5 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
              >
                <span>Read Privacy Policy</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/terms"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-canvas px-3.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors"
              >
                <span>Terms of Service</span>
              </Link>
            </div>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {SECURITY_PILLARS.map(({ Icon, title, description }) => (
              <div
                key={title}
                className="rounded-xl border border-line bg-canvas p-5 space-y-2.5"
              >
                <div className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface text-ink">
                  <Icon className="size-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-ink">{title}</h3>
                <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. THREE-STEP WORKFLOW */}
        <section
          aria-labelledby="workflow-heading"
          className="w-full border-b border-line px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
        >
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
              05 — Daily Rhythm
            </p>
            <h2
              id="workflow-heading"
              className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            >
              Simple enough to use every day.
            </h2>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map(({ step, title, description }) => (
              <div
                key={step}
                className="rounded-xl border border-line bg-surface p-6 space-y-3"
              >
                <span className="inline-flex rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                  {step}
                </span>
                <h3 className="text-base font-semibold text-ink">{title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. FAQ */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="w-full border-b border-line bg-surface px-5 py-16 sm:px-8 lg:px-12 lg:py-20"
        >
          <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:items-start">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted">
                06 — Questions
              </p>
              <h2
                id="faq-heading"
                className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                Clear answers, zero hype.
              </h2>
              <p className="text-sm leading-relaxed text-ink-secondary">
                Everything about privacy, AI consent, offline/cloud reminder delivery, and owning
                your personal archive.
              </p>
            </div>

            <WebsiteFaq />
          </div>
        </section>

        {/* 8. CLOSING CTA (with matching LIFELOG Blue & Cream grainy sunrise aura) */}
        <section className="w-full px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <div className="relative overflow-hidden rounded-2xl border border-line-strong px-8 py-14 sm:px-12 sm:py-20 lg:px-16 lg:py-24">
            <SunriseGrainBackdrop variant="cta" />

            <div className="relative z-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <div className="space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-secondary">
                  Start Today
                </p>
                <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  Never rely on memory alone for what matters most.
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
                  Set up your private timeline, configure your timezone and Quiet Hours, and capture
                  your first memory in under two minutes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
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
                    className="inline-flex h-11 items-center justify-center rounded-lg border border-line-strong bg-canvas/90 backdrop-blur-xs px-5 text-sm font-medium text-ink transition-colors hover:bg-canvas"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <WebsiteFooter />
    </div>
  );
}

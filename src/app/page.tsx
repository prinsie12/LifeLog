import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, CheckCircle2, CircleDashed, Clock3, Lock, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { getCurrentUser } from '@/features/auth/server';
import { getIntegrationReadiness } from '@/lib/env.server';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const dynamic = 'force-dynamic';

const DEVELOPMENT_PHASES = [
  { phase: 'Phase 0', title: 'Foundation & architecture', state: 'done' },
  { phase: 'Phase 1', title: 'Authentication, profiles & RLS', state: 'current' },
  { phase: 'Phase 2', title: 'Living Timeline & Quick Capture', state: 'upcoming' },
  { phase: 'Phase 3', title: 'Home dashboard & Calendar', state: 'upcoming' },
  { phase: 'Phase 4', title: 'LIFE PULSE reminder infrastructure', state: 'upcoming' },
  { phase: 'Phase 5', title: 'Memory Vault & private media', state: 'upcoming' },
  { phase: 'Phase 6', title: 'AI assistant & contextual suggestions', state: 'upcoming' },
  { phase: 'Phase 7', title: 'Daily Reflection & Life Insights', state: 'upcoming' },
  { phase: 'Phase 8', title: 'Production hardening & deployment', state: 'upcoming' },
] as const;

interface LandingPageProps {
  searchParams: Promise<{ setup?: string }>;
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const readiness = getIntegrationReadiness();

  if (readiness.supabaseClient) {
    const user = await getCurrentUser();
    if (user) {
      redirect('/home');
    }
  }

  const params = await searchParams;
  const localPreviewAvailable = isLocalFrontendPreviewAllowed();

  const integrationItems = [
    {
      name: 'Supabase Client (Auth & RLS)',
      configured: readiness.supabaseClient,
      requiredFor: 'Phase 1',
      detail: 'NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    },
    {
      name: 'Supabase Server Admin',
      configured: readiness.supabaseAdmin,
      requiredFor: 'Phase 1 Tests / Phase 4',
      detail: 'SUPABASE_SECRET_KEY (server-only)',
    },
    {
      name: 'Durable Background Jobs (Trigger.dev)',
      configured: readiness.backgroundJobs,
      requiredFor: 'Phase 4',
      detail: 'TRIGGER_PROJECT_ID & TRIGGER_SECRET_KEY',
    },
    {
      name: 'Web Push Delivery (VAPID)',
      configured: readiness.webPush,
      requiredFor: 'Phase 4',
      detail: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY & VAPID_SUBJECT',
    },
    {
      name: 'Server-side AI Provider (Optional)',
      configured: readiness.aiProvider,
      requiredFor: 'Phase 6',
      detail: 'AI_PROVIDER & AI_API_KEY (core app works without AI)',
    },
  ];

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="border-b border-line bg-canvas/95 backdrop-blur-xs sticky top-0 z-10">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface"
            >
              <span className="h-3.5 w-0.5 rounded-full bg-accent" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-ink">LIFELOG</p>
              <p className="text-xs text-ink-muted">Your Life, Remembered.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden sm:inline-flex h-8 items-center rounded-md border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-10 px-6 py-12">
        {params.setup === 'supabase' && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-status-warning-border bg-status-warning-bg px-4 py-3 text-sm text-status-warning"
          >
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              Protected application routes fail closed until Supabase credentials are configured in{' '}
              <code className="font-mono text-xs">.env.local</code>.
            </p>
          </div>
        )}

        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Phase 1 · Auth, Profiles & RLS</Badge>
            <Badge variant="neutral">Private by Default</Badge>
            <Badge variant="neutral">Strict TypeScript</Badge>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Personal intelligence built around a living timeline.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-ink-secondary">
            LIFELOG connects your past memories, present activities, and future plans inside one
            private, continuously evolving record — so you never have to rely entirely on memory to
            remember what matters.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {localPreviewAvailable && (
              <>
                <Link
                  href="/timeline"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground hover:bg-accent-hover transition-colors"
                >
                  <Clock3 className="size-4" aria-hidden="true" />
                  <span>Open Living Timeline</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/home"
                  className="inline-flex h-10 items-center justify-center rounded-md border border-line bg-surface px-5 text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
                >
                  Open Daily Overview
                </Link>
              </>
            )}
            <Link
              href="/signup"
              className={
                localPreviewAvailable
                  ? 'inline-flex h-10 items-center justify-center rounded-md border border-line bg-canvas px-4 text-sm font-medium text-ink-secondary hover:text-ink transition-colors'
                  : 'inline-flex h-10 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-medium text-accent-foreground hover:bg-accent-hover transition-colors'
              }
            >
              <span>Create private account</span>
              {!localPreviewAvailable && <ArrowRight className="size-4" aria-hidden="true" />}
            </Link>
            <Link
              href="/login"
              className="inline-flex h-10 items-center justify-center rounded-md border border-line bg-canvas px-4 text-sm font-medium text-ink-secondary hover:text-ink transition-colors"
            >
              Sign in
            </Link>
          </div>
        </section>

        <section aria-labelledby="integrations-heading" className="space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <h2 id="integrations-heading" className="text-base font-semibold text-ink">
                Integration Readiness
              </h2>
              <p className="text-xs text-ink-muted">
                Live server-side check of required environment variables. No credentials are exposed
                or fabricated.
              </p>
            </div>
            <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
          </div>

          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {integrationItems.map((item) => (
              <li
                key={item.name}
                className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {item.configured ? (
                      <CheckCircle2
                        className="size-4 text-status-success shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <CircleDashed
                        className="size-4 text-ink-muted shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-sm font-medium text-ink">{item.name}</span>
                  </div>
                  <p className="pl-6 font-mono text-xs text-ink-muted">{item.detail}</p>
                </div>
                <div className="flex items-center gap-2 pl-6 sm:pl-0">
                  <span className="text-xs text-ink-muted">{item.requiredFor}</span>
                  <Badge variant={item.configured ? 'success' : 'neutral'}>
                    {item.configured ? 'Configured' : 'Not configured'}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="phases-heading" className="space-y-4">
          <div className="border-b border-line pb-3">
            <h2 id="phases-heading" className="text-base font-semibold text-ink">
              Incremental Delivery Sequence
            </h2>
            <p className="text-xs text-ink-muted">
              Milestone 1 targets authentication, the living past-present-future timeline, Quick
              Capture, and the daily overview before introducing LIFE PULSE background jobs.
            </p>
          </div>

          <ol className="relative ml-2 space-y-4 border-l border-timeline-rail pl-6">
            {DEVELOPMENT_PHASES.map((item) => (
              <li key={item.phase} className="relative">
                <span
                  aria-hidden="true"
                  className={
                    item.state === 'done'
                      ? 'absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full bg-status-success ring-4 ring-canvas'
                      : item.state === 'current'
                        ? 'absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full bg-timeline-present ring-4 ring-canvas'
                        : 'absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-timeline-future bg-canvas'
                  }
                />
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-xs font-medium text-accent">{item.phase}</span>
                  <span className="text-sm font-medium text-ink">{item.title}</span>
                  {item.state === 'done' && <Badge variant="success">Approved</Badge>}
                  {item.state === 'current' && <Badge variant="accent">Implemented</Badge>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}

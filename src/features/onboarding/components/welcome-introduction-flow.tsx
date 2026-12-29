'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Button } from '@/components/ui/button';
import {
  AssistantIntroIllustration,
  LifeLogClockEmblem,
  QuickCaptureIntroIllustration,
  TimelineIntroIllustration,
} from '@/features/onboarding/components/onboarding-illustrations';
import { cn } from '@/lib/utilities/cn';

interface WelcomeIntroductionFlowProps {
  supabaseMissingNotice?: boolean;
  localPreviewAvailable?: boolean;
}

interface IntroSlide {
  screenNumber: 2 | 3 | 4;
  eyebrow: string;
  headline: string;
  description: string;
  detailPoints: string[];
  Illustration: React.ComponentType<{ className?: string }>;
}

const INTRO_SLIDES: readonly IntroSlide[] = [
  {
    screenNumber: 2,
    eyebrow: '01 — LIVING TIMELINE',
    headline: 'Every moment has a place.',
    description: 'Keep your experiences, thoughts, and plans organized.',
    detailPoints: [
      'Chronological past, present, and future stream',
      'Unfinished activities preserve their original dates',
      'Day, week, month, year, and full stream browsing',
    ],
    Illustration: TimelineIntroIllustration,
  },
  {
    screenNumber: 3,
    eyebrow: '02 — QUICK CAPTURE',
    headline: 'Capture it before you forget.',
    description: 'Save thoughts, photos, and voice recordings instantly.',
    detailPoints: [
      'One-tap capture for notes, photographs, and original audio',
      'Private storage protected with expiring signed URLs',
      'Draft support with instant timeline & Memory Vault sync',
    ],
    Illustration: QuickCaptureIntroIllustration,
  },
  {
    screenNumber: 4,
    eyebrow: '03 — INTELLIGENT ASSISTANT',
    headline: 'Never lose track of what matters.',
    description: 'Get reminders and intelligent assistance when you need them.',
    detailPoints: [
      'Durable LIFE PULSE scheduled & recurring reminders',
      'Quiet hours tailored to your IANA timezone',
      'Optional, approval-gated AI grounded strictly in your records',
    ],
    Illustration: AssistantIntroIllustration,
  },
];

export function WelcomeIntroductionFlow({
  supabaseMissingNotice = false,
  localPreviewAvailable = false,
}: WelcomeIntroductionFlowProps) {
  const router = useRouter();
  // screen: 1 = Welcome, 2..4 = Intro slides
  const [screen, setScreen] = React.useState<1 | 2 | 3 | 4>(1);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        if (screen < 4) {
          setScreen((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev));
        }
      } else if (event.key === 'ArrowLeft') {
        if (screen > 1) {
          setScreen((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen]);

  const currentSlide = screen >= 2 ? INTRO_SLIDES[screen - 2] : null;

  return (
    <div className="min-h-dvh bg-surface text-ink flex flex-col">
      {/* Top Navigation Header */}
      <header className="w-full px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setScreen(1)}
            className="inline-flex items-center gap-2.5 text-left cursor-pointer focus-visible:rounded-md"
          >
            <LifeLogClockEmblem className="size-7" />
            <span className="text-sm font-bold tracking-tight text-ink">LIFELOG</span>
          </button>

          <div className="flex items-center gap-3">
            {screen > 1 && (
              <Link
                href="/signup"
                className="text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
              >
                Skip introduction
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-5 pb-12 pt-4 sm:px-8">
        <div className="w-full max-w-4xl space-y-6">
          {supabaseMissingNotice && (
            <div
              role="status"
              className="mx-auto flex max-w-xl items-start gap-3 rounded-lg border border-status-warning-border bg-status-warning-bg px-4 py-3 text-xs text-status-warning"
            >
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                Protected application routes fail closed until Supabase credentials are configured
                in <code className="font-mono">.env.local</code>.
              </p>
            </div>
          )}

          {screen === 1 ? (
            /* SCREEN 01 — WELCOME */
            <section
              aria-labelledby="welcome-headline"
              className="relative overflow-hidden rounded-2xl border border-line bg-canvas px-6 py-12 sm:px-12 sm:py-16"
            >
              {/* Subtle monochrome architectural grid */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, color-mix(in srgb, var(--border-subtle) 40%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--border-subtle) 40%, transparent) 1px, transparent 1px)',
                  backgroundSize: '56px 56px',
                }}
              />

              <div className="relative z-10 mx-auto flex max-w-md flex-col items-center text-center space-y-7">
                <div className="flex flex-col items-center space-y-3">
                  <LifeLogClockEmblem className="size-16" />
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-ink-muted">
                    LIFELOG
                  </p>
                </div>

                <div className="space-y-2.5">
                  <h1
                    id="welcome-headline"
                    className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
                  >
                    Your life, remembered.
                  </h1>
                  <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
                    A personal space for everything that matters.
                  </p>
                </div>

                <div className="w-full max-w-xs space-y-2.5 pt-2">
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 w-full rounded-lg font-medium"
                    onClick={() => setScreen(2)}
                  >
                    <span>Get Started</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>

                  <Link
                    href="/login"
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-line bg-canvas px-4 text-sm font-medium text-ink hover:border-line-strong hover:bg-surface-muted transition-colors"
                  >
                    Sign In
                  </Link>

                  <div className="pt-1 flex items-center justify-center gap-4 text-xs text-ink-muted">
                    <Link
                      href="/signup"
                      className="underline underline-offset-2 hover:text-ink transition-colors"
                    >
                      Skip intro &amp; create account
                    </Link>
                    {localPreviewAvailable && (
                      <Link
                        href="/home"
                        className="underline underline-offset-2 hover:text-ink transition-colors"
                      >
                        Local preview
                      </Link>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-line pt-6 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  <span>Remember</span>
                  <span aria-hidden="true">·</span>
                  <span>Organize</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Better</span>
                </div>
              </div>
            </section>
          ) : currentSlide ? (
            /* SCREENS 02–04 — INTRODUCTION SLIDES */
            <section
              aria-labelledby="intro-slide-headline"
              className="overflow-hidden rounded-2xl border border-line bg-canvas"
            >
              <div className="grid lg:grid-cols-12">
                {/* Visual showcase column (responsive desktop side-by-side / mobile top) */}
                <div className="relative flex items-center justify-center border-b border-line bg-surface px-8 py-12 lg:col-span-6 lg:border-b-0 lg:border-r lg:py-16">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, color-mix(in srgb, var(--border-subtle) 45%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--border-subtle) 45%, transparent) 1px, transparent 1px)',
                      backgroundSize: '48px 48px',
                    }}
                  />
                  <div className="relative z-10 flex flex-col items-center">
                    <currentSlide.Illustration className="w-56 sm:w-64" />
                  </div>
                </div>

                {/* Copy & Navigation column */}
                <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-6 space-y-8">
                  <div className="space-y-4">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                      {currentSlide.eyebrow}
                    </p>
                    <h1
                      id="intro-slide-headline"
                      className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
                    >
                      {currentSlide.headline}
                    </h1>
                    <p className="text-sm leading-relaxed text-ink-secondary">
                      {currentSlide.description}
                    </p>

                    <ul className="space-y-2 pt-2 border-t border-line">
                      {currentSlide.detailPoints.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-secondary"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ink"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Progress dots + Prev/Next controls */}
                  <div className="space-y-5 pt-2">
                    <div
                      role="tablist"
                      aria-label="Introduction progress"
                      className="flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-1.5">
                        {INTRO_SLIDES.map((slide) => {
                          const active = slide.screenNumber === screen;
                          return (
                            <button
                              key={slide.screenNumber}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              aria-label={`Slide ${slide.screenNumber - 1}: ${slide.headline}`}
                              onClick={() => setScreen(slide.screenNumber)}
                              className={cn(
                                'h-1.5 rounded-full transition-all cursor-pointer',
                                active
                                  ? 'w-7 bg-accent'
                                  : 'w-2 bg-line-strong hover:bg-ink-muted'
                              )}
                            />
                          );
                        })}
                      </div>

                      <span className="font-mono text-[11px] text-ink-muted">
                        {screen - 1} / {INTRO_SLIDES.length}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        onClick={() =>
                          setScreen((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : 1))
                        }
                      >
                        <ArrowLeft className="size-4" aria-hidden="true" />
                        <span>Back</span>
                      </Button>

                      {screen < 4 ? (
                        <Button
                          type="button"
                          size="md"
                          onClick={() =>
                            setScreen((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : 4))
                          }
                        >
                          <span>Next</span>
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="md"
                          onClick={() => router.push('/signup')}
                        >
                          <span>Create Account</span>
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}

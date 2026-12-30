'use client';

import * as React from 'react';
import { BookOpen, Compass, Heart, Loader2, Sun, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getDateKeyInTimeZone } from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';

const MOOD_OPTIONS = [
  {
    score: 1,
    label: 'Rough',
    note: 'Heavy days deserve a gentle place to land.',
    pixels: [
      '.........',
      '.1.....1.',
      '..1...1..',
      '.........',
      '...111...',
      '..1...1..',
      '.........',
    ],
  },
  {
    score: 2,
    label: 'Low',
    note: 'Quiet, low-energy days still count.',
    pixels: [
      '.........',
      '.........',
      '.11...11.',
      '.........',
      '..11111..',
      '.........',
      '.........',
    ],
  },
  {
    score: 3,
    label: 'Calm',
    note: 'Steady days build quiet momentum.',
    pixels: [
      '.........',
      '..1...1..',
      '..1...1..',
      '.........',
      '..1...1..',
      '...111...',
      '.........',
    ],
  },
  {
    score: 4,
    label: 'Good',
    note: 'Capture what made today feel good.',
    pixels: [
      '.........',
      '..1...1..',
      '..1...1..',
      '.........',
      '.1.....1.',
      '..11111..',
      '.........',
    ],
  },
  {
    score: 5,
    label: 'Radiant',
    note: 'Hold onto this spark for your future self.',
    pixels: [
      '..1...1..',
      '.1.1.1.1.',
      '.........',
      '.1.....1.',
      '.1111111.',
      '..11111..',
      '.........',
    ],
  },
] as const;

const WRITING_STARTERS = [
  'A small win today:',
  'Something I learned:',
  'A moment to keep:',
  'A good conversation:',
] as const;

function PixelMoodSvg({ pixels }: { pixels: readonly string[] }) {
  return (
    <svg
      viewBox="0 0 35 27"
      className="h-6 w-8 shrink-0"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {pixels.map((row, r) =>
        row.split('').map((cell, c) =>
          cell === '1' ? (
            <rect
              key={`${r}-${c}`}
              x={c * 4}
              y={r * 4}
              width={3}
              height={3}
              rx={0.5}
              fill="currentColor"
            />
          ) : null
        )
      )}
    </svg>
  );
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

interface ReflectionAssistPayload {
  summary: string;
  themes: string[];
  progressRecognized: string[];
  recordedChallenges: string[];
  suggestedQuestions: string[];
  goalConnections: Array<{ goalTitle: string; connectionNote: string }>;
}

function DailyReflectionModalContent({ onClose }: { onClose: () => void }) {
  const { mode, state, saveDailyReflection } = useWorkspace();
  const todayYmd = getDateKeyInTimeZone(new Date(), state.profile.timezone);
  const existingToday = React.useMemo(
    () => (state.dailyReflections ?? []).find((r) => r.reflectionDate === todayYmd) ?? null,
    [state.dailyReflections, todayYmd]
  );

  const [draftHighlight, setDraftHighlight] = React.useState<string | null>(null);
  const [draftGratitude, setDraftGratitude] = React.useState<string | null>(null);
  const [draftTomorrowFocus, setDraftTomorrowFocus] = React.useState<string | null>(null);
  const [draftMoodScore, setDraftMoodScore] = React.useState<number | null | undefined>(undefined);
  const [error, setError] = React.useState<string | null>(null);

  const highlight = draftHighlight ?? existingToday?.responses[0]?.answer ?? '';
  const gratitude = draftGratitude ?? existingToday?.responses[1]?.answer ?? '';
  const tomorrowFocus = draftTomorrowFocus ?? existingToday?.responses[2]?.answer ?? '';
  const moodScore =
    draftMoodScore !== undefined ? draftMoodScore : (existingToday?.moodScore ?? null);

  const [assistLoading, setAssistLoading] = React.useState(false);
  const [assistError, setAssistError] = React.useState<string | null>(null);
  const [assistData, setAssistData] = React.useState<ReflectionAssistPayload | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleRequestAssist = async () => {
    setAssistLoading(true);
    setAssistError(null);
    try {
      const response = await fetch('/api/ai/reflection-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: todayYmd,
          draftHighlight: highlight || undefined,
          draftGratitude: gratitude || undefined,
          draftNotes: tomorrowFocus || undefined,
        }),
      });
      const payload = (await response.json()) as ReflectionAssistPayload & { error?: string };
      if (!response.ok) {
        setAssistError(payload.error ?? 'Could not load reflection assistance.');
        return;
      }
      setAssistData(payload);
    } catch {
      setAssistError('Network error while contacting reflection assistant.');
    } finally {
      setAssistLoading(false);
    }
  };

  const handleInsertStarter = (starter: string) => {
    const trimmed = highlight.trim();
    setDraftHighlight(trimmed ? `${trimmed}\n${starter} ` : `${starter} `);
  };

  const selectedMood = MOOD_OPTIONS.find((m) => m.score === moodScore) ?? null;
  const totalWords = countWords(highlight) + countWords(gratitude) + countWords(tomorrowFocus);
  const hasContent = Boolean(highlight.trim() || gratitude.trim() || tomorrowFocus.trim());

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!hasContent) {
      setError('Write at least one line before saving your reflection.');
      return;
    }

    saveDailyReflection({
      responses: [
        { prompt: 'What stood out today?', answer: highlight },
        { prompt: 'Worth appreciating', answer: gratitude },
        { prompt: 'Focus for tomorrow', answer: tomorrowFocus },
      ],
      moodScore,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-reflection-heading"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-line bg-surface overflow-hidden">
        {/* Inviting Journal Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/lifelog-mascot.png"
              alt=""
              aria-hidden="true"
              className="h-10 w-auto object-contain select-none"
              draggable={false}
            />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                {todayYmd}
              </p>
              <h2
                id="daily-reflection-heading"
                className="text-base font-semibold tracking-tight text-ink"
              >
                Daily Reflection
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Reflection"
            className="inline-flex size-8 items-center justify-center rounded-full bg-surface-muted text-ink-secondary hover:text-ink cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-3.5 px-6 pb-6 pt-2">
          {error && <Alert variant="error">{error}</Alert>}

          {/* 1. Expressive Pixel-Face Mood Check-in */}
          <div className="rounded-2xl bg-canvas p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">How did today feel?</span>
              {selectedMood && (
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                  {selectedMood.label}
                </span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-2">
              {MOOD_OPTIONS.map((option) => {
                const selected = moodScore === option.score;
                return (
                  <button
                    key={option.score}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraftMoodScore(selected ? null : option.score)}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1.5 rounded-xl py-2.5 px-1.5 transition-colors cursor-pointer',
                      selected
                        ? 'bg-accent text-accent-foreground'
                        : 'bg-surface-muted text-ink-secondary hover:text-ink'
                    )}
                  >
                    <PixelMoodSvg pixels={option.pixels} />
                    <span className="text-[11px] font-semibold">{option.label}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-ink-muted">
              {selectedMood ? selectedMood.note : 'Tap a face to check in before you write.'}
            </p>
          </div>

          {/* 2. Prompt 01 — Highlight */}
          <div className="rounded-2xl bg-canvas p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ref-highlight"
                className="inline-flex items-center gap-2 text-sm font-semibold text-ink"
              >
                <span className="inline-flex size-6 items-center justify-center rounded-md bg-surface-muted text-ink">
                  <Sun className="size-3.5" aria-hidden="true" />
                </span>
                <span>What stood out today?</span>
              </label>
              <span className="font-mono text-[10px] text-ink-muted">01</span>
            </div>

            <textarea
              id="ref-highlight"
              rows={3}
              placeholder="Write freely — a small moment, a win, or a thought worth keeping..."
              value={highlight}
              onChange={(e) => {
                setError(null);
                setDraftHighlight(e.target.value);
              }}
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
            />

            <div className="flex flex-wrap gap-1.5 pt-1">
              {WRITING_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => handleInsertStarter(starter)}
                  className="rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
                >
                  + {starter}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Prompt 02 — Gratitude */}
          <div className="rounded-2xl bg-canvas p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ref-gratitude"
                className="inline-flex items-center gap-2 text-sm font-semibold text-ink"
              >
                <span className="inline-flex size-6 items-center justify-center rounded-md bg-surface-muted text-ink">
                  <Heart className="size-3.5" aria-hidden="true" />
                </span>
                <span>One thing worth appreciating</span>
              </label>
              <span className="font-mono text-[10px] text-ink-muted">02</span>
            </div>

            <textarea
              id="ref-gratitude"
              rows={2}
              placeholder="A person, quiet moment, or detail you're glad happened..."
              value={gratitude}
              onChange={(e) => {
                setError(null);
                setDraftGratitude(e.target.value);
              }}
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
            />
          </div>

          {/* 4. Prompt 03 — Tomorrow */}
          <div className="rounded-2xl bg-canvas p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ref-tomorrow"
                className="inline-flex items-center gap-2 text-sm font-semibold text-ink"
              >
                <span className="inline-flex size-6 items-center justify-center rounded-md bg-surface-muted text-ink">
                  <Compass className="size-3.5" aria-hidden="true" />
                </span>
                <span>Focus for tomorrow</span>
              </label>
              <span className="font-mono text-[10px] text-ink-muted">03</span>
            </div>

            <textarea
              id="ref-tomorrow"
              rows={2}
              placeholder="One meaningful priority to wake up with..."
              value={tomorrowFocus}
              onChange={(e) => {
                setError(null);
                setDraftTomorrowFocus(e.target.value);
              }}
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
            />
          </div>

          {/* 5. Quiet Optional AI Prompt Helper */}
          {mode === 'supabase' && (
            <div className="rounded-2xl bg-canvas p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary">
                  <BookOpen className="size-3.5 text-ink-muted" aria-hidden="true" />
                  <span>Need a nudge from today&apos;s timeline?</span>
                </span>
                <button
                  type="button"
                  disabled={!state.settings.aiEnabled || assistLoading}
                  onClick={() => void handleRequestAssist()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-xs font-semibold text-ink transition-colors hover:bg-line/50 disabled:opacity-50 cursor-pointer"
                >
                  {assistLoading && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                  <span>{state.settings.aiEnabled ? 'Prompt me' : 'AI off'}</span>
                </button>
              </div>

              {assistError && <p className="text-xs text-ink-secondary">{assistError}</p>}

              {assistData && (
                <div className="space-y-2 pt-1 text-xs">
                  <p className="text-ink-secondary leading-relaxed">{assistData.summary}</p>
                  {assistData.suggestedQuestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {assistData.suggestedQuestions.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => handleInsertStarter(q)}
                          className="rounded-full bg-surface-muted px-2.5 py-1 text-left text-[11px] text-ink hover:bg-line/50 cursor-pointer"
                        >
                          + {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <span className="font-mono text-[11px] text-ink-muted">
              {totalWords > 0 ? `${totalWords} ${totalWords === 1 ? 'word' : 'words'}` : 'Saved to timeline'}
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={!hasContent}>
                {existingToday ? "Update today's reflection" : 'Save reflection'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DailyReflectionModal() {
  const { reflectionModalOpen, closeReflectionModal } = useWorkspace();
  if (!reflectionModalOpen) return null;
  return <DailyReflectionModalContent onClose={closeReflectionModal} />;
}

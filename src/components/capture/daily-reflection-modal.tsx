'use client';

import * as React from 'react';
import { BookOpen, Loader2, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { getDateKeyInTimeZone } from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';

const MOOD_LEVELS = [
  { score: 1, label: 'Drained' },
  { score: 2, label: 'Low' },
  { score: 3, label: 'Steady' },
  { score: 4, label: 'Good' },
  { score: 5, label: 'Energized' },
] as const;

interface ReflectionAssistPayload {
  summary: string;
  themes: string[];
  progressRecognized: string[];
  recordedChallenges: string[];
  suggestedQuestions: string[];
  goalConnections: Array<{ goalTitle: string; connectionNote: string }>;
}

function DailyReflectionModalContent({
  onClose,
}: {
  onClose: () => void;
}) {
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
      const todayYmd = getDateKeyInTimeZone(new Date(), state.profile.timezone);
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

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!highlight.trim() && !gratitude.trim() && !tomorrowFocus.trim()) {
      setError('Answer at least one reflection prompt before saving.');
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
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-xl sm:rounded-xl border border-line-strong bg-surface-elevated overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-accent" aria-hidden="true" />
            <h2 id="daily-reflection-heading" className="text-sm font-semibold text-ink">
              Daily Reflection
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Reflection"
            className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-4 px-5 py-4">
          {error && <Alert variant="error">{error}</Alert>}

          {mode === 'supabase' && (
            <div className="rounded-lg border border-line bg-surface p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                  AI Reflection Assist (Optional)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!state.settings.aiEnabled || assistLoading}
                  onClick={() => void handleRequestAssist()}
                >
                  {assistLoading && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                  {state.settings.aiEnabled ? 'Suggest from today' : 'AI disabled in Settings'}
                </Button>
              </div>

              {assistError && <p className="text-xs text-ink-secondary">{assistError}</p>}

              {assistData && (
                <div className="space-y-2 border-t border-line pt-2.5 text-xs">
                  <p className="text-ink-secondary leading-relaxed">{assistData.summary}</p>
                  {assistData.themes.length > 0 && (
                    <p className="font-mono text-[11px] text-ink-muted">
                      Themes: {assistData.themes.join(' · ')}
                    </p>
                  )}
                  {assistData.suggestedQuestions.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        Suggested questions (click to append)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {assistData.suggestedQuestions.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() =>
                              setDraftHighlight(
                                highlight.trim() ? `${highlight}\n${q} ` : `${q} `
                              )
                            }
                            className="rounded border border-line bg-canvas px-2 py-1 text-left text-[11px] text-ink hover:border-line-strong cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ref-highlight">What stood out today?</Label>
            <textarea
              id="ref-highlight"
              rows={2}
              placeholder="A moment, conversation, win, or lesson worth remembering..."
              value={highlight}
              onChange={(e) => setDraftHighlight(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ref-gratitude">One thing worth appreciating</Label>
            <textarea
              id="ref-gratitude"
              rows={2}
              placeholder="Optional..."
              value={gratitude}
              onChange={(e) => setDraftGratitude(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ref-tomorrow">Main intention for tomorrow</Label>
            <textarea
              id="ref-tomorrow"
              rows={2}
              placeholder="What matters most next?"
              value={tomorrowFocus}
              onChange={(e) => setDraftTomorrowFocus(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink-secondary">
              Energy / Mood (optional)
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {MOOD_LEVELS.map(({ score, label }) => {
                const selected = moodScore === score;
                return (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setDraftMoodScore(selected ? null : score)}
                    className={cn(
                      'rounded-md border px-2 py-2 text-center text-xs transition-colors cursor-pointer',
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-foreground font-medium'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                    )}
                  >
                    <span className="block font-mono text-xs">{score}</span>
                    <span className="block text-[10px]">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              {existingToday ? "Update today's reflection" : 'Save reflection to timeline'}
            </Button>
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

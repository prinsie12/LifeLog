'use client';

import * as React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utilities/cn';

const MOOD_LEVELS = [
  { score: 1, label: 'Drained' },
  { score: 2, label: 'Low' },
  { score: 3, label: 'Steady' },
  { score: 4, label: 'Good' },
  { score: 5, label: 'Energized' },
] as const;

function DailyReflectionModalContent({
  onClose,
}: {
  onClose: () => void;
}) {
  const { saveDailyReflection } = useWorkspace();
  const [highlight, setHighlight] = React.useState('');
  const [gratitude, setGratitude] = React.useState('');
  const [tomorrowFocus, setTomorrowFocus] = React.useState('');
  const [moodScore, setMoodScore] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
      <div className="w-full max-w-lg rounded-t-xl sm:rounded-xl border border-line-strong bg-surface-elevated overflow-hidden">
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

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {error && <Alert variant="error">{error}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="ref-highlight">What stood out today?</Label>
            <textarea
              id="ref-highlight"
              rows={2}
              placeholder="A moment, conversation, win, or lesson worth remembering..."
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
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
              onChange={(e) => setGratitude(e.target.value)}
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
              onChange={(e) => setTomorrowFocus(e.target.value)}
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
                    onClick={() => setMoodScore(selected ? null : score)}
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
              Save reflection to timeline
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

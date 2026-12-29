'use client';

import * as React from 'react';
import { ArrowRight, Bell, CalendarClock, Check, CornerDownLeft, Loader2, Tag, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  parseCaptureDeterministically,
  type ParsedCaptureIntent,
} from '@/lib/capture/deterministic-parser';
import {
  formatShortDateInTimeZone,
  formatTimeInTimeZone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from '@/lib/dates/timeline-dates';
import type { TimelineEntryType } from '@/types/domain';

interface ParsedPreviewState {
  originalInput: string;
  intent: ParsedCaptureIntent;
  title: string;
  scheduledAt: string | null;
  isAmbiguousDate: boolean;
  ambiguityReason: string | null;
  clarificationQuestion: string | null;
  suggestedTags: string[];
  shouldCreateReminder: boolean;
  parserSource: 'deterministic' | 'hybrid_ai';
}

function intentToEntryType(intent: ParsedCaptureIntent): TimelineEntryType {
  if (intent === 'reminder') return 'activity';
  return intent;
}

export function OneLineCaptureBar() {
  const { mode, state, createEntry, createReminder, pushToast } = useWorkspace();
  const timeZone = state.profile.timezone;

  const [rawInput, setRawInput] = React.useState('');
  const [aiOverride, setAiOverride] = React.useState<ParsedPreviewState | null>(null);
  const [manualDateLocal, setManualDateLocal] = React.useState('');
  const [refining, setRefining] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const trimmed = rawInput.trim();

  const deterministicPreview = React.useMemo(() => {
    if (!trimmed) return null;
    const parsed = parseCaptureDeterministically(trimmed);
    return {
      originalInput: parsed.originalInput,
      intent: parsed.intent,
      title: parsed.title,
      scheduledAt: parsed.scheduledAt,
      isAmbiguousDate: parsed.isAmbiguousDate,
      ambiguityReason: parsed.ambiguityReason,
      clarificationQuestion: parsed.isAmbiguousDate
        ? 'Choose a specific date and time below before scheduling.'
        : null,
      suggestedTags: parsed.suggestedTags,
      shouldCreateReminder: parsed.shouldCreateReminder,
      parserSource: 'deterministic' as const,
    };
  }, [trimmed]);

  const activePreview: ParsedPreviewState | null =
    aiOverride && aiOverride.originalInput === trimmed ? aiOverride : deterministicPreview;

  const handleRefineWithAi = async () => {
    if (!trimmed || mode !== 'supabase') return;
    setRefining(true);
    setNotice(null);
    try {
      const response = await fetch('/api/ai/capture-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: trimmed,
          referenceNowIso: new Date().toISOString(),
          timezone: timeZone,
          useAi: true,
        }),
      });
      const payload = (await response.json()) as Partial<ParsedPreviewState> & { error?: string };
      if (!response.ok) {
        setNotice(payload.error ?? 'Using deterministic capture parser.');
        return;
      }
      if (payload.title && payload.intent) {
        setAiOverride({
          originalInput: trimmed,
          intent: payload.intent,
          title: payload.title,
          scheduledAt: payload.scheduledAt ?? null,
          isAmbiguousDate: Boolean(payload.isAmbiguousDate),
          ambiguityReason: payload.ambiguityReason ?? null,
          clarificationQuestion: payload.clarificationQuestion ?? null,
          suggestedTags: Array.isArray(payload.suggestedTags) ? payload.suggestedTags : [],
          shouldCreateReminder: Boolean(payload.shouldCreateReminder),
          parserSource: payload.parserSource === 'hybrid_ai' ? 'hybrid_ai' : 'deterministic',
        });
        if (payload.scheduledAt) {
          setManualDateLocal(isoToLocalDateTimeInput(payload.scheduledAt));
        }
      }
    } catch {
      setNotice('AI refinement unavailable; deterministic parse preserved.');
    } finally {
      setRefining(false);
    }
  };

  const handleConfirmCapture = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activePreview) return;

    const resolvedIso = manualDateLocal
      ? localDateTimeInputToIso(manualDateLocal)
      : (activePreview.scheduledAt ?? new Date().toISOString());

    if (activePreview.shouldCreateReminder && activePreview.isAmbiguousDate && !manualDateLocal) {
      setNotice('Select a specific date & time to confirm this reminder, or save as a plain note.');
      return;
    }

    if (activePreview.shouldCreateReminder) {
      const entry = createEntry({
        type: 'activity',
        title: activePreview.title,
        content: activePreview.originalInput,
        status: 'planned',
        startAt: resolvedIso,
        tags: activePreview.suggestedTags,
      });

      createReminder({
        title: activePreview.title,
        description: activePreview.originalInput,
        scheduledAt: resolvedIso,
        recurrence: 'none',
        entryId: entry.id,
        source: 'user',
      });
    } else {
      createEntry({
        type: intentToEntryType(activePreview.intent),
        title: activePreview.title,
        content: activePreview.originalInput,
        status: activePreview.intent === 'memory' || activePreview.intent === 'reflection' ? 'completed' : 'planned',
        startAt: resolvedIso,
        tags: activePreview.suggestedTags,
      });
    }

    setRawInput('');
    setAiOverride(null);
    setManualDateLocal('');
    setNotice(null);
  };

  const handleSaveAsPlainNote = () => {
    if (!trimmed) return;
    createEntry({
      type: 'memory',
      title: trimmed.slice(0, 120),
      content: trimmed,
      status: 'completed',
      startAt: new Date().toISOString(),
      tags: activePreview?.suggestedTags ?? [],
    });
    setRawInput('');
    setAiOverride(null);
    setManualDateLocal('');
    setNotice(null);
    pushToast('Saved verbatim as a timeline memory.');
  };

  return (
    <section
      aria-label="Quick one-line capture"
      className="rounded-lg border border-line bg-surface"
    >
      <form onSubmit={handleConfirmCapture}>
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted shrink-0">
            CAPTURE
          </span>
          <input
            type="text"
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              setNotice(null);
            }}
            placeholder='Try: "Tomorrow at 9am remind me to review project proposal #work" or any thought...'
            aria-label="One-line personal capture input"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          {trimmed.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setRawInput('');
                setAiOverride(null);
                setManualDateLocal('');
                setNotice(null);
              }}
              aria-label="Clear capture input"
              className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          <Button type="submit" size="sm" disabled={!trimmed}>
            <CornerDownLeft className="size-3.5" aria-hidden="true" />
            Save
          </Button>
        </div>

        {activePreview && (
          <div className="border-t border-line px-3.5 py-3 space-y-2.5 bg-canvas/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="neutral" className="font-mono text-[10px] uppercase">
                  {activePreview.shouldCreateReminder ? 'Reminder + Activity' : activePreview.intent}
                </Badge>
                <Badge variant="neutral" className="font-mono text-[10px] uppercase">
                  {activePreview.parserSource === 'hybrid_ai' ? 'AI refined' : 'Deterministic'}
                </Badge>
                {activePreview.scheduledAt && !activePreview.isAmbiguousDate && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-secondary">
                    <CalendarClock className="size-3" aria-hidden="true" />
                    {formatShortDateInTimeZone(activePreview.scheduledAt, timeZone)} ·{' '}
                    {formatTimeInTimeZone(activePreview.scheduledAt, timeZone)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {mode === 'supabase' && state.settings.aiEnabled && (
                  <button
                    type="button"
                    disabled={refining}
                    onClick={() => void handleRefineWithAi()}
                    className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-ink-secondary hover:text-ink disabled:opacity-50 cursor-pointer"
                  >
                    {refining ? (
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="size-3" aria-hidden="true" />
                    )}
                    Refine with AI
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveAsPlainNote}
                  className="font-mono text-[11px] uppercase tracking-wider text-ink-muted hover:text-ink cursor-pointer"
                >
                  Save plain text
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-2 text-xs">
              <span className="font-medium text-ink">{activePreview.title}</span>
              {activePreview.suggestedTags.length > 0 && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                  <Tag className="size-3" aria-hidden="true" />
                  {activePreview.suggestedTags.map((t) => `#${t}`).join(' ')}
                </span>
              )}
            </div>

            {(activePreview.isAmbiguousDate || activePreview.shouldCreateReminder) && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <label
                  htmlFor="one-line-schedule-picker"
                  className="font-mono text-[11px] text-ink-secondary"
                >
                  {activePreview.clarificationQuestion ??
                    activePreview.ambiguityReason ??
                    'Confirm schedule time:'}
                </label>
                <input
                  id="one-line-schedule-picker"
                  type="datetime-local"
                  value={
                    manualDateLocal ||
                    (activePreview.scheduledAt
                      ? isoToLocalDateTimeInput(activePreview.scheduledAt)
                      : '')
                  }
                  onChange={(e) => setManualDateLocal(e.target.value)}
                  className="rounded border border-line bg-canvas px-2 py-1 font-mono text-xs text-ink"
                />
                <Button type="submit" size="sm" variant="outline">
                  {activePreview.shouldCreateReminder ? (
                    <Bell className="size-3" aria-hidden="true" />
                  ) : (
                    <Check className="size-3" aria-hidden="true" />
                  )}
                  Confirm
                </Button>
              </div>
            )}

            {notice && <p className="font-mono text-[11px] text-ink-muted">{notice}</p>}
          </div>
        )}
      </form>
    </section>
  );
}

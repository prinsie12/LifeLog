'use client';

import * as React from 'react';
import {
  Bell,
  Check,
  Clock,
  Edit3,
  Languages,
  Lightbulb,
  Mic,
  Plus,
  Repeat,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import {
  ALERT_DURATION_OPTIONS,
  ALERT_REPEAT_OPTIONS,
  playWebPulseAlertSound,
  PULSE_ALERT_SOUNDS,
  type PulseAlertSoundId,
} from '@/lib/pulse/alert-sounds';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  formatRecurrenceLabel,
  formatShortDateInTimeZone,
  formatTimeInTimeZone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';
import type { RecurrenceFrequency } from '@/types/domain';

type PulseTab = 'active' | 'history' | 'logs';

export function LifePulseView() {
  const {
    state,
    openEntryDetail,
    createReminder,
    updateReminder,
    previewPixelAlert,
    snoozeReminder,
    completeReminder,
    dismissReminder,
    deleteReminder,
    approveSuggestion,
    dismissSuggestion,
  } = useWorkspace();

  const timeZone = state.profile.timezone;
  const [activeTab, setActiveTab] = React.useState<PulseTab>('active');
  const [showCreateForm, setShowCreateForm] = React.useState(false);

  // Edit reminder state (Fix BUG-003)
  const [editingReminderId, setEditingReminderId] = React.useState<string | null>(null);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editScheduledLocal, setEditScheduledLocal] = React.useState('');
  const [editRecurrence, setEditRecurrence] = React.useState<RecurrenceFrequency>('none');
  const [editCustomDays, setEditCustomDays] = React.useState(3);
  const [editLinkedEntryId, setEditLinkedEntryId] = React.useState('');

  const startEditingReminder = (rem: (typeof state.reminders)[number]) => {
    setEditingReminderId(rem.id);
    setEditTitle(rem.title);
    setEditDescription(rem.description);
    setEditScheduledLocal(isoToLocalDateTimeInput(rem.nextExecutionAt ?? rem.scheduledAt));
    const rule = rem.recurrenceRule?.toUpperCase() ?? '';
    if (!rule) {
      setEditRecurrence('none');
    } else if (rule.includes('FREQ=WEEKLY')) {
      setEditRecurrence('weekly');
    } else if (rule.includes('FREQ=MONTHLY')) {
      setEditRecurrence('monthly');
    } else if (rule.includes('FREQ=DAILY')) {
      const interval = Number.parseInt(rule.match(/INTERVAL=(\d+)/)?.[1] ?? '1', 10);
      if (interval > 1) {
        setEditRecurrence('custom');
        setEditCustomDays(interval);
      } else {
        setEditRecurrence('daily');
      }
    } else {
      setEditRecurrence('none');
    }
    setEditLinkedEntryId(rem.entryId ?? '');
  };

  const handleSaveReminderEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingReminderId || !editTitle.trim()) return;
    updateReminder(editingReminderId, {
      title: editTitle.trim(),
      description: editDescription.trim(),
      scheduledAt: localDateTimeInputToIso(editScheduledLocal),
      recurrence: editRecurrence,
      customIntervalDays: editRecurrence === 'custom' ? editCustomDays : undefined,
      entryId: editLinkedEntryId || null,
    });
    setEditingReminderId(null);
  };

  // Create reminder form state
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [scheduledLocal, setScheduledLocal] = React.useState(() => {
    const nextHour = new Date(Date.now() + 60 * 60_000);
    return isoToLocalDateTimeInput(nextHour.toISOString());
  });
  const [recurrence, setRecurrence] = React.useState<RecurrenceFrequency>('none');
  const [customIntervalDays, setCustomIntervalDays] = React.useState(3);
  const [linkedEntryId, setLinkedEntryId] = React.useState<string>('');
  const [alertSound, setAlertSound] = React.useState<PulseAlertSoundId>(
    state.settings.defaultAlertSound ?? 'pixel_ping'
  );
  const [alertRepeatCount, setAlertRepeatCount] = React.useState<number>(
    state.settings.alertRepeatCount ?? 2
  );
  const [alertDurationSeconds, setAlertDurationSeconds] = React.useState<number>(
    state.settings.alertDurationSeconds ?? 15
  );
  const [formError, setFormError] = React.useState<string | null>(null);

  // Voice-to-Reminder state (MediaRecorder -> /api/ai/voice-reminder)
  const [voiceRecording, setVoiceRecording] = React.useState(false);
  const [voiceElapsedSec, setVoiceElapsedSec] = React.useState(0);
  const [voiceBusy, setVoiceBusy] = React.useState(false);
  const [translateVoice, setTranslateVoice] = React.useState(
    Boolean(state.settings.voiceTranslateDefault)
  );
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [voiceTranscript, setVoiceTranscript] = React.useState<{
    originalTranscript: string;
    detectedLanguage: string;
    translatedText: string | null;
    clarificationQuestion: string | null;
  } | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const voiceChunksRef = React.useRef<Blob[]>([]);
  const voiceTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (voiceTimerRef.current) window.clearInterval(voiceTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleToggleWebVoiceReminder = async () => {
    setVoiceError(null);
    if (voiceRecording) {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      mediaRecorderRef.current?.stop();
      setVoiceRecording(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      voiceChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) voiceChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 64) {
          setVoiceError('Voice recording was too short. Try again.');
          return;
        }
        setVoiceBusy(true);
        const reader = new FileReader();
        reader.onloadend = async () => {
          try {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            const base64 = dataUrl.includes(',') ? (dataUrl.split(',')[1] ?? '') : '';
            const response = await fetch('/api/ai/voice-reminder', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
                timezone: timeZone,
                translationMode: translateVoice ? 'translate_english' : 'keep_original',
                nowIso: new Date().toISOString(),
              }),
            });
            const json = (await response.json().catch(() => ({}))) as {
              error?: string;
              originalTranscript?: string;
              detectedLanguage?: string;
              translatedText?: string | null;
              title?: string;
              description?: string;
              scheduledAt?: string | null;
              recurrence?: RecurrenceFrequency;
              customIntervalDays?: number | null;
              clarificationQuestion?: string | null;
            };
            if (!response.ok || !json.title || !json.originalTranscript) {
              setVoiceError(json.error ?? 'Could not transcribe voice reminder.');
              return;
            }
            setVoiceTranscript({
              originalTranscript: json.originalTranscript,
              detectedLanguage: json.detectedLanguage ?? 'unknown',
              translatedText: json.translatedText ?? null,
              clarificationQuestion: json.clarificationQuestion ?? null,
            });
            setTitle(json.title);
            if (json.description) setDescription(json.description);
            if (json.scheduledAt) {
              setScheduledLocal(isoToLocalDateTimeInput(json.scheduledAt));
            }
            if (json.recurrence) setRecurrence(json.recurrence);
            if (json.recurrence === 'custom' && json.customIntervalDays) {
              setCustomIntervalDays(json.customIntervalDays);
            }
          } catch {
            setVoiceError('Could not reach the voice reminder service.');
          } finally {
            setVoiceBusy(false);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setVoiceElapsedSec(0);
      setVoiceRecording(true);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceElapsedSec((s) => s + 1);
      }, 1000);
    } catch {
      setVoiceError('Microphone access was denied. Check browser permissions to record.');
    }
  };

  const activeReminders = React.useMemo(
    () =>
      state.reminders
        .filter((r) => r.status === 'scheduled' || r.status === 'snoozed')
        .sort(
          (a, b) =>
            new Date(a.nextExecutionAt ?? a.scheduledAt).getTime() -
            new Date(b.nextExecutionAt ?? b.scheduledAt).getTime()
        ),
    [state.reminders]
  );

  const historyReminders = React.useMemo(
    () =>
      state.reminders
        .filter((r) => r.status === 'completed' || r.status === 'dismissed' || r.status === 'cancelled')
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [state.reminders]
  );

  const pendingSuggestions = React.useMemo(
    () => state.suggestions.filter((s) => s.status === 'pending'),
    [state.suggestions]
  );

  const linkableEntries = React.useMemo(
    () => state.entries.filter((e) => !e.archivedAt).slice(0, 30),
    [state.entries]
  );

  const handleCreateReminder = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('Enter a reminder title.');
      return;
    }

    createReminder({
      title: title.trim(),
      description: description.trim(),
      scheduledAt: localDateTimeInputToIso(scheduledLocal),
      recurrence,
      customIntervalDays: recurrence === 'custom' ? customIntervalDays : undefined,
      entryId: linkedEntryId || null,
      alertSound,
      alertRepeatCount,
      alertDurationSeconds,
    });

    setTitle('');
    setDescription('');
    setRecurrence('none');
    setLinkedEntryId('');
    setAlertSound(state.settings.defaultAlertSound ?? 'pixel_ping');
    setAlertRepeatCount(state.settings.alertRepeatCount ?? 2);
    setAlertDurationSeconds(state.settings.alertDurationSeconds ?? 15);
    setVoiceTranscript(null);
    setVoiceError(null);
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              01 — Life Pulse
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Reminders & Contextual Follow-ups
          </h1>
          <p className="text-sm text-ink-secondary">
            Scheduled and recurring reminders with separate delivery tracking and user-approved AI
            suggestions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              previewPixelAlert({
                title: title.trim() || 'Test LIFE PULSE alert',
                alertSound,
                alertRepeatCount,
                alertDurationSeconds,
              })
            }
          >
            <Bell className="size-3.5" aria-hidden="true" />
            Preview alert
          </Button>
          <Button type="button" size="sm" onClick={() => setShowCreateForm((v) => !v)}>
            <Plus className="size-4" aria-hidden="true" />
            {showCreateForm ? 'Close form' : 'New reminder'}
          </Button>
        </div>
      </header>

      {/* New Reminder Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateReminder}
          className="rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-ink">Schedule a reminder</h2>
          {formError && <Alert variant="error">{formError}</Alert>}

          {/* Voice-to-Reminder Strip */}
          <div className="rounded-lg border border-line bg-canvas p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={voiceRecording ? 'destructive' : 'primary'}
                  disabled={voiceBusy}
                  onClick={() => void handleToggleWebVoiceReminder()}
                >
                  {voiceRecording ? (
                    <Square className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Mic className="size-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {voiceBusy
                      ? 'Transcribing...'
                      : voiceRecording
                        ? `Stop (${voiceElapsedSec}s)`
                        : 'Speak reminder'}
                  </span>
                </Button>
                <span className="text-xs text-ink-muted">
                  Speak in any language — review before saving
                </span>
              </div>

              <button
                type="button"
                onClick={() => setTranslateVoice((v) => !v)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  translateVoice
                    ? 'border-ink bg-surface-muted text-ink'
                    : 'border-line bg-surface text-ink-secondary hover:text-ink'
                )}
              >
                <Languages className="size-3.5" aria-hidden="true" />
                <span>{translateVoice ? 'Translate: English' : 'Keep spoken language'}</span>
              </button>
            </div>

            {voiceError && <Alert variant="warning">{voiceError}</Alert>}

            {voiceTranscript && (
              <div className="rounded-md border border-line bg-surface px-3 py-2 text-xs space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Transcript ({voiceTranscript.detectedLanguage}) · Pre-filled below for your review
                </p>
                <p className="text-ink">&ldquo;{voiceTranscript.originalTranscript}&rdquo;</p>
                {voiceTranscript.translatedText && (
                  <p className="text-ink-secondary">English: {voiceTranscript.translatedText}</p>
                )}
                {voiceTranscript.clarificationQuestion && (
                  <p className="text-ink-muted">{voiceTranscript.clarificationQuestion}</p>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rem-title" required>
                Reminder title
              </Label>
              <Input
                id="rem-title"
                placeholder="e.g. Renew passport before summer trip"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rem-when" required>
                Scheduled time ({timeZone})
              </Label>
              <Input
                id="rem-when"
                type="datetime-local"
                value={scheduledLocal}
                onChange={(e) => setScheduledLocal(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rem-recurrence">Recurrence</Label>
              <Select
                id="rem-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom interval (days)</option>
              </Select>
            </div>

            {recurrence === 'custom' && (
              <div className="space-y-1.5">
                <Label htmlFor="rem-interval">Repeat every (days)</Label>
                <Input
                  id="rem-interval"
                  type="number"
                  min={1}
                  max={365}
                  value={customIntervalDays}
                  onChange={(e) =>
                    setCustomIntervalDays(Math.max(1, Number.parseInt(e.target.value || '1', 10)))
                  }
                />
              </div>
            )}

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rem-entry">Link to timeline entry (optional)</Label>
              <Select
                id="rem-entry"
                value={linkedEntryId}
                onChange={(e) => setLinkedEntryId(e.target.value)}
              >
                <option value="">None — standalone reminder</option>
                {linkableEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title} ({formatShortDateInTimeZone(entry.startAt, timeZone)})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rem-sound">Alert sound, repeat &amp; duration</Label>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                <Select
                  id="rem-sound"
                  value={alertSound}
                  onChange={(e) => setAlertSound(e.target.value as PulseAlertSoundId)}
                >
                  {PULSE_ALERT_SOUNDS.filter(
                    (s) => s.id !== 'custom' || Boolean(state.settings.customSoundUrl)
                  ).map((sound) => (
                    <option key={sound.id} value={sound.id}>
                      {sound.label}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Alert repeat count"
                  value={String(alertRepeatCount)}
                  onChange={(e) => setAlertRepeatCount(Number.parseInt(e.target.value, 10))}
                >
                  {ALERT_REPEAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Repeat: {opt.label}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Max alert duration"
                  value={String(alertDurationSeconds)}
                  onChange={(e) => setAlertDurationSeconds(Number.parseInt(e.target.value, 10))}
                >
                  {ALERT_DURATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Max: {opt.label}
                    </option>
                  ))}
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void playWebPulseAlertSound(alertSound, state.settings.customSoundUrl)
                  }
                  aria-label="Preview alert sound"
                >
                  <Volume2 className="size-4" aria-hidden="true" />
                  Test
                </Button>
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rem-desc">Notes (optional)</Label>
              <Input
                id="rem-desc"
                placeholder="Context or checklist note..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCreateForm(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Schedule reminder
            </Button>
          </div>
        </form>
      )}

      {/* Contextual AI Suggestions — Strict Explicit Approval Gate */}
      <section aria-labelledby="ai-suggestions-heading" className="space-y-3">
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <Lightbulb className="size-3.5 text-ink-muted" aria-hidden="true" />
            <h2
              id="ai-suggestions-heading"
              className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
            >
              02 — Contextual Suggestions
            </h2>
            <Badge variant="accent">Requires your approval</Badge>
          </div>
          <span className="text-xs text-ink-muted">AI never silently creates commitments</span>
        </div>

        {!state.settings.aiEnabled ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-4 py-3.5 text-xs text-ink-secondary">
            <ShieldCheck className="size-4 text-accent shrink-0" aria-hidden="true" />
            <span>
              AI assistance is disabled in Settings. Your scheduled reminders continue working
              independently without AI.
            </span>
          </div>
        ) : pendingSuggestions.length === 0 ? (
          <p className="rounded-lg border border-line bg-surface px-4 py-4 text-xs text-ink-muted">
            No pending contextual suggestions. Suggestions only surface from your real recorded
            unfinished activities, goals, or approaching milestones.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {pendingSuggestions.map((sug) => (
              <article
                key={sug.id}
                className="rounded-lg border border-status-info-border bg-surface p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="accent">AI Suggestion</Badge>
                  <span className="font-mono text-[11px] text-ink-muted">
                    Suggested: {formatShortDateInTimeZone(sug.suggestedAt, timeZone)}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-medium text-ink">{sug.title}</h3>
                  <p className="text-xs leading-relaxed text-ink-secondary">{sug.rationale}</p>
                </div>

                {sug.sourceEntryIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-ink-muted">Source:</span>
                    {sug.sourceEntryIds.map((entryId) => {
                      const source = state.entries.find((e) => e.id === entryId);
                      if (!source) return null;
                      return (
                        <button
                          key={entryId}
                          type="button"
                          onClick={() => openEntryDetail(entryId)}
                          className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-accent hover:underline cursor-pointer"
                        >
                          {source.title}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => approveSuggestion(sug.id)}
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    Approve & schedule
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => dismissSuggestion(sug.id)}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Dismiss
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Tabs: Active | History | Delivery Logs */}
      <section className="space-y-4">
        <div
          role="tablist"
          aria-label="Reminder views"
          className="inline-flex items-center rounded-lg border border-line bg-surface p-1"
        >
          {(
            [
              { id: 'active', label: `Active (${activeReminders.length})` },
              { id: 'history', label: `History (${historyReminders.length})` },
              { id: 'logs', label: `Delivery Logs (${state.reminderLogs.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeTab === tab.id
                  ? 'bg-surface-elevated text-ink ring-1 ring-line'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'active' && (
          <div className="space-y-3">
            {activeReminders.length === 0 ? (
              <div className="rounded-lg border border-line bg-surface px-5 py-10 text-center space-y-2">
                <p className="text-sm font-medium text-ink">No active reminders</p>
                <p className="text-xs text-ink-muted">
                  Schedule one-time or recurring reminders to stay ahead of commitments.
                </p>
              </div>
            ) : (
              activeReminders.map((rem) => {
                const linkedEntry = rem.entryId
                  ? state.entries.find((e) => e.id === rem.entryId)
                  : null;
                return (
                  <article
                    key={rem.id}
                    className="rounded-lg border border-line bg-surface p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-medium text-ink">{rem.title}</h3>
                          <Badge variant={rem.status === 'snoozed' ? 'warning' : 'neutral'}>
                            {rem.status === 'snoozed' ? 'Snoozed' : 'Scheduled'}
                          </Badge>
                          <Badge variant={rem.source === 'ai_approved' ? 'accent' : 'neutral'}>
                            {rem.source === 'ai_approved' ? 'AI Approved' : 'User'}
                          </Badge>
                          {rem.recurrenceRule && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] text-ink-secondary">
                              <Repeat className="size-3" aria-hidden="true" />
                              {formatRecurrenceLabel(rem.recurrenceRule)}
                            </span>
                          )}
                        </div>
                        {rem.description && (
                          <p className="text-xs text-ink-secondary">{rem.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                            <Clock className="size-3" aria-hidden="true" />
                            Next:{' '}
                            {formatShortDateInTimeZone(
                              rem.nextExecutionAt ?? rem.scheduledAt,
                              timeZone
                            )}{' '}
                            ·{' '}
                            {formatTimeInTimeZone(
                              rem.nextExecutionAt ?? rem.scheduledAt,
                              timeZone
                            )}
                          </span>
                          {linkedEntry && (
                            <button
                              type="button"
                              onClick={() => openEntryDetail(linkedEntry.id)}
                              className="text-[11px] font-medium text-accent hover:underline cursor-pointer"
                            >
                              Linked: {linkedEntry.title}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => completeReminder(rem.id, false)}
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        {rem.recurrenceRule ? 'Complete & schedule next' : 'Mark done'}
                      </Button>

                      {linkedEntry && linkedEntry.type === 'activity' && linkedEntry.status !== 'completed' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => completeReminder(rem.id, true)}
                        >
                          Done + complete activity
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => snoozeReminder(rem.id, 15)}
                      >
                        Snooze 15m
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => snoozeReminder(rem.id, 60)}
                      >
                        Snooze 1h
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => startEditingReminder(rem)}
                      >
                        <Edit3 className="size-3.5" aria-hidden="true" />
                        Edit / Reschedule
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => dismissReminder(rem.id)}
                      >
                        Dismiss
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete reminder ${rem.title}`}
                        onClick={() => deleteReminder(rem.id)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>

                    {editingReminderId === rem.id && (
                      <form
                        onSubmit={handleSaveReminderEdit}
                        className="mt-2 rounded-lg border border-line bg-canvas p-3.5 space-y-3"
                      >
                        <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                          Edit & Reschedule Reminder
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor={`edit-rem-title-${rem.id}`}>Title</Label>
                            <Input
                              id={`edit-rem-title-${rem.id}`}
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`edit-rem-when-${rem.id}`}>Scheduled time</Label>
                            <Input
                              id={`edit-rem-when-${rem.id}`}
                              type="datetime-local"
                              value={editScheduledLocal}
                              onChange={(e) => setEditScheduledLocal(e.target.value)}
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`edit-rem-rec-${rem.id}`}>Recurrence</Label>
                            <Select
                              id={`edit-rem-rec-${rem.id}`}
                              value={editRecurrence}
                              onChange={(e) =>
                                setEditRecurrence(e.target.value as RecurrenceFrequency)
                              }
                            >
                              <option value="none">One-time</option>
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                              <option value="monthly">Monthly</option>
                              <option value="custom">Custom interval (days)</option>
                            </Select>
                          </div>
                          {editRecurrence === 'custom' && (
                            <div className="space-y-1">
                              <Label htmlFor={`edit-rem-days-${rem.id}`}>Every (days)</Label>
                              <Input
                                id={`edit-rem-days-${rem.id}`}
                                type="number"
                                min={1}
                                max={365}
                                value={editCustomDays}
                                onChange={(e) =>
                                  setEditCustomDays(
                                    Math.max(1, Number.parseInt(e.target.value || '1', 10))
                                  )
                                }
                              />
                            </div>
                          )}
                          <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor={`edit-rem-desc-${rem.id}`}>Notes</Label>
                            <Input
                              id={`edit-rem-desc-${rem.id}`}
                              value={editDescription}
                              onChange={(e) => setEditDescription(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingReminderId(null)}
                          >
                            Cancel
                          </Button>
                          <Button type="submit" size="sm">
                            Save reminder
                          </Button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2.5">
            {historyReminders.length === 0 ? (
              <p className="rounded-lg border border-line bg-surface px-4 py-6 text-center text-xs text-ink-muted">
                Completed and dismissed reminders appear here.
              </p>
            ) : (
              historyReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-ink-secondary">{rem.title}</p>
                    <p className="font-mono text-[11px] text-ink-muted">
                      {formatShortDateInTimeZone(rem.scheduledAt, timeZone)} · {rem.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteReminder(rem.id)}
                    aria-label={`Delete reminder ${rem.title}`}
                    className="rounded p-1.5 text-ink-muted hover:text-status-danger cursor-pointer"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="rounded-lg border border-line bg-surface overflow-hidden">
            {state.reminderLogs.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-ink-muted">
                Delivery attempts are logged separately from reminder status once reminders execute.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {state.reminderLogs.map((log) => {
                  const outcomeLabel =
                    log.deliveryOutcome === 'provider_accepted'
                      ? 'push accepted'
                      : log.deliveryOutcome === 'expired_subscription'
                        ? 'expired sub'
                        : log.deliveryOutcome === 'permanent_failed'
                          ? 'failed'
                          : log.deliveryOutcome ?? log.deliveryStatus;
                  const isOk =
                    log.deliveryOutcome === 'delivered' ||
                    log.deliveryOutcome === 'provider_accepted' ||
                    (!log.deliveryOutcome && log.deliveryStatus === 'delivered');
                  return (
                    <li key={log.id} className="flex items-center justify-between px-4 py-3 text-xs">
                      <div>
                        <p className="font-medium text-ink">
                          Channel: <span className="font-mono">{log.channel}</span>
                        </p>
                        <p className="font-mono text-[11px] text-ink-muted">
                          Scheduled: {formatShortDateInTimeZone(log.scheduledFor, timeZone)} ·
                          Attempts: {log.attemptCount}
                        </p>
                      </div>
                      <Badge variant={isOk ? 'success' : 'warning'}>{outcomeLabel}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

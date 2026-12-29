'use client';

import * as React from 'react';
import {
  Bell,
  Check,
  Clock,
  Edit3,
  Lightbulb,
  Plus,
  Repeat,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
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
  const [formError, setFormError] = React.useState<string | null>(null);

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
    });

    setTitle('');
    setDescription('');
    setRecurrence('none');
    setLinkedEntryId('');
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

        <Button type="button" size="sm" onClick={() => setShowCreateForm((v) => !v)}>
          <Plus className="size-4" aria-hidden="true" />
          {showCreateForm ? 'Close form' : 'New reminder'}
        </Button>
      </header>

      {/* New Reminder Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateReminder}
          className="rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-ink">Schedule a reminder</h2>
          {formError && <Alert variant="error">{formError}</Alert>}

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

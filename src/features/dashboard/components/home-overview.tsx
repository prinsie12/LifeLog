'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  History,
  Layers,
  Plus,
} from 'lucide-react';
import { OneLineCaptureBar } from '@/components/capture/one-line-capture-bar';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { RescheduleDialog } from '@/components/timeline/reschedule-dialog';
import { TimelineEntryCard } from '@/components/timeline/timeline-entry-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  formatShortDateInTimeZone,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  getOnThisDayEntries,
  getUnfinishedPastActivities,
} from '@/lib/dates/timeline-dates';
import {
  formatDisplayDateInTimeZone,
  getGreetingForTimeZone,
} from '@/lib/dates/timezone';
import type { TimelineEntryItem } from '@/types/domain';

export function HomeOverview() {
  const {
    mode,
    state,
    openQuickCapture,
    openReflectionModal,
    openEntryDetail,
    toggleEntryComplete,
    rescheduleEntry,
    hideEntryFromOnThisDay,
    unhideEntryFromOnThisDay,
    loadOptInSampleData,
  } = useWorkspace();

  const [rescheduleTarget, setRescheduleTarget] = React.useState<TimelineEntryItem | null>(null);
  const [showHiddenOnThisDay, setShowHiddenOnThisDay] = React.useState(false);
  const [now] = React.useState(() => new Date());

  const timeZone = state.profile.timezone;
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const greeting = getGreetingForTimeZone(now, timeZone);
  const formattedDate = formatDisplayDateInTimeZone(now, timeZone);

  const activeEntries = state.entries.filter((entry) => !entry.archivedAt && !entry.isDraft);

  // 1. Today's Timeline
  const todayEntries = activeEntries
    .filter((entry) => getDateKeyInTimeZone(new Date(entry.startAt), timeZone) === todayKey)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  // 2. Today's Completion Summary (computed strictly from real today's activities)
  const todayActivities = todayEntries.filter((e) => e.type === 'activity');
  const todayCompletedCount = todayActivities.filter((e) => e.status === 'completed').length;
  const completionRatio =
    todayActivities.length > 0
      ? Math.round((todayCompletedCount / todayActivities.length) * 100)
      : null;

  // 3. Unfinished Past Activities (preserved on original scheduled dates)
  const unfinishedActivities = getUnfinishedPastActivities(state.entries, now, timeZone);

  // 4. Upcoming Reminders
  const upcomingReminders = state.reminders
    .filter((r) => r.status === 'scheduled' || r.status === 'snoozed')
    .sort(
      (a, b) =>
        new Date(a.nextExecutionAt ?? a.scheduledAt).getTime() -
        new Date(b.nextExecutionAt ?? b.scheduledAt).getTime()
    )
    .slice(0, 4);

  // 5. Recent Memories
  const recentMemories = activeEntries
    .filter((e) => e.type === 'memory' || e.type === 'reflection' || e.type === 'milestone')
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
    .slice(0, 4);

  // 6. On This Day (real historical month+day matches from earlier years)
  const onThisDayItems = getOnThisDayEntries(state.entries, now, timeZone);
  const hiddenOnThisDayItems = React.useMemo(
    () =>
      getOnThisDayEntries(
        state.entries.map((e) => ({ ...e, hiddenFromOnThisDay: false })),
        now,
        timeZone
      ).filter((item) =>
        state.entries.some((raw) => raw.id === item.entry.id && raw.hiddenFromOnThisDay)
      ),
    [state.entries, now, timeZone]
  );

  const isBrandNewWorkspace = state.entries.length === 0 && state.reminders.length === 0;

  return (
    <div className="space-y-8">
      {/* Greeting Header & Primary Actions */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/lifelog-mascot.png"
            alt="LIFELOG companion"
            className="h-14 w-auto shrink-0 object-contain select-none sm:h-16"
            draggable={false}
          />
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              01 — {formattedDate}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {greeting}, {state.profile.displayName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Badge variant="neutral" className="font-mono text-[11px]">
                {timeZone}
              </Badge>
              {completionRatio !== null && (
                <Badge variant="success">
                  Today: {todayCompletedCount}/{todayActivities.length} activities
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={openReflectionModal}>
            <BookOpen className="size-3.5" aria-hidden="true" />
            Daily reflection
          </Button>
          <Button type="button" size="sm" onClick={() => openQuickCapture()}>
            <Plus className="size-4" aria-hidden="true" />
            Quick Capture
          </Button>
        </div>
      </header>

      {/* Zero-style One-Line Intelligent Capture Bar */}
      <OneLineCaptureBar />

      {/* Clean Empty-State Welcome Banner for Brand New Workspaces */}
      {isBrandNewWorkspace && (
        <section className="rounded-xl border border-line bg-surface p-6 space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">
              Begin recording your living timeline
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
              Your dashboard populates exclusively from real entries you record — never synthetic
              statistics. Capture a thought, plan an activity for today, or load an opt-in sample
              archive to experience past, present, and future views immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              size="sm"
              onClick={() => openQuickCapture({ defaultType: 'memory' })}
            >
              <Plus className="size-4" aria-hidden="true" />
              Capture first memory
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openQuickCapture({ defaultType: 'activity' })}
            >
              Plan today&apos;s activity
            </Button>
            {mode === 'local-preview' && (
              <Button type="button" variant="secondary" size="sm" onClick={loadOptInSampleData}>
                <Layers className="size-3.5" aria-hidden="true" />
                Load sample timeline
              </Button>
            )}
          </div>
        </section>
      )}

      {/* Main Two-Column Overview */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Column (7 cols): Today's Timeline + Unfinished Activities */}
        <div className="space-y-8 lg:col-span-7">
          {/* Today's Timeline */}
          <section aria-labelledby="today-timeline-heading" className="space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <div className="flex items-center gap-2">
                <Clock3 className="size-3.5 text-ink-muted" aria-hidden="true" />
                <h2
                  id="today-timeline-heading"
                  className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
                >
                  02 — Today&apos;s Timeline
                </h2>
              </div>
              <Link
                href="/timeline"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                Open full timeline
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>

            {todayEntries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line-strong bg-surface/50 px-5 py-8 text-center space-y-2">
                <p className="text-sm font-medium text-ink">Nothing scheduled for today yet</p>
                <p className="text-xs text-ink-muted">
                  Add an activity, event, or quick memory to anchor today on your timeline.
                </p>
                <div className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openQuickCapture({ defaultType: 'activity' })}
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add to today
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {todayEntries.map((entry) => (
                  <TimelineEntryCard
                    key={entry.id}
                    entry={entry}
                    timeZone={timeZone}
                    horizon="present"
                    onOpen={openEntryDetail}
                    onToggleComplete={toggleEntryComplete}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Unfinished Activities (Original Dates Strictly Preserved) */}
          <section aria-labelledby="unfinished-heading" className="space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <div className="flex items-center gap-2">
                <CalendarClock className="size-3.5 text-ink-muted" aria-hidden="true" />
                <h2
                  id="unfinished-heading"
                  className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
                >
                  03 — Unfinished Activities
                </h2>
                {unfinishedActivities.length > 0 && (
                  <Badge variant="warning">{unfinishedActivities.length}</Badge>
                )}
              </div>
              <span className="text-[11px] text-ink-muted">Original dates preserved</span>
            </div>

            {unfinishedActivities.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-4 py-3.5 text-xs text-ink-secondary">
                <CheckCircle2 className="size-4 text-status-success shrink-0" aria-hidden="true" />
                <span>No unfinished activities carrying over from earlier dates.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {unfinishedActivities.map((entry) => (
                  <TimelineEntryCard
                    key={entry.id}
                    entry={entry}
                    timeZone={timeZone}
                    horizon="past"
                    compact
                    showDateLabel
                    onOpen={openEntryDetail}
                    onToggleComplete={toggleEntryComplete}
                    onRescheduleRequest={(target) => setRescheduleTarget(target)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column (5 cols): Completion Summary, Upcoming Reminders, On This Day, Recent Memories */}
        <div className="space-y-8 lg:col-span-5">
          {/* Today's Completion Summary */}
          <section
            aria-labelledby="completion-summary-heading"
            className="rounded-lg border border-line bg-surface p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 id="completion-summary-heading" className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Today&apos;s Completion
              </h2>
              <span className="font-mono text-xs font-medium text-ink">
                {todayActivities.length === 0
                  ? 'No activities'
                  : `${todayCompletedCount} of ${todayActivities.length}`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${completionRatio ?? 0}%` }}
              />
            </div>
            <p className="text-xs text-ink-muted">
              {todayActivities.length === 0
                ? 'Schedule activities for today to track completion progress.'
                : completionRatio === 100
                  ? 'Every planned activity for today is complete.'
                  : `${todayActivities.length - todayCompletedCount} remaining for today.`}
            </p>
          </section>

          {/* Upcoming Reminders */}
          <section aria-labelledby="upcoming-reminders-heading" className="space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <div className="flex items-center gap-2">
                <Bell className="size-3.5 text-ink-muted" aria-hidden="true" />
                <h2
                  id="upcoming-reminders-heading"
                  className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
                >
                  04 — Upcoming Reminders
                </h2>
              </div>
              <Link href="/pulse" className="text-xs font-medium text-accent hover:underline">
                Life Pulse
              </Link>
            </div>

            {upcomingReminders.length === 0 ? (
              <p className="rounded-lg border border-line bg-surface px-4 py-4 text-xs text-ink-muted">
                No upcoming reminders scheduled. Create one in Life Pulse or attach a reminder in
                Quick Capture.
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {upcomingReminders.map((rem) => (
                  <li key={rem.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-ink">{rem.title}</p>
                      <Badge variant={rem.source === 'ai_approved' ? 'accent' : 'neutral'}>
                        {rem.status === 'snoozed' ? 'Snoozed' : 'Scheduled'}
                      </Badge>
                    </div>
                    <p className="font-mono text-[11px] text-ink-muted">
                      {formatShortDateInTimeZone(
                        rem.nextExecutionAt ?? rem.scheduledAt,
                        timeZone
                      )}{' '}
                      · {formatTimeInTimeZone(rem.nextExecutionAt ?? rem.scheduledAt, timeZone)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* On This Day (Module F) */}
          <section aria-labelledby="on-this-day-heading" className="space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <div className="flex items-center gap-2">
                <History className="size-3.5 text-ink-muted" aria-hidden="true" />
                <h2
                  id="on-this-day-heading"
                  className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
                >
                  05 — On This Day
                </h2>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">Historical records</span>
            </div>

            {onThisDayItems.length === 0 ? (
              <p className="rounded-lg border border-line bg-surface px-4 py-4 text-xs text-ink-muted">
                No historical memories recorded on this calendar date in prior years yet. As your
                timeline grows, real memories from past years resurface here automatically.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {onThisDayItems.map(({ entry, yearsAgo }) => {
                  const originalDateKey = getDateKeyInTimeZone(new Date(entry.startAt), timeZone);
                  return (
                    <li
                      key={entry.id}
                      className="rounded-lg border border-line bg-surface p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="accent">
                          {yearsAgo === 1 ? '1 year ago' : `${yearsAgo} years ago`}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => hideEntryFromOnThisDay(entry.id)}
                          aria-label={`Hide "${entry.title}" from On This Day`}
                          className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                        >
                          <EyeOff className="size-3" aria-hidden="true" />
                          Hide
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEntryDetail(entry.id)}
                        className="block w-full text-left cursor-pointer"
                      >
                        <p className="text-sm font-medium text-ink hover:text-accent transition-colors">
                          {entry.title}
                        </p>
                        {entry.content && (
                          <p className="mt-1 text-xs text-ink-secondary line-clamp-2">
                            {entry.content}
                          </p>
                        )}
                      </button>
                      <div className="flex items-center gap-3 pt-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => openEntryDetail(entry.id)}
                          className="font-medium text-accent hover:underline cursor-pointer"
                        >
                          Open entry
                        </button>
                        <Link
                          href={`/timeline?date=${originalDateKey}`}
                          className="text-ink-muted hover:text-ink hover:underline"
                        >
                          Jump to {originalDateKey}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {hiddenOnThisDayItems.length > 0 && (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowHiddenOnThisDay((v) => !v)}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted hover:text-ink cursor-pointer"
                >
                  <Eye className="size-3" aria-hidden="true" />
                  {showHiddenOnThisDay
                    ? `Hide hidden (${hiddenOnThisDayItems.length})`
                    : `Show hidden (${hiddenOnThisDayItems.length})`}
                </button>

                {showHiddenOnThisDay && (
                  <ul className="space-y-2">
                    {hiddenOnThisDayItems.map(({ entry, yearsAgo }) => (
                      <li
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink-secondary">{entry.title}</p>
                          <p className="font-mono text-[10px] text-ink-muted">
                            {yearsAgo === 1 ? '1 year ago' : `${yearsAgo} years ago`}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => unhideEntryFromOnThisDay(entry.id)}
                        >
                          Restore
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          {/* Recent Memories */}
          <section aria-labelledby="recent-memories-heading" className="space-y-3">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <h2 id="recent-memories-heading" className="text-sm font-semibold text-ink">
                Recent Memories
              </h2>
              <Link href="/vault" className="text-xs font-medium text-accent hover:underline">
                Memory Vault
              </Link>
            </div>

            {recentMemories.length === 0 ? (
              <p className="rounded-lg border border-line bg-surface px-4 py-4 text-xs text-ink-muted">
                Saved memories, reflections, and milestones appear here for quick revisiting.
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {recentMemories.map((mem) => (
                  <li key={mem.id}>
                    <button
                      type="button"
                      onClick={() => openEntryDetail(mem.id)}
                      className="block w-full px-4 py-3 text-left hover:bg-surface-elevated transition-colors cursor-pointer"
                    >
                      <p className="truncate text-xs font-medium text-ink">{mem.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                        {formatShortDateInTimeZone(mem.startAt, timeZone)}
                        {mem.attachments.length > 0
                          ? ` · ${mem.attachments.length} attachment${mem.attachments.length > 1 ? 's' : ''}`
                          : ''}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <RescheduleDialog
        entry={rescheduleTarget}
        timeZone={timeZone}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={(entryId, newStartIso) => rescheduleEntry(entryId, newStartIso)}
      />
    </div>
  );
}

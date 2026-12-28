'use client';

import * as React from 'react';
import Link from 'next/link';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { RescheduleDialog } from '@/components/timeline/reschedule-dialog';
import { TimelineEntryCard } from '@/components/timeline/timeline-entry-card';
import { Button } from '@/components/ui/button';
import {
  buildMonthCalendarGrid,
  formatGroupDateHeading,
  getDateKeyInTimeZone,
  getDateKeyRangeForView,
  getTemporalHorizon,
  parseDateKeyToUtcNoon,
  shiftAnchorDateKey,
} from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';
import type { TimelineEntryItem } from '@/types/domain';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function CalendarView() {
  const {
    state,
    openQuickCapture,
    openEntryDetail,
    toggleEntryComplete,
    rescheduleEntry,
  } = useWorkspace();

  const timeZone = state.profile.timezone;
  const todayKey = getDateKeyInTimeZone(new Date(), timeZone);

  const [monthAnchorKey, setMonthAnchorKey] = React.useState(todayKey);
  const [selectedDateKey, setSelectedDateKey] = React.useState(todayKey);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<TimelineEntryItem | null>(null);

  const monthRange = getDateKeyRangeForView(monthAnchorKey, 'month');
  const gridCells = React.useMemo(
    () => buildMonthCalendarGrid(monthAnchorKey),
    [monthAnchorKey]
  );

  const entriesByDate = React.useMemo(() => {
    const map = new Map<string, TimelineEntryItem[]>();
    for (const entry of state.entries) {
      if (entry.archivedAt) continue;
      const key = getDateKeyInTimeZone(new Date(entry.startAt), timeZone);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [state.entries, timeZone]);

  const selectedDayEntries = React.useMemo(() => {
    const list = entriesByDate.get(selectedDateKey) ?? [];
    return [...list].sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
    );
  }, [entriesByDate, selectedDateKey]);

  const handleJumpToday = () => {
    setMonthAnchorKey(todayKey);
    setSelectedDateKey(todayKey);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarIcon className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              01 — Calendar
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {monthRange.label}
          </h1>
          <p className="text-sm text-ink-secondary">
            Monthly overview synchronized with your Living Timeline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Previous month"
            onClick={() => setMonthAnchorKey((k) => shiftAnchorDateKey(k, 'month', -1))}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleJumpToday}>
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Next month"
            onClick={() => setMonthAnchorKey((k) => shiftAnchorDateKey(k, 'month', 1))}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Month Grid */}
        <div className="lg:col-span-7 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line bg-canvas">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2 text-center font-mono text-[11px] font-medium text-ink-muted"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-line">
            {gridCells.map((cell) => {
              const items = entriesByDate.get(cell.dateKey) ?? [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex min-h-[76px] sm:min-h-[88px] flex-col items-start justify-between p-2 text-left transition-colors cursor-pointer',
                    cell.isCurrentMonth ? 'bg-surface' : 'bg-canvas/60 text-ink-muted',
                    isSelected && 'bg-accent-soft/60 ring-1 ring-inset ring-accent',
                    !isSelected && 'hover:bg-surface-elevated'
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs',
                      isToday
                        ? 'bg-accent font-semibold text-accent-foreground'
                        : cell.isCurrentMonth
                          ? 'text-ink'
                          : 'text-ink-muted'
                    )}
                  >
                    {cell.dayNumber}
                  </span>

                  {items.length > 0 && (
                    <div className="w-full space-y-1">
                      <div className="flex flex-wrap gap-1">
                        {items.slice(0, 4).map((entry) => (
                          <span
                            key={entry.id}
                            aria-hidden="true"
                            className={cn(
                              'h-1.5 w-1.5 rounded-full',
                              entry.status === 'completed'
                                ? 'bg-status-success'
                                : entry.type === 'milestone' || entry.type === 'event'
                                  ? 'bg-accent'
                                  : 'bg-ink-muted'
                            )}
                          />
                        ))}
                      </div>
                      <p className="hidden sm:block truncate text-[10px] text-ink-secondary">
                        {items.length === 1 ? items[0]?.title : `${items.length} entries`}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda (reusing TimelineEntryCard!) */}
        <section
          aria-labelledby="calendar-selected-day"
          className="lg:col-span-5 flex flex-col rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 id="calendar-selected-day" className="text-sm font-semibold text-ink">
                {formatGroupDateHeading(selectedDateKey, todayKey)}
              </h2>
              <p className="text-xs text-ink-muted">
                {selectedDayEntries.length}{' '}
                {selectedDayEntries.length === 1 ? 'entry' : 'entries'} recorded
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                href={`/timeline?date=${selectedDateKey}`}
                className="inline-flex h-8 items-center rounded-md border border-line bg-canvas px-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
              >
                Timeline
              </Link>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  openQuickCapture({
                    defaultDateIso: parseDateKeyToUtcNoon(selectedDateKey).toISOString(),
                    defaultType: 'activity',
                  })
                }
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add
              </Button>
            </div>
          </div>

          {selectedDayEntries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center space-y-2">
              <p className="text-sm font-medium text-ink">No entries on this date</p>
              <p className="max-w-xs text-xs text-ink-muted">
                Plan an activity, log an event, or record a memory anchored to this date.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayEntries.map((entry) => (
                <TimelineEntryCard
                  key={entry.id}
                  entry={entry}
                  timeZone={timeZone}
                  horizon={getTemporalHorizon(selectedDateKey, todayKey)}
                  compact
                  onOpen={openEntryDetail}
                  onToggleComplete={toggleEntryComplete}
                  onRescheduleRequest={(target) => setRescheduleTarget(target)}
                />
              ))}
            </div>
          )}
        </section>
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

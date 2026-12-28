import { describe, expect, it } from 'vitest';
import {
  buildMonthCalendarGrid,
  buildRecurrenceRule,
  calculateNextRecurrence,
  formatRecurrenceLabel,
  getDateKeyInTimeZone,
  getDateKeyRangeForView,
  getNextCompletionToggleStatus,
  getOnThisDayEntries,
  getTemporalHorizon,
  getUnfinishedPastActivities,
  shiftAnchorDateKey,
} from '@/lib/dates/timeline-dates';
import type { TimelineEntryItem } from '@/types/domain';

function makeEntry(overrides: Partial<TimelineEntryItem>): TimelineEntryItem {
  return {
    id: 'entry-1',
    type: 'memory',
    title: 'Sample entry',
    content: '',
    status: 'completed',
    startAt: '2026-12-27T10:00:00.000Z',
    endAt: null,
    timezone: 'UTC',
    isAllDay: false,
    isDraft: false,
    hiddenFromOnThisDay: false,
    collection: null,
    tags: [],
    attachments: [],
    archivedAt: null,
    createdAt: '2026-12-27T10:00:00.000Z',
    updatedAt: '2026-12-27T10:00:00.000Z',
    ...overrides,
  };
}

describe('Living Timeline date math, On This Day, and recurrence rules', () => {
  it('computes accurate day, week, month, and year date windows', () => {
    const day = getDateKeyRangeForView('2026-12-27', 'day');
    expect(day.startKey).toBe('2026-12-27');
    expect(day.endKey).toBe('2026-12-27');

    // 2026-12-27 is a Sunday -> Monday-start week runs 2026-12-21 to 2026-12-27
    const week = getDateKeyRangeForView('2026-12-27', 'week');
    expect(week.startKey).toBe('2026-12-21');
    expect(week.endKey).toBe('2026-12-27');

    const month = getDateKeyRangeForView('2026-02-14', 'month');
    expect(month.startKey).toBe('2026-02-01');
    expect(month.endKey).toBe('2026-02-28');

    const year = getDateKeyRangeForView('2026-06-15', 'year');
    expect(year.startKey).toBe('2026-01-01');
    expect(year.endKey).toBe('2026-12-31');
  });

  it('shifts anchor dates cleanly across views and builds 42-cell calendar grids', () => {
    expect(shiftAnchorDateKey('2026-12-27', 'day', 1)).toBe('2026-12-28');
    expect(shiftAnchorDateKey('2026-12-27', 'week', -1)).toBe('2026-12-20');
    expect(shiftAnchorDateKey('2026-12-15', 'month', 1)).toBe('2027-01-15');
    expect(shiftAnchorDateKey('2026-12-27', 'year', -1)).toBe('2025-12-27');

    const grid = buildMonthCalendarGrid('2026-12-27');
    expect(grid).toHaveLength(42);
    expect(grid.some((c) => c.dateKey === '2026-12-27' && c.isCurrentMonth)).toBe(true);
  });

  it('classifies temporal horizon accurately relative to today', () => {
    expect(getTemporalHorizon('2026-12-26', '2026-12-27')).toBe('past');
    expect(getTemporalHorizon('2026-12-27', '2026-12-27')).toBe('present');
    expect(getTemporalHorizon('2026-12-28', '2026-12-27')).toBe('future');
    expect(getDateKeyInTimeZone(new Date('2026-12-27T01:00:00.000Z'), 'America/New_York')).toBe(
      '2026-12-26'
    );
  });

  it('resurfaces real On This Day entries from prior years while respecting hidden/archived/draft flags', () => {
    const now = new Date('2026-12-27T12:00:00.000Z');
    const entries: TimelineEntryItem[] = [
      makeEntry({ id: 'same-year', startAt: '2026-12-27T09:00:00.000Z' }),
      makeEntry({ id: 'one-year-ago', startAt: '2025-12-27T15:00:00.000Z' }),
      makeEntry({ id: 'three-years-ago', startAt: '2023-12-27T08:00:00.000Z' }),
      makeEntry({
        id: 'hidden-one',
        startAt: '2024-12-27T10:00:00.000Z',
        hiddenFromOnThisDay: true,
      }),
      makeEntry({
        id: 'archived-one',
        startAt: '2022-12-27T10:00:00.000Z',
        archivedAt: '2026-01-01T00:00:00.000Z',
      }),
      makeEntry({ id: 'different-day', startAt: '2025-12-26T10:00:00.000Z' }),
    ];

    const resurfaced = getOnThisDayEntries(entries, now, 'UTC');
    expect(resurfaced.map((r) => ({ id: r.entry.id, yearsAgo: r.yearsAgo }))).toEqual([
      { id: 'one-year-ago', yearsAgo: 1 },
      { id: 'three-years-ago', yearsAgo: 3 },
    ]);
  });

  it('surfaces unfinished past activities without mutating their original dates', () => {
    const now = new Date('2026-12-27T12:00:00.000Z');
    const originalDate = '2026-12-25T14:00:00.000Z';
    const entries: TimelineEntryItem[] = [
      makeEntry({ id: 'unfinished', type: 'activity', status: 'planned', startAt: originalDate }),
      makeEntry({
        id: 'completed-past',
        type: 'activity',
        status: 'completed',
        startAt: '2026-12-24T10:00:00.000Z',
      }),
      makeEntry({
        id: 'today-planned',
        type: 'activity',
        status: 'planned',
        startAt: '2026-12-27T14:00:00.000Z',
      }),
      makeEntry({
        id: 'past-memory',
        type: 'memory',
        status: 'planned',
        startAt: '2026-12-24T10:00:00.000Z',
      }),
    ];

    const unfinished = getUnfinishedPastActivities(entries, now, 'UTC');
    expect(unfinished).toHaveLength(1);
    expect(unfinished[0]?.id).toBe('unfinished');
    expect(unfinished[0]?.startAt).toBe(originalDate);
  });

  it('toggles activity completion and calculates recurring reminder next occurrences', () => {
    expect(getNextCompletionToggleStatus('planned')).toBe('completed');
    expect(getNextCompletionToggleStatus('in_progress')).toBe('completed');
    expect(getNextCompletionToggleStatus('completed')).toBe('planned');

    const dailyRule = buildRecurrenceRule('daily');
    expect(dailyRule).toBe('FREQ=DAILY;INTERVAL=1');
    expect(formatRecurrenceLabel(dailyRule)).toBe('Daily');
    expect(calculateNextRecurrence('2026-12-27T09:00:00.000Z', dailyRule)).toBe(
      '2026-12-28T09:00:00.000Z'
    );

    const customRule = buildRecurrenceRule('custom', 4);
    expect(formatRecurrenceLabel(customRule)).toBe('Every 4 days');
    expect(calculateNextRecurrence('2026-12-27T09:00:00.000Z', customRule)).toBe(
      '2026-12-31T09:00:00.000Z'
    );

    expect(calculateNextRecurrence('2026-12-27T09:00:00.000Z', null)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import {
  adjustDateForQuietHours,
  buildRecurrenceRule,
  calculateNextRecurrence,
  getNextCompletionToggleStatus,
  matchesVaultDateFilter,
} from '@/lib/dates/timeline-dates';

describe('Memory Vault date range filter', () => {
  const refNow = new Date('2026-12-28T10:00:00.000Z');

  it('matches all entries when preset is "all"', () => {
    expect(matchesVaultDateFilter('2023-04-12T12:00:00.000Z', 'UTC', 'all', null, null, refNow)).toBe(
      true
    );
  });

  it('filters entries strictly within the current month in the user timezone', () => {
    expect(
      matchesVaultDateFilter('2026-12-01T08:00:00.000Z', 'UTC', 'month', null, null, refNow)
    ).toBe(true);
    expect(
      matchesVaultDateFilter('2026-11-30T23:59:00.000Z', 'UTC', 'month', null, null, refNow)
    ).toBe(false);
  });

  it('filters entries strictly within the current year', () => {
    expect(
      matchesVaultDateFilter('2026-01-15T12:00:00.000Z', 'UTC', 'year', null, null, refNow)
    ).toBe(true);
    expect(
      matchesVaultDateFilter('2025-12-31T23:00:00.000Z', 'UTC', 'year', null, null, refNow)
    ).toBe(false);
  });

  it('applies inclusive custom date range bounds', () => {
    expect(
      matchesVaultDateFilter(
        '2026-06-15T12:00:00.000Z',
        'UTC',
        'custom',
        '2026-06-01',
        '2026-06-30',
        refNow
      )
    ).toBe(true);
    expect(
      matchesVaultDateFilter(
        '2026-07-01T00:01:00.000Z',
        'UTC',
        'custom',
        '2026-06-01',
        '2026-06-30',
        refNow
      )
    ).toBe(false);
    expect(
      matchesVaultDateFilter(
        '2026-05-31T23:59:00.000Z',
        'UTC',
        'custom',
        '2026-06-01',
        '2026-06-30',
        refNow
      )
    ).toBe(false);
  });
});

describe('Quiet hours reminder deferral', () => {
  it('leaves schedules untouched when quiet hours are disabled', () => {
    const late = new Date(2026, 11, 28, 23, 30, 0);
    const result = adjustDateForQuietHours(late, false, '22:00', '07:00');
    expect(result.deferred).toBe(false);
    expect(result.scheduledDate.getTime()).toBe(late.getTime());
  });

  it('defers late evening reminders across midnight to next morning quiet end', () => {
    const late = new Date(2026, 11, 28, 23, 15, 0);
    const result = adjustDateForQuietHours(late, true, '22:00', '07:00');
    expect(result.deferred).toBe(true);
    expect(result.scheduledDate.getDate()).toBe(29);
    expect(result.scheduledDate.getHours()).toBe(7);
    expect(result.scheduledDate.getMinutes()).toBe(0);
  });

  it('defers early morning reminders to same-day quiet end', () => {
    const early = new Date(2026, 11, 28, 5, 45, 0);
    const result = adjustDateForQuietHours(early, true, '22:00', '07:00');
    expect(result.deferred).toBe(true);
    expect(result.scheduledDate.getDate()).toBe(28);
    expect(result.scheduledDate.getHours()).toBe(7);
    expect(result.scheduledDate.getMinutes()).toBe(0);
  });

  it('allows daytime reminders outside overnight quiet window', () => {
    const noon = new Date(2026, 11, 28, 12, 0, 0);
    const result = adjustDateForQuietHours(noon, true, '22:00', '07:00');
    expect(result.deferred).toBe(false);
    expect(result.scheduledDate.getTime()).toBe(noon.getTime());
  });
});

describe('Custom recurrence and status transitions', () => {
  it('builds and advances custom N-day recurrence rules accurately', () => {
    const rule = buildRecurrenceRule('custom', 5);
    expect(rule).toBe('FREQ=DAILY;INTERVAL=5');
    const next = calculateNextRecurrence('2026-12-10T09:00:00.000Z', rule);
    expect(next).toBe('2026-12-15T09:00:00.000Z');
  });

  it('toggles completion status cleanly between completed and planned', () => {
    expect(getNextCompletionToggleStatus('planned')).toBe('completed');
    expect(getNextCompletionToggleStatus('in_progress')).toBe('completed');
    expect(getNextCompletionToggleStatus('completed')).toBe('planned');
  });
});

import { describe, expect, it } from 'vitest';
import { computeLifeInsights } from '@/features/insights/analytics';
import { getDateKeyInTimeZone, getOnThisDayEntries } from '@/lib/dates/timeline-dates';
import type { TimelineEntryItem } from '@/types/domain';
import { computeMobileInsights } from '../../../mobile/src/lib/analytics';
import {
  getDateKey as getMobileDateKey,
  getOnThisDayItems as getMobileOnThisDayItems,
} from '../../../mobile/src/lib/dates';
import type { TimelineEntryItem as MobileEntry } from '../../../mobile/src/types/domain';

function makeEntry(overrides: Partial<TimelineEntryItem>): TimelineEntryItem {
  return {
    id: overrides.id ?? 'entry-1',
    type: overrides.type ?? 'activity',
    title: overrides.title ?? 'Sample entry',
    content: overrides.content ?? 'Body',
    status: overrides.status ?? 'planned',
    startAt: overrides.startAt ?? '2026-12-28T10:00:00.000Z',
    endAt: null,
    timezone: 'UTC',
    isAllDay: false,
    isDraft: overrides.isDraft ?? false,
    hiddenFromOnThisDay: overrides.hiddenFromOnThisDay ?? false,
    collection: null,
    tags: [],
    attachments: [],
    archivedAt: overrides.archivedAt ?? null,
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T10:00:00.000Z',
  };
}

describe('QA Regression: Web & Mobile Analytics Mathematical Parity + Timezone Consistency (BUG-008)', () => {
  const refNow = new Date('2026-12-29T02:00:00.000Z'); // Dec 28 21:00 in America/New_York, Dec 29 10:00 in Asia/Manila

  it('produces identical date keys and On This Day matches across Web and Mobile for custom IANA timezones', () => {
    const nyWeb = getDateKeyInTimeZone(refNow, 'America/New_York');
    const nyMob = getMobileDateKey(refNow, 'America/New_York');
    expect(nyWeb).toBe('2026-12-28');
    expect(nyMob).toBe('2026-12-28');

    const mnlWeb = getDateKeyInTimeZone(refNow, 'Asia/Manila');
    const mnlMob = getMobileDateKey(refNow, 'Asia/Manila');
    expect(mnlWeb).toBe('2026-12-29');
    expect(mnlMob).toBe('2026-12-29');

    // Entry at 2025-12-29T01:30:00Z is Dec 28 in America/New_York (matches Dec 28 in NY!)
    // and Dec 29 in Asia/Manila (matches Dec 29 in Manila!)
    const historicalEntry = makeEntry({
      id: 'hist-1',
      type: 'memory',
      title: 'Midnight boundary memory',
      startAt: '2025-12-29T01:30:00.000Z',
      status: 'completed',
    });

    const webOtdNy = getOnThisDayEntries([historicalEntry], refNow, 'America/New_York');
    const mobOtdNy = getMobileOnThisDayItems(
      [historicalEntry as unknown as MobileEntry],
      refNow,
      'America/New_York'
    );
    expect(webOtdNy).toHaveLength(1);
    expect(mobOtdNy).toHaveLength(1);
    expect(webOtdNy[0]?.yearsAgo).toBe(1);
    expect(mobOtdNy[0]?.yearsAgo).toBe(1);

    const webOtdMnl = getOnThisDayEntries([historicalEntry], refNow, 'Asia/Manila');
    const mobOtdMnl = getMobileOnThisDayItems(
      [historicalEntry as unknown as MobileEntry],
      refNow,
      'Asia/Manila'
    );
    expect(webOtdMnl).toHaveLength(1);
    expect(mobOtdMnl).toHaveLength(1);
  });

  it('computes identical deterministic insights metrics on Web and Mobile with controlled data', () => {
    const dataset: TimelineEntryItem[] = [
      makeEntry({ id: 'a1', type: 'activity', status: 'completed', startAt: '2026-12-28T14:00:00.000Z' }),
      makeEntry({ id: 'a2', type: 'activity', status: 'completed', startAt: '2026-12-27T14:00:00.000Z' }),
      makeEntry({ id: 'a3', type: 'activity', status: 'planned', startAt: '2026-12-26T14:00:00.000Z' }),
      makeEntry({ id: 'm1', type: 'memory', status: 'completed', startAt: '2026-12-25T14:00:00.000Z' }),
      makeEntry({ id: 'r1', type: 'reflection', status: 'completed', startAt: '2026-12-28T20:00:00.000Z' }),
      makeEntry({ id: 'ms1', type: 'milestone', status: 'completed', startAt: '2026-12-10T14:00:00.000Z' }),
      // Excluded: draft & archived
      makeEntry({ id: 'draft1', type: 'activity', status: 'planned', isDraft: true, startAt: '2026-12-28T12:00:00.000Z' }),
      makeEntry({ id: 'arch1', type: 'memory', status: 'archived', archivedAt: '2026-12-28T12:00:00.000Z', startAt: '2026-12-28T12:00:00.000Z' }),
    ];

    const tz = 'America/New_York';
    const webWeek = computeLifeInsights(dataset, 'week', refNow, tz);
    const mobWeek = computeMobileInsights(dataset as unknown as MobileEntry[], 'week', refNow, tz);

    expect(webWeek.totalEntries).toBe(5);
    expect(mobWeek.totalEntries).toBe(5);
    expect(webWeek.activitiesCompleted).toBe(2);
    expect(mobWeek.activitiesCompleted).toBe(2);
    expect(webWeek.activitiesTotal).toBe(3);
    expect(mobWeek.activitiesTotal).toBe(3);
    expect(webWeek.activityCompletionRate).toBe(67);
    expect(mobWeek.completionRate).toBe(67);
    expect(webWeek.memoriesCaptured).toBe(1);
    expect(mobWeek.memoriesCount).toBe(1);
    expect(webWeek.reflectionsCount).toBe(1);
    expect(mobWeek.reflectionsCount).toBe(1);

    const webMonth = computeLifeInsights(dataset, 'month', refNow, tz);
    const mobMonth = computeMobileInsights(dataset as unknown as MobileEntry[], 'month', refNow, tz);
    expect(webMonth.totalEntries).toBe(6);
    expect(mobMonth.totalEntries).toBe(6);
    expect(webMonth.milestonesCount).toBe(1);
    expect(mobMonth.milestonesCount).toBe(1);

    // Empty dataset check (no NaN, null rate)
    const emptyWeb = computeLifeInsights([], 'week', refNow, tz);
    const emptyMob = computeMobileInsights([], 'week', refNow, tz);
    expect(emptyWeb.activityCompletionRate).toBeNull();
    expect(emptyMob.completionRate).toBeNull();
    expect(emptyWeb.totalEntries).toBe(0);
    expect(emptyMob.totalEntries).toBe(0);
  });
});

import { getDateKeyInTimeZone, addDaysToDateKey } from '@/lib/dates/timeline-dates';
import type { TimelineEntryItem, TimelineEntryType } from '@/types/domain';

export type InsightsWindow = 'week' | 'month' | 'all';

export interface ComputedInsights {
  window: InsightsWindow;
  totalEntries: number;
  activitiesTotal: number;
  activitiesCompleted: number;
  activityCompletionRate: number | null;
  memoriesCaptured: number;
  reflectionsCount: number;
  milestonesCount: number;
  typeCounts: Record<TimelineEntryType, number>;
  dailyCadence: Array<{ dateKey: string; label: string; count: number }>;
  citedEntries: TimelineEntryItem[];
}

export function computeLifeInsights(
  entries: readonly TimelineEntryItem[],
  window: InsightsWindow,
  now: Date,
  timeZone: string
): ComputedInsights {
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  const startKey =
    window === 'week'
      ? addDaysToDateKey(todayKey, -6)
      : window === 'month'
        ? addDaysToDateKey(todayKey, -29)
        : '0000-01-01';

  const active = entries.filter((entry) => !entry.archivedAt && !entry.isDraft);
  const inWindow = active.filter((entry) => {
    const key = getDateKeyInTimeZone(new Date(entry.startAt), timeZone);
    return key >= startKey && key <= todayKey;
  });

  const typeCounts: Record<TimelineEntryType, number> = {
    memory: 0,
    activity: 0,
    event: 0,
    goal: 0,
    reflection: 0,
    milestone: 0,
  };

  let activitiesCompleted = 0;
  for (const entry of inWindow) {
    typeCounts[entry.type] += 1;
    if (entry.type === 'activity' && entry.status === 'completed') {
      activitiesCompleted += 1;
    }
  }

  const activitiesTotal = typeCounts.activity;
  const activityCompletionRate =
    activitiesTotal > 0 ? Math.round((activitiesCompleted / activitiesTotal) * 100) : null;

  // 7-day cadence ending today
  const dailyCadence: Array<{ dateKey: string; label: string; count: number }> = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const key = addDaysToDateKey(todayKey, offset);
    const count = active.filter(
      (entry) => getDateKeyInTimeZone(new Date(entry.startAt), timeZone) === key
    ).length;
    const [y, m, d] = key.split('-').map(Number);
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
    }).format(new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12)));
    dailyCadence.push({ dateKey: key, label, count });
  }

  const citedEntries = [...inWindow]
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
    .slice(0, 5);

  return {
    window,
    totalEntries: inWindow.length,
    activitiesTotal,
    activitiesCompleted,
    activityCompletionRate,
    memoriesCaptured: typeCounts.memory,
    reflectionsCount: typeCounts.reflection,
    milestonesCount: typeCounts.milestone,
    typeCounts,
    dailyCadence,
    citedEntries,
  };
}

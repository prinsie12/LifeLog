import { addDaysToKey, getDateKey, parseDateKey } from './dates';
import type { TimelineEntryItem, TimelineEntryType } from '../types/domain';

export type InsightsWindow = 'week' | 'month' | 'all';

export interface MobileInsights {
  totalEntries: number;
  activitiesTotal: number;
  activitiesCompleted: number;
  completionRate: number | null;
  memoriesCount: number;
  reflectionsCount: number;
  milestonesCount: number;
  typeCounts: Record<TimelineEntryType, number>;
  cadence: Array<{ dateKey: string; label: string; count: number }>;
  citedEntries: TimelineEntryItem[];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function computeMobileInsights(
  entries: readonly TimelineEntryItem[],
  windowMode: InsightsWindow,
  now: Date,
  timeZone?: string
): MobileInsights {
  const todayKey = getDateKey(now, timeZone);
  const startKey =
    windowMode === 'week'
      ? addDaysToKey(todayKey, -6)
      : windowMode === 'month'
        ? addDaysToKey(todayKey, -29)
        : '0000-01-01';

  const active = entries.filter((e) => !e.archivedAt && !e.isDraft);
  const inWindow = active.filter((e) => {
    const key = getDateKey(new Date(e.startAt), timeZone);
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
  const completionRate =
    activitiesTotal > 0 ? Math.round((activitiesCompleted / activitiesTotal) * 100) : null;

  const cadence = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToKey(todayKey, i - 6);
    const count = active.filter((e) => getDateKey(new Date(e.startAt), timeZone) === key).length;
    return {
      dateKey: key,
      label: WEEKDAYS[parseDateKey(key).getDay()] ?? '',
      count,
    };
  });

  const citedEntries = [...inWindow]
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
    .slice(0, 5);

  return {
    totalEntries: inWindow.length,
    activitiesTotal,
    activitiesCompleted,
    completionRate,
    memoriesCount: typeCounts.memory,
    reflectionsCount: typeCounts.reflection,
    milestonesCount: typeCounts.milestone,
    typeCounts,
    cadence,
    citedEntries,
  };
}

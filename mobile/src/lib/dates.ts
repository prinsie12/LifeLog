import type {
  RecurrenceFrequency,
  TimelineEntryItem,
  TimelineViewMode,
} from '../types/domain';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function safeTimeZone(timeZone?: string): string | undefined {
  if (!timeZone || !timeZone.trim()) return undefined;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date(0));
    return timeZone;
  } catch {
    return undefined;
  }
}

export function getDateKey(date: Date, timeZone?: string): string {
  const tz = safeTimeZone(timeZone);
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback to device local time below
    }
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function addDaysToKey(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export function getGreeting(date: Date, timeZone?: string): string {
  const tz = safeTimeZone(timeZone);
  let h = date.getHours();
  if (tz) {
    try {
      const hourPart = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(date)
        .find((p) => p.type === 'hour')?.value;
      if (hourPart !== undefined) h = Number(hourPart);
    } catch {
      // fallback
    }
  }
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatFullDate(date: Date, timeZone?: string): string {
  const tz = safeTimeZone(timeZone);
  if (tz) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(date);
    } catch {
      // fallback
    }
  }
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return `${weekdays[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatShortDate(isoString: string, timeZone?: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const tz = safeTimeZone(timeZone);
  if (tz) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(d);
    } catch {
      // fallback
    }
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatTime(isoString: string, timeZone?: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const tz = safeTimeZone(timeZone);
  if (tz) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    } catch {
      // fallback
    }
  }
  const rawHour = d.getHours();
  const suffix = rawHour >= 12 ? 'PM' : 'AM';
  const hour12 = rawHour % 12 || 12;
  return `${hour12}:${pad2(d.getMinutes())} ${suffix}`;
}

export function formatGroupHeading(dateKey: string, todayKey: string): string {
  const d = parseDateKey(dateKey);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const base = `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;

  if (dateKey === todayKey) return `Today · ${base}`;
  if (dateKey === addDaysToKey(todayKey, -1)) return `Yesterday · ${base}`;
  if (dateKey === addDaysToKey(todayKey, 1)) return `Tomorrow · ${base}`;
  return base;
}

export function getHorizon(dateKey: string, todayKey: string): 'past' | 'present' | 'future' {
  if (dateKey < todayKey) return 'past';
  if (dateKey > todayKey) return 'future';
  return 'present';
}

export function shiftAnchorKey(
  anchorKey: string,
  viewMode: Exclude<TimelineViewMode, 'all'>,
  dir: -1 | 1
): string {
  const d = parseDateKey(anchorKey);
  if (viewMode === 'day') d.setDate(d.getDate() + dir);
  else if (viewMode === 'week') d.setDate(d.getDate() + dir * 7);
  else if (viewMode === 'month') d.setMonth(d.getMonth() + dir);
  else d.setFullYear(d.getFullYear() + dir);
  return getDateKey(d);
}

export function getRangeForView(
  anchorKey: string,
  viewMode: TimelineViewMode
): { startKey: string; endKey: string; label: string } {
  if (viewMode === 'all') {
    return { startKey: '0000-01-01', endKey: '9999-12-31', label: 'Past · Present · Future' };
  }
  const d = parseDateKey(anchorKey);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fullMonths = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  if (viewMode === 'day') {
    return {
      startKey: anchorKey,
      endKey: anchorKey,
      label: `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`,
    };
  }

  if (viewMode === 'week') {
    const dow = d.getDay();
    const offset = dow === 0 ? -6 : 1 - dow;
    const startKey = addDaysToKey(anchorKey, offset);
    const endKey = addDaysToKey(startKey, 6);
    const s = parseDateKey(startKey);
    const e = parseDateKey(endKey);
    return {
      startKey,
      endKey,
      label: `${months[s.getMonth()]} ${s.getDate()} – ${months[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`,
    };
  }

  if (viewMode === 'month') {
    const year = d.getFullYear();
    const month = d.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    return {
      startKey: `${year}-${pad2(month + 1)}-01`,
      endKey: `${year}-${pad2(month + 1)}-${pad2(lastDay)}`,
      label: `${fullMonths[month]} ${year}`,
    };
  }

  return {
    startKey: `${d.getFullYear()}-01-01`,
    endKey: `${d.getFullYear()}-12-31`,
    label: String(d.getFullYear()),
  };
}

export function getOnThisDayItems(
  entries: readonly TimelineEntryItem[],
  now: Date,
  timeZone?: string
): Array<{ entry: TimelineEntryItem; yearsAgo: number }> {
  const todayKey = getDateKey(now, timeZone);
  const [targetYearStr, targetMonthStr, targetDayStr] = todayKey.split('-');
  const targetYear = Number(targetYearStr);
  const targetMonthDay = `${targetMonthStr}-${targetDayStr}`;

  return entries
    .filter((e) => !e.archivedAt && !e.isDraft && !e.hiddenFromOnThisDay)
    .map((entry) => {
      const entryKey = getDateKey(new Date(entry.startAt), timeZone);
      const [entryYearStr, entryMonthStr, entryDayStr] = entryKey.split('-');
      return {
        entry,
        yearsAgo: targetYear - Number(entryYearStr),
        sameMonthDay: `${entryMonthStr}-${entryDayStr}` === targetMonthDay,
      };
    })
    .filter((item) => item.sameMonthDay && item.yearsAgo >= 1)
    .sort((a, b) => a.yearsAgo - b.yearsAgo)
    .map(({ entry, yearsAgo }) => ({ entry, yearsAgo }));
}

export function getUnfinishedActivities(
  entries: readonly TimelineEntryItem[],
  todayKey: string,
  timeZone?: string
): TimelineEntryItem[] {
  return entries
    .filter((entry) => {
      if (entry.archivedAt || entry.isDraft || entry.type !== 'activity') return false;
      if (entry.status !== 'planned' && entry.status !== 'in_progress') return false;
      return getDateKey(new Date(entry.startAt), timeZone) < todayKey;
    })
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());
}

export function buildCalendarGrid(anchorKey: string): Array<{
  dateKey: string;
  dayNumber: number;
  isCurrentMonth: boolean;
}> {
  const d = parseDateKey(anchorKey);
  const year = d.getFullYear();
  const month = d.getMonth();
  const firstKey = `${year}-${pad2(month + 1)}-01`;
  const first = parseDateKey(firstKey);
  const dow = first.getDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  const startKey = addDaysToKey(firstKey, offset);

  return Array.from({ length: 42 }, (_, idx) => {
    const key = addDaysToKey(startKey, idx);
    const cell = parseDateKey(key);
    return {
      dateKey: key,
      dayNumber: cell.getDate(),
      isCurrentMonth: cell.getMonth() === month,
    };
  });
}

export function buildRecurrenceRule(
  frequency: RecurrenceFrequency,
  customIntervalDays = 3
): string | null {
  if (frequency === 'none') return null;
  if (frequency === 'daily') return 'FREQ=DAILY;INTERVAL=1';
  if (frequency === 'weekly') return 'FREQ=WEEKLY;INTERVAL=1';
  if (frequency === 'monthly') return 'FREQ=MONTHLY;INTERVAL=1';
  const safeDays = Math.max(1, Math.min(365, Math.round(customIntervalDays || 3)));
  return `FREQ=DAILY;INTERVAL=${safeDays}`;
}

export function calculateNextOccurrence(fromIso: string, rule: string | null): string | null {
  if (!rule) return null;
  const base = new Date(fromIso);
  if (Number.isNaN(base.getTime())) return null;
  const upper = rule.toUpperCase();
  const interval = Math.max(
    1,
    Math.min(365, Number.parseInt(upper.match(/INTERVAL=(\d+)/)?.[1] ?? '1', 10))
  );

  const next = new Date(base.getTime());
  if (upper.includes('FREQ=DAILY')) {
    next.setDate(next.getDate() + interval);
    return next.toISOString();
  }
  if (upper.includes('FREQ=WEEKLY')) {
    next.setDate(next.getDate() + interval * 7);
    return next.toISOString();
  }
  if (upper.includes('FREQ=MONTHLY') || upper.includes('FREQ=YEARLY')) {
    const monthsToAdd = upper.includes('FREQ=YEARLY') ? interval * 12 : interval;
    const targetMonthIndex = base.getMonth() + monthsToAdd;
    const targetYear = base.getFullYear() + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const maxDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
    const clampedDay = Math.min(base.getDate(), maxDay);
    next.setFullYear(targetYear, normalizedMonth, clampedDay);
    return next.toISOString();
  }
  return null;
}

export function formatRecurrence(rule: string | null): string {
  if (!rule) return 'One-time';
  if (rule.includes('FREQ=DAILY')) {
    const n = Number.parseInt(rule.match(/INTERVAL=(\d+)/)?.[1] ?? '1', 10);
    return n === 1 ? 'Daily' : `Every ${n}d`;
  }
  if (rule.includes('FREQ=WEEKLY')) return 'Weekly';
  if (rule.includes('FREQ=MONTHLY')) return 'Monthly';
  return 'Custom';
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${pad2(secs)}`;
}

export function parseHHMM(value: string, fallbackHour: number, fallbackMinute = 0): {
  hours: number;
  minutes: number;
} {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hours: fallbackHour, minutes: fallbackMinute };
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return { hours: h, minutes: m };
}

export function formatHHMM(hours: number, minutes: number): string {
  return `${pad2(Math.max(0, Math.min(23, hours)))}:${pad2(Math.max(0, Math.min(59, minutes)))}`;
}

export function isWithinQuietHours(date: Date, startHHMM: string, endHHMM: string): boolean {
  const start = parseHHMM(startHHMM, 22, 0);
  const end = parseHHMM(endHHMM, 7, 0);
  const currentMins = date.getHours() * 60 + date.getMinutes();
  const startMins = start.hours * 60 + start.minutes;
  const endMins = end.hours * 60 + end.minutes;

  if (startMins === endMins) return false;
  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Overnight quiet window (e.g. 22:00 -> 07:00)
  return currentMins >= startMins || currentMins < endMins;
}

export function adjustForQuietHours(
  targetDate: Date,
  quietHoursEnabled: boolean,
  startHHMM: string,
  endHHMM: string
): { scheduledDate: Date; deferred: boolean } {
  if (!quietHoursEnabled || !isWithinQuietHours(targetDate, startHHMM, endHHMM)) {
    return { scheduledDate: targetDate, deferred: false };
  }

  const start = parseHHMM(startHHMM, 22, 0);
  const end = parseHHMM(endHHMM, 7, 0);
  const adjusted = new Date(targetDate.getTime());
  const currentMins = targetDate.getHours() * 60 + targetDate.getMinutes();
  const startMins = start.hours * 60 + start.minutes;
  const endMins = end.hours * 60 + end.minutes;

  if (startMins > endMins && currentMins >= startMins) {
    // Late evening before midnight: defer to tomorrow morning at quiet end
    adjusted.setDate(adjusted.getDate() + 1);
  }
  adjusted.setHours(end.hours, end.minutes, 0, 0);
  return { scheduledDate: adjusted, deferred: true };
}

export type VaultDatePreset = 'all' | 'month' | 'year' | 'custom';

export function matchesVaultDateRange(
  entryIso: string,
  preset: VaultDatePreset,
  customStartKey: string | null,
  customEndKey: string | null,
  now = new Date(),
  timeZone?: string
): boolean {
  if (preset === 'all') return true;
  const entryKey = getDateKey(new Date(entryIso), timeZone);
  const nowKey = getDateKey(now, timeZone);
  if (preset === 'month') {
    return entryKey.slice(0, 7) === nowKey.slice(0, 7);
  }
  if (preset === 'year') {
    return entryKey.slice(0, 4) === nowKey.slice(0, 4);
  }
  if (customStartKey && entryKey < customStartKey) return false;
  if (customEndKey && entryKey > customEndKey) return false;
  return true;
}

import { resolveSafeTimeZone } from '@/lib/dates/timezone';
import type {
  RecurrenceFrequency,
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineViewMode,
} from '@/types/domain';

export interface LocalDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  weekday: number; // 0 (Sun) - 6 (Sat)
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getDatePartsInTimeZone(date: Date, timeZone: string): LocalDateParts {
  const safeTz = resolveSafeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(date);

  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '0';

  return {
    year: Number.parseInt(lookup('year'), 10),
    month: Number.parseInt(lookup('month'), 10),
    day: Number.parseInt(lookup('day'), 10),
    hour: Number.parseInt(lookup('hour'), 10) % 24,
    minute: Number.parseInt(lookup('minute'), 10),
    weekday: WEEKDAY_MAP[lookup('weekday')] ?? 0,
  };
}

/**
 * Returns canonical local date key "YYYY-MM-DD" in the given IANA timezone.
 */
export function getDateKeyInTimeZone(date: Date, timeZone: string): string {
  const p = getDatePartsInTimeZone(date, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function formatTimeInTimeZone(isoString: string, timeZone: string): string {
  const safeTz = resolveSafeTimeZone(timeZone);
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDateInTimeZone(isoString: string, timeZone: string): string {
  const safeTz = resolveSafeTimeZone(timeZone);
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatGroupDateHeading(dateKey: string, todayKey: string): string {
  const [yearStr, monthStr, dayStr] = dateKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));

  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);

  if (dateKey === todayKey) {
    return `Today · ${formatted}`;
  }

  const todayDate = parseDateKeyToUtcNoon(todayKey);
  const diffDays = Math.round((date.getTime() - todayDate.getTime()) / 86_400_000);
  if (diffDays === -1) return `Yesterday · ${formatted}`;
  if (diffDays === 1) return `Tomorrow · ${formatted}`;
  return formatted;
}

export function parseDateKeyToUtcNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKeyToUtcNoon(dateKey);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function shiftAnchorDateKey(
  anchorDateKey: string,
  viewMode: TimelineViewMode,
  direction: -1 | 1
): string {
  const dt = parseDateKeyToUtcNoon(anchorDateKey);
  if (viewMode === 'day') {
    dt.setUTCDate(dt.getUTCDate() + direction);
  } else if (viewMode === 'week') {
    dt.setUTCDate(dt.getUTCDate() + direction * 7);
  } else if (viewMode === 'month') {
    dt.setUTCMonth(dt.getUTCMonth() + direction);
  } else {
    dt.setUTCFullYear(dt.getUTCFullYear() + direction);
  }
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Computes inclusive [startKey, endKey] ("YYYY-MM-DD") window for a TimelineViewMode.
 */
export function getDateKeyRangeForView(
  anchorDateKey: string,
  viewMode: TimelineViewMode
): { startKey: string; endKey: string; label: string } {
  const dt = parseDateKeyToUtcNoon(anchorDateKey);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth(); // 0-based

  if (viewMode === 'day') {
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(dt);
    return { startKey: anchorDateKey, endKey: anchorDateKey, label };
  }

  if (viewMode === 'week') {
    // Monday-start week
    const dayOfWeek = dt.getUTCDay(); // 0=Sun..6=Sat
    const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const startKey = addDaysToDateKey(anchorDateKey, offsetToMonday);
    const endKey = addDaysToDateKey(startKey, 6);
    const startDt = parseDateKeyToUtcNoon(startKey);
    const endDt = parseDateKeyToUtcNoon(endKey);
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
    });
    const label = `${fmt.format(startDt)} – ${fmt.format(endDt)}, ${endDt.getUTCFullYear()}`;
    return { startKey, endKey, label };
  }

  if (viewMode === 'month') {
    const first = new Date(Date.UTC(year, month, 1, 12, 0, 0));
    const last = new Date(Date.UTC(year, month + 1, 0, 12, 0, 0));
    const startKey = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const endKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(last.getUTCDate()).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }).format(first);
    return { startKey, endKey, label };
  }

  return {
    startKey: `${year}-01-01`,
    endKey: `${year}-12-31`,
    label: String(year),
  };
}

/**
 * Classifies a timeline entry's temporal horizon relative to today in the user's timezone.
 */
export function getTemporalHorizon(
  entryDateKey: string,
  todayKey: string
): 'past' | 'present' | 'future' {
  if (entryDateKey < todayKey) return 'past';
  if (entryDateKey > todayKey) return 'future';
  return 'present';
}

/**
 * Returns historical "On This Day" entries matching the same month and day in an earlier year,
 * excluding archived, draft, or explicitly hidden entries.
 */
export function getOnThisDayEntries(
  entries: readonly TimelineEntryItem[],
  now: Date,
  timeZone: string
): Array<{ entry: TimelineEntryItem; yearsAgo: number }> {
  const todayParts = getDatePartsInTimeZone(now, timeZone);

  return entries
    .filter((entry) => !entry.archivedAt && !entry.isDraft && !entry.hiddenFromOnThisDay)
    .map((entry) => {
      const entryParts = getDatePartsInTimeZone(new Date(entry.startAt), timeZone);
      const yearsAgo = todayParts.year - entryParts.year;
      return {
        entry,
        entryParts,
        yearsAgo,
      };
    })
    .filter(
      ({ entryParts, yearsAgo }) =>
        yearsAgo >= 1 &&
        entryParts.month === todayParts.month &&
        entryParts.day === todayParts.day
    )
    .sort((a, b) => a.yearsAgo - b.yearsAgo)
    .map(({ entry, yearsAgo }) => ({ entry, yearsAgo }));
}

/**
 * Returns past unfinished activities WITHOUT mutating their scheduled date.
 */
export function getUnfinishedPastActivities(
  entries: readonly TimelineEntryItem[],
  now: Date,
  timeZone: string
): TimelineEntryItem[] {
  const todayKey = getDateKeyInTimeZone(now, timeZone);
  return entries
    .filter((entry) => {
      if (entry.archivedAt || entry.isDraft) return false;
      if (entry.type !== 'activity') return false;
      if (entry.status !== 'planned' && entry.status !== 'in_progress') return false;
      const entryKey = getDateKeyInTimeZone(new Date(entry.startAt), timeZone);
      return entryKey < todayKey;
    })
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());
}

/**
 * Validates allowed status transitions for timeline entries.
 */
export function getNextCompletionToggleStatus(
  current: TimelineEntryStatus
): TimelineEntryStatus {
  if (current === 'completed') return 'planned';
  return 'completed';
}

/**
 * Computes the next execution ISO timestamp for a recurring reminder rule.
 */
export function calculateNextRecurrence(
  fromIso: string,
  recurrenceRule: string | null
): string | null {
  if (!recurrenceRule) return null;
  const base = new Date(fromIso);
  if (Number.isNaN(base.getTime())) return null;

  const upper = recurrenceRule.toUpperCase();
  const intervalMatch = upper.match(/INTERVAL=(\d+)/);
  const interval = Math.max(1, Number.parseInt(intervalMatch?.[1] ?? '1', 10));

  const next = new Date(base.getTime());
  if (upper.includes('FREQ=DAILY')) {
    next.setUTCDate(next.getUTCDate() + interval);
    return next.toISOString();
  }
  if (upper.includes('FREQ=WEEKLY')) {
    next.setUTCDate(next.getUTCDate() + interval * 7);
    return next.toISOString();
  }
  if (upper.includes('FREQ=MONTHLY')) {
    next.setUTCMonth(next.getUTCMonth() + interval);
    return next.toISOString();
  }
  return null;
}

export function buildRecurrenceRule(
  frequency: RecurrenceFrequency,
  customIntervalDays?: number
): string | null {
  switch (frequency) {
    case 'none':
      return null;
    case 'daily':
      return 'FREQ=DAILY;INTERVAL=1';
    case 'weekly':
      return 'FREQ=WEEKLY;INTERVAL=1';
    case 'monthly':
      return 'FREQ=MONTHLY;INTERVAL=1';
    case 'custom': {
      const days = Math.max(1, Math.min(365, customIntervalDays ?? 3));
      return `FREQ=DAILY;INTERVAL=${days}`;
    }
  }
}

export function formatRecurrenceLabel(rule: string | null): string {
  if (!rule) return 'One-time';
  const upper = rule.toUpperCase();
  const interval = Number.parseInt(upper.match(/INTERVAL=(\d+)/)?.[1] ?? '1', 10);

  if (upper.includes('FREQ=DAILY')) {
    return interval === 1 ? 'Daily' : `Every ${interval} days`;
  }
  if (upper.includes('FREQ=WEEKLY')) {
    return interval === 1 ? 'Weekly' : `Every ${interval} weeks`;
  }
  if (upper.includes('FREQ=MONTHLY')) {
    return interval === 1 ? 'Monthly' : `Every ${interval} months`;
  }
  return 'Custom recurrence';
}

/**
 * Builds a 42-cell (6-week) calendar grid anchored to Monday for the month containing anchorDateKey.
 */
export function buildMonthCalendarGrid(anchorDateKey: string): Array<{
  dateKey: string;
  dayNumber: number;
  isCurrentMonth: boolean;
}> {
  const dt = parseDateKeyToUtcNoon(anchorDateKey);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth();

  const firstOfMonthKey = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const firstDt = parseDateKeyToUtcNoon(firstOfMonthKey);
  const dow = firstDt.getUTCDay();
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  const gridStartKey = addDaysToDateKey(firstOfMonthKey, offsetToMonday);

  return Array.from({ length: 42 }, (_, idx) => {
    const dateKey = addDaysToDateKey(gridStartKey, idx);
    const cellDt = parseDateKeyToUtcNoon(dateKey);
    return {
      dateKey,
      dayNumber: cellDt.getUTCDate(),
      isCurrentMonth: cellDt.getUTCMonth() === month,
    };
  });
}

/**
 * Converts a local `<input type="datetime-local">` value ("YYYY-MM-DDTHH:MM") to a valid ISO string.
 */
export function localDateTimeInputToIso(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

/**
 * Formats an ISO date string into "YYYY-MM-DDTHH:MM" suitable for `<input type="datetime-local">`.
 */
export function isoToLocalDateTimeInput(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type VaultDateRangePreset = 'all' | 'month' | 'year' | 'custom';

/**
 * Checks whether an entry timestamp falls inside the selected Memory Vault date filter.
 */
export function matchesVaultDateFilter(
  entryIso: string,
  timeZone: string,
  preset: VaultDateRangePreset,
  customStartKey?: string | null,
  customEndKey?: string | null,
  now = new Date()
): boolean {
  if (preset === 'all') return true;
  const entryKey = getDateKeyInTimeZone(new Date(entryIso), timeZone);
  const todayParts = getDatePartsInTimeZone(now, timeZone);

  if (preset === 'month') {
    const monthPrefix = `${todayParts.year}-${String(todayParts.month).padStart(2, '0')}-`;
    return entryKey.startsWith(monthPrefix);
  }
  if (preset === 'year') {
    return entryKey.startsWith(`${todayParts.year}-`);
  }
  if (customStartKey && entryKey < customStartKey) return false;
  if (customEndKey && entryKey > customEndKey) return false;
  return true;
}

function parseClockHHMM(value: string, fallbackHour: number): { hours: number; minutes: number } {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hours: fallbackHour, minutes: 0 };
  return {
    hours: Math.max(0, Math.min(23, Number(match[1]))),
    minutes: Math.max(0, Math.min(59, Number(match[2]))),
  };
}

/**
 * Evaluates whether a reminder date falls inside quiet hours and defers it to the quiet-hours end time.
 */
export function adjustDateForQuietHours(
  targetDate: Date,
  quietHoursEnabled: boolean,
  startHHMM: string,
  endHHMM: string
): { scheduledDate: Date; deferred: boolean } {
  if (!quietHoursEnabled) {
    return { scheduledDate: targetDate, deferred: false };
  }
  const start = parseClockHHMM(startHHMM, 22);
  const end = parseClockHHMM(endHHMM, 7);
  const currentMins = targetDate.getHours() * 60 + targetDate.getMinutes();
  const startMins = start.hours * 60 + start.minutes;
  const endMins = end.hours * 60 + end.minutes;

  if (startMins === endMins) {
    return { scheduledDate: targetDate, deferred: false };
  }

  const inQuiet =
    startMins < endMins
      ? currentMins >= startMins && currentMins < endMins
      : currentMins >= startMins || currentMins < endMins;

  if (!inQuiet) {
    return { scheduledDate: targetDate, deferred: false };
  }

  const adjusted = new Date(targetDate.getTime());
  if (startMins > endMins && currentMins >= startMins) {
    adjusted.setDate(adjusted.getDate() + 1);
  }
  adjusted.setHours(end.hours, end.minutes, 0, 0);
  return { scheduledDate: adjusted, deferred: true };
}

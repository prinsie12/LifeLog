/**
 * Pure LIFE PULSE timezone, recurrence, quiet-hours, backoff, failure classification,
 * and privacy-safe push payload helpers for the Supabase Edge Function worker.
 */

export interface ZonedDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface QuietHoursEvaluation {
  inQuietHours: boolean;
  deferredUntil: Date | null;
}

export type FailureClassification = "transient" | "permanent" | "expired_subscription";

export interface SafePushPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
  reminderId: string;
  occurrenceKey: string;
  scheduledAt: string;
}

export function normalizeTimeZone(rawTimeZone: string | null | undefined): string {
  const candidate = (rawTimeZone ?? "").trim();
  if (!candidate) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return "UTC";
  }
}

export function getZonedParts(date: Date, timeZone: string): ZonedDateTimeParts {
  const safeTz = normalizeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);

  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour") % 24,
    minute: pick("minute"),
    second: pick("second"),
  };
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function zonedWallTimeToUtc(parts: ZonedDateTimeParts, timeZone: string): Date {
  const safeTz = normalizeTimeZone(timeZone);
  const targetUtcWallMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    0
  );

  let guessMs = targetUtcWallMs;
  for (let i = 0; i < 3; i += 1) {
    const actual = getZonedParts(new Date(guessMs), safeTz);
    const actualWallMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      0
    );
    const diffMs = targetUtcWallMs - actualWallMs;
    if (diffMs === 0) break;
    guessMs += diffMs;
  }

  return new Date(guessMs);
}

export function buildOccurrenceKey(reminderId: string, occurrenceAtIso: string): string {
  const parsed = new Date(occurrenceAtIso);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid occurrence timestamp: ${occurrenceAtIso}`);
  }
  return `rem:${reminderId}:${parsed.getTime()}`;
}

export function parseClockTime(raw: string | null | undefined): {
  hours: number;
  minutes: number;
} | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number.parseInt(match[1] ?? "0", 10);
  const minutes = Number.parseInt(match[2] ?? "0", 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return { hours, minutes };
}

export function evaluateQuietHoursInTimeZone(
  atDate: Date,
  timeZone: string,
  quietStart: string | null | undefined,
  quietEnd: string | null | undefined
): QuietHoursEvaluation {
  const start = parseClockTime(quietStart);
  const end = parseClockTime(quietEnd);
  if (!start || !end) {
    return { inQuietHours: false, deferredUntil: null };
  }

  const startMins = start.hours * 60 + start.minutes;
  const endMins = end.hours * 60 + end.minutes;
  if (startMins === endMins) {
    return { inQuietHours: false, deferredUntil: null };
  }

  const safeTz = normalizeTimeZone(timeZone);
  const local = getZonedParts(atDate, safeTz);
  const currentMins = local.hour * 60 + local.minute;

  const crossesMidnight = startMins > endMins;
  const inQuietHours = crossesMidnight
    ? currentMins >= startMins || currentMins < endMins
    : currentMins >= startMins && currentMins < endMins;

  if (!inQuietHours) {
    return { inQuietHours: false, deferredUntil: null };
  }

  let targetYear = local.year;
  let targetMonth = local.month;
  let targetDay = local.day;

  if (crossesMidnight && currentMins >= startMins) {
    const nextCalendar = new Date(Date.UTC(local.year, local.month - 1, local.day + 1, 12, 0, 0));
    targetYear = nextCalendar.getUTCFullYear();
    targetMonth = nextCalendar.getUTCMonth() + 1;
    targetDay = nextCalendar.getUTCDate();
  }

  const deferredUntil = zonedWallTimeToUtc(
    {
      year: targetYear,
      month: targetMonth,
      day: targetDay,
      hour: end.hours,
      minute: end.minutes,
      second: 0,
    },
    safeTz
  );

  if (deferredUntil.getTime() <= atDate.getTime()) {
    return { inQuietHours: true, deferredUntil: new Date(atDate.getTime() + 60_000) };
  }

  return { inQuietHours: true, deferredUntil };
}

function addLocalCalendarDays(parts: ZonedDateTimeParts, deltaDays: number): ZonedDateTimeParts {
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays, 12, 0, 0));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

function addLocalCalendarMonths(
  parts: ZonedDateTimeParts,
  deltaMonths: number,
  anchorDayOfMonth: number
): ZonedDateTimeParts {
  const zeroMonth = parts.month - 1 + deltaMonths;
  const year = parts.year + Math.floor(zeroMonth / 12);
  const month = (((zeroMonth % 12) + 12) % 12) + 1;
  const clampedDay = Math.min(anchorDayOfMonth, daysInMonth(year, month));
  return {
    year,
    month,
    day: clampedDay,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

function stepRecurrenceOnce(
  currentParts: ZonedDateTimeParts,
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY",
  interval: number,
  anchorDayOfMonth: number
): ZonedDateTimeParts {
  switch (freq) {
    case "DAILY":
      return addLocalCalendarDays(currentParts, interval);
    case "WEEKLY":
      return addLocalCalendarDays(currentParts, interval * 7);
    case "MONTHLY":
      return addLocalCalendarMonths(currentParts, interval, anchorDayOfMonth);
    case "YEARLY":
      return addLocalCalendarMonths(currentParts, interval * 12, anchorDayOfMonth);
  }
}

export function calculateNextOccurrenceInTimeZone(
  fromIso: string,
  recurrenceRule: string | null | undefined,
  timeZone = "UTC",
  options?: { now?: Date; anchorDayOfMonth?: number }
): string | null {
  if (!recurrenceRule) return null;
  const base = new Date(fromIso);
  if (Number.isNaN(base.getTime())) return null;

  const upper = recurrenceRule.toUpperCase();
  const freqMatch = upper.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/);
  if (!freqMatch) return null;

  const freq = freqMatch[1] as "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  const intervalMatch = upper.match(/INTERVAL=(\d+)/);
  const interval = Math.max(1, Math.min(365, Number.parseInt(intervalMatch?.[1] ?? "1", 10)));

  const safeTz = normalizeTimeZone(timeZone);
  let cursorParts = getZonedParts(base, safeTz);
  const anchorDay = Math.max(1, Math.min(31, options?.anchorDayOfMonth ?? cursorParts.day));
  const minTargetMs = options?.now ? Math.max(base.getTime(), options.now.getTime()) : base.getTime();

  for (let guard = 0; guard < 2000; guard += 1) {
    cursorParts = stepRecurrenceOnce(cursorParts, freq, interval, anchorDay);
    const nextDate = zonedWallTimeToUtc(cursorParts, safeTz);
    if (nextDate.getTime() > minTargetMs) {
      return nextDate.toISOString();
    }
  }

  return zonedWallTimeToUtc(cursorParts, safeTz).toISOString();
}

export function classifyDeliveryFailure(input: {
  statusCode?: number | null;
  code?: string | null;
  message?: string | null;
}): FailureClassification {
  const status = input.statusCode ?? null;
  if (status === 404 || status === 410) return "expired_subscription";
  if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return "permanent";
  }
  const msg = `${input.code ?? ""} ${input.message ?? ""}`.toLowerCase();
  if (
    msg.includes("invalid subscription") ||
    msg.includes("unsubscribed") ||
    (msg.includes("expired") && msg.includes("subscription"))
  ) {
    return "expired_subscription";
  }
  if (
    msg.includes("invalid payload") ||
    msg.includes("invalid endpoint") ||
    msg.includes("unsupported")
  ) {
    return "permanent";
  }
  return "transient";
}

export function computeRetryBackoffSeconds(
  attemptNumber: number,
  randomUnit = Math.random()
): number {
  const safeAttempt = Math.max(1, Math.floor(attemptNumber));
  const clampedRand = Math.max(0, Math.min(1, randomUnit));
  const baseSeconds = Math.min(3600, 30 * Math.pow(2, safeAttempt - 1));
  const jitterSeconds = Math.round(baseSeconds * 0.25 * clampedRand);
  return Math.min(3600, baseSeconds + jitterSeconds);
}

export function buildSafePushPayload(input: {
  reminderId: string;
  entryId?: string | null;
  occurrenceKey: string;
  scheduledAt: string;
  title: string;
}): SafePushPayload {
  const cleanTitle = input.title.trim().replace(/\s+/g, " ").slice(0, 80) || "Scheduled Reminder";
  return {
    title: `LIFELOG · ${cleanTitle}`,
    body: "Scheduled LIFE PULSE reminder is due.",
    tag: input.occurrenceKey,
    url: "/pulse",
    reminderId: input.reminderId,
    occurrenceKey: input.occurrenceKey,
    scheduledAt: input.scheduledAt,
  };
}

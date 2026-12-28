export const DEFAULT_TIMEZONE = 'UTC';

const FALLBACK_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
] as const;

/**
 * Validates an IANA timezone identifier (e.g. "America/New_York", "Asia/Kuala_Lumpur", "UTC").
 */
export function isValidTimeZone(value: string): boolean {
  if (!value || value.trim().length === 0) {
    return false;
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the supplied IANA timezone if valid, otherwise falls back to UTC.
 */
export function resolveSafeTimeZone(value: string | null | undefined): string {
  if (value && isValidTimeZone(value)) {
    return value;
  }
  return DEFAULT_TIMEZONE;
}

/**
 * Formats a Date into a canonical UTC ISO-8601 string for database storage.
 */
export function toUtcIsoString(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error('Cannot convert invalid Date to UTC ISO string.');
  }
  return date.toISOString();
}

/**
 * Returns the runtime's list of supported IANA timezones with UTC guaranteed first.
 */
export function getSupportedTimeZones(): string[] {
  if (typeof Intl.supportedValuesOf === 'function') {
    const supported = Intl.supportedValuesOf('timeZone');
    return ['UTC', ...supported.filter((tz) => tz !== 'UTC')];
  }
  return [...FALLBACK_TIMEZONES];
}

/**
 * Returns a localized greeting ("Good morning", "Good afternoon", "Good evening")
 * evaluated in the user's configured IANA timezone.
 */
export function getGreetingForTimeZone(date: Date, timeZone: string): string {
  const safeTz = resolveSafeTimeZone(timeZone);
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(date);

  const hour = Number.parseInt(hourStr, 10);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Formats the current date and day of week in the user's configured IANA timezone.
 */
export function formatDisplayDateInTimeZone(date: Date, timeZone: string): string {
  const safeTz = resolveSafeTimeZone(timeZone);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

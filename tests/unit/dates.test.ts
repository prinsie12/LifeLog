import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMEZONE,
  formatDisplayDateInTimeZone,
  getGreetingForTimeZone,
  getSupportedTimeZones,
  isValidTimeZone,
  resolveSafeTimeZone,
  toUtcIsoString,
} from '@/lib/dates/timezone';

describe('Timezone and UTC date utilities', () => {
  it('validates canonical IANA timezone identifiers', () => {
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('Asia/Kuala_Lumpur')).toBe(true);
    expect(isValidTimeZone('Invalid/Timezone')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('falls back cleanly to UTC for invalid or missing timezones', () => {
    expect(resolveSafeTimeZone('Europe/London')).toBe('Europe/London');
    expect(resolveSafeTimeZone('Mars/Olympus')).toBe(DEFAULT_TIMEZONE);
    expect(resolveSafeTimeZone(undefined)).toBe(DEFAULT_TIMEZONE);
    expect(resolveSafeTimeZone(null)).toBe(DEFAULT_TIMEZONE);
  });

  it('formats valid dates as UTC ISO-8601 strings and rejects invalid dates', () => {
    expect(toUtcIsoString(new Date('2026-12-26T14:30:00.000Z'))).toBe(
      '2026-12-26T14:30:00.000Z'
    );
    expect(() => toUtcIsoString(new Date('not-a-date'))).toThrow(/invalid Date/i);
  });

  it('computes greeting and formatted date accurately in the user timezone', () => {
    // 2026-12-26T02:00:00Z is 10:00 AM in Asia/Kuala_Lumpur (UTC+8) and 9:00 PM Dec 25 in America/New_York (UTC-5)
    const instant = new Date('2026-12-26T02:00:00.000Z');

    expect(getGreetingForTimeZone(instant, 'Asia/Kuala_Lumpur')).toBe('Good morning');
    expect(getGreetingForTimeZone(instant, 'America/New_York')).toBe('Good evening');

    expect(formatDisplayDateInTimeZone(instant, 'Asia/Kuala_Lumpur')).toContain('December 26, 2026');
    expect(formatDisplayDateInTimeZone(instant, 'America/New_York')).toContain('December 25, 2026');
  });

  it('returns supported IANA timezones with UTC listed first', () => {
    const zones = getSupportedTimeZones();
    expect(zones[0]).toBe('UTC');
    expect(zones.length).toBeGreaterThan(10);
  });
});

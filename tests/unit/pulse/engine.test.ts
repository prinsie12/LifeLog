import { describe, expect, it } from 'vitest';
import * as webpush from 'web-push';
import {
  buildOccurrenceKey,
  buildSafePushPayload,
  calculateNextOccurrenceInTimeZone,
  classifyDeliveryFailure,
  computeRetryBackoffSeconds,
  evaluateQuietHoursInTimeZone,
  getZonedParts,
} from '@/lib/pulse/engine';

describe('LIFE PULSE Scheduling Engine — Recurrence, Timezones & DST', () => {
  it('handles daily, weekly, and custom-interval recurrence cleanly', () => {
    expect(
      calculateNextOccurrenceInTimeZone('2026-06-10T09:00:00.000Z', 'FREQ=DAILY;INTERVAL=1', 'UTC')
    ).toBe('2026-06-11T09:00:00.000Z');

    expect(
      calculateNextOccurrenceInTimeZone('2026-06-10T09:00:00.000Z', 'FREQ=DAILY;INTERVAL=4', 'UTC')
    ).toBe('2026-06-14T09:00:00.000Z');

    expect(
      calculateNextOccurrenceInTimeZone('2026-06-10T09:00:00.000Z', 'FREQ=WEEKLY;INTERVAL=1', 'UTC')
    ).toBe('2026-06-17T09:00:00.000Z');
  });

  it('clamps month-end boundaries and restores original anchor day without overflowing', () => {
    // Non-leap year: Jan 31, 2026 -> Feb 28, 2026 (NOT Mar 3!)
    const feb2026 = calculateNextOccurrenceInTimeZone(
      '2026-01-31T08:30:00.000Z',
      'FREQ=MONTHLY;INTERVAL=1',
      'UTC',
      { anchorDayOfMonth: 31 }
    );
    expect(feb2026).toBe('2026-02-28T08:30:00.000Z');

    // Subsequent month restores Mar 31 via anchorDayOfMonth
    const mar2026 = calculateNextOccurrenceInTimeZone(feb2026!, 'FREQ=MONTHLY;INTERVAL=1', 'UTC', {
      anchorDayOfMonth: 31,
    });
    expect(mar2026).toBe('2026-03-31T08:30:00.000Z');

    // Leap year: Jan 31, 2028 -> Feb 29, 2028
    const feb2028 = calculateNextOccurrenceInTimeZone(
      '2028-01-31T08:30:00.000Z',
      'FREQ=MONTHLY;INTERVAL=1',
      'UTC',
      { anchorDayOfMonth: 31 }
    );
    expect(feb2028).toBe('2028-02-29T08:30:00.000Z');
  });

  it('handles yearly recurrence across leap day Feb 29', () => {
    const next2025 = calculateNextOccurrenceInTimeZone(
      '2024-02-29T10:00:00.000Z',
      'FREQ=YEARLY;INTERVAL=1',
      'UTC',
      { anchorDayOfMonth: 29 }
    );
    expect(next2025).toBe('2025-02-28T10:00:00.000Z');

    const next2028 = calculateNextOccurrenceInTimeZone(
      '2024-02-29T10:00:00.000Z',
      'FREQ=YEARLY;INTERVAL=4',
      'UTC',
      { anchorDayOfMonth: 29 }
    );
    expect(next2028).toBe('2028-02-29T10:00:00.000Z');
  });

  it('preserves local wall-clock hour across Daylight Saving Time transitions', () => {
    // America/New_York springs forward on 2026-03-08 (EST UTC-5 -> EDT UTC-4)
    // 2026-03-07 09:00 EST = 14:00Z -> next day 09:00 EDT = 13:00Z!
    const afterSpringForward = calculateNextOccurrenceInTimeZone(
      '2026-03-07T14:00:00.000Z',
      'FREQ=DAILY;INTERVAL=1',
      'America/New_York'
    );
    expect(afterSpringForward).toBe('2026-03-08T13:00:00.000Z');
    const localParts = getZonedParts(new Date(afterSpringForward!), 'America/New_York');
    expect(localParts.hour).toBe(9);
    expect(localParts.minute).toBe(0);

    // America/New_York falls back on 2026-11-01 (EDT UTC-4 -> EST UTC-5)
    // 2026-10-31 09:00 EDT = 13:00Z -> next day 09:00 EST = 14:00Z!
    const afterFallBack = calculateNextOccurrenceInTimeZone(
      '2026-10-31T13:00:00.000Z',
      'FREQ=DAILY;INTERVAL=1',
      'America/New_York'
    );
    expect(afterFallBack).toBe('2026-11-01T14:00:00.000Z');
    const fallParts = getZonedParts(new Date(afterFallBack!), 'America/New_York');
    expect(fallParts.hour).toBe(9);
    expect(fallParts.minute).toBe(0);
  });

  it('advances missed recurring occurrences cleanly past current time without spamming history', () => {
    // Missed 3 days of daily 09:00 UTC reminder
    const next = calculateNextOccurrenceInTimeZone(
      '2026-06-01T09:00:00.000Z',
      'FREQ=DAILY;INTERVAL=1',
      'UTC',
      { now: new Date('2026-06-04T12:00:00.000Z') }
    );
    expect(next).toBe('2026-06-05T09:00:00.000Z');
  });
});

describe('LIFE PULSE Quiet Hours, Idempotency, Failure Classification & Push Privacy', () => {
  it('evaluates daytime and cross-midnight quiet hours accurately in user IANA timezone', () => {
    // 2026-06-10 15:30Z = 23:30 Asia/Kuala_Lumpur (UTC+8) -> inside 22:00-07:00
    const lateEvening = evaluateQuietHoursInTimeZone(
      new Date('2026-06-10T15:30:00.000Z'),
      'Asia/Kuala_Lumpur',
      '22:00:00',
      '07:00:00'
    );
    expect(lateEvening.inQuietHours).toBe(true);
    // Deferred to 2026-06-11 07:00 Asia/Kuala_Lumpur = 2026-06-10T23:00:00.000Z
    expect(lateEvening.deferredUntil?.toISOString()).toBe('2026-06-10T23:00:00.000Z');

    // 2026-06-10 18:15Z = 02:15 Asia/Kuala_Lumpur (next day June 11) -> same local day 07:00
    const earlyMorning = evaluateQuietHoursInTimeZone(
      new Date('2026-06-10T18:15:00.000Z'),
      'Asia/Kuala_Lumpur',
      '22:00',
      '07:00'
    );
    expect(earlyMorning.inQuietHours).toBe(true);
    expect(earlyMorning.deferredUntil?.toISOString()).toBe('2026-06-10T23:00:00.000Z');

    // Daytime quiet window 13:00 -> 15:00 UTC
    const daytimeInside = evaluateQuietHoursInTimeZone(
      new Date('2026-06-10T13:45:00.000Z'),
      'UTC',
      '13:00',
      '15:00'
    );
    expect(daytimeInside.inQuietHours).toBe(true);
    expect(daytimeInside.deferredUntil?.toISOString()).toBe('2026-06-10T15:00:00.000Z');

    // Outside quiet hours or disabled quiet hours
    expect(
      evaluateQuietHoursInTimeZone(new Date('2026-06-10T10:00:00.000Z'), 'UTC', '22:00', '07:00')
    ).toEqual({ inQuietHours: false, deferredUntil: null });

    expect(
      evaluateQuietHoursInTimeZone(new Date('2026-06-10T23:00:00.000Z'), 'UTC', null, null)
    ).toEqual({ inQuietHours: false, deferredUntil: null });
  });

  it('produces identical deterministic occurrence keys across ISO string formats', () => {
    const k1 = buildOccurrenceKey('rem-1', '2026-06-10T09:00:00.000Z');
    const k2 = buildOccurrenceKey('rem-1', '2026-06-10T09:00:00+00:00');
    expect(k1).toBe(k2);
    expect(k1).toMatch(/^rem:rem-1:\d+$/);
  });

  it('classifies transient, permanent, and expired subscription delivery failures accurately', () => {
    expect(classifyDeliveryFailure({ statusCode: 410 })).toBe('expired_subscription');
    expect(classifyDeliveryFailure({ statusCode: 404 })).toBe('expired_subscription');
    expect(classifyDeliveryFailure({ statusCode: 400 })).toBe('permanent');
    expect(classifyDeliveryFailure({ statusCode: 403 })).toBe('permanent');
    expect(classifyDeliveryFailure({ statusCode: 429 })).toBe('transient');
    expect(classifyDeliveryFailure({ statusCode: 503 })).toBe('transient');
    expect(classifyDeliveryFailure({ message: 'ECONNRESET timeout' })).toBe('transient');
  });

  it('computes bounded exponential backoff with positive jitter', () => {
    expect(computeRetryBackoffSeconds(1, 0)).toBe(30);
    expect(computeRetryBackoffSeconds(1, 1)).toBe(38);
    expect(computeRetryBackoffSeconds(2, 0)).toBe(60);
    expect(computeRetryBackoffSeconds(3, 0)).toBe(120);
    expect(computeRetryBackoffSeconds(20, 1)).toBe(3600);
  });

  it('builds minimal privacy-safe Web Push payloads and valid RFC 8292 VAPID keys', () => {
    const payload = buildSafePushPayload({
      reminderId: 'rem-123',
      entryId: 'ent-456',
      occurrenceKey: 'rem:rem-123:1781082000000',
      scheduledAt: '2026-06-10T09:00:00.000Z',
      title: 'Passport renewal appointment',
    });

    expect(payload.title).toBe('LIFELOG · Passport renewal appointment');
    expect(payload.body).toBe('Scheduled LIFE PULSE reminder is due.');
    expect(payload.url).toBe('/pulse');
    expect(payload.tag).toBe('rem:rem-123:1781082000000');
    expect('content' in payload).toBe(false);
    expect('attachments' in payload).toBe(false);

    const vapid = webpush.generateVAPIDKeys();
    expect(vapid.publicKey.length).toBeGreaterThan(60);
    expect(vapid.privateKey.length).toBeGreaterThan(30);
  });
});

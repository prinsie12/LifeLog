import type { TimelineEntryType } from '../types/domain';

export type MobileCaptureIntent = TimelineEntryType | 'reminder';

export interface MobileDeterministicCapture {
  originalInput: string;
  intent: MobileCaptureIntent;
  title: string;
  scheduledAt: string | null;
  isAmbiguousDate: boolean;
  ambiguityReason: string | null;
  suggestedTags: string[];
  shouldCreateReminder: boolean;
  parserSource: 'deterministic' | 'hybrid_ai';
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Fast, offline-safe deterministic natural-language capture parser for Mobile.
 * Preserves raw input verbatim and mirrors Web's deterministic parser.
 */
export function parseMobileCaptureDeterministically(
  rawInput: string,
  referenceNow: Date = new Date()
): MobileDeterministicCapture {
  const originalInput = rawInput.trim();
  const lower = originalInput.toLowerCase();

  const tags = new Set<string>();
  const hashRegex = /(?:^|\s)#([a-zA-Z0-9_-]{2,40})/g;
  let hashMatch: RegExpExecArray | null = hashRegex.exec(originalInput);
  while (hashMatch) {
    if (hashMatch[1]) tags.add(hashMatch[1].toLowerCase());
    hashMatch = hashRegex.exec(originalInput);
  }

  let intent: MobileCaptureIntent = 'memory';
  let shouldCreateReminder = false;

  if (/\b(remind\s+me|reminder:?|don'?t\s+forget|follow\s+up)\b/i.test(originalInput)) {
    intent = 'reminder';
    shouldCreateReminder = true;
  } else if (/^\s*goal:\s*/i.test(originalInput)) {
    intent = 'goal';
  } else if (/^\s*milestone:\s*/i.test(originalInput)) {
    intent = 'milestone';
  } else if (/^\s*reflect(?:ion)?:\s*/i.test(originalInput) || /\bgrateful\s+for\b/i.test(originalInput)) {
    intent = 'reflection';
  } else if (/\b(meeting|appointment|dinner|lunch|flight|interview)\b/i.test(originalInput)) {
    intent = 'event';
  } else if (/^(?:finish|review|submit|send|check|prepare|book|buy|call|email|pay|update)\b/i.test(originalInput)) {
    intent = 'activity';
  }

  let targetDate: Date | null = null;
  let hasDate = false;
  let isAmbiguousDate = false;
  let ambiguityReason: string | null = null;

  const isoMatch = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(originalInput);
  const relMatch = /\bin\s+(\d{1,3})\s+(minute|minutes|min|hour|hours|hr|day|days|week|weeks)\b/i.exec(originalInput);
  const weekdayMatch = /\b(next|this|on)?\s*(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\b/i.exec(originalInput);

  if (relMatch) {
    const qty = Number(relMatch[1]);
    const unit = (relMatch[2] ?? '').toLowerCase();
    targetDate = new Date(referenceNow.getTime());
    if (unit.startsWith('min')) targetDate.setMinutes(targetDate.getMinutes() + qty);
    else if (unit.startsWith('h')) targetDate.setHours(targetDate.getHours() + qty);
    else if (unit.startsWith('d')) targetDate = addDays(referenceNow, qty);
    else targetDate = addDays(referenceNow, qty * 7);
    hasDate = true;
  } else if (isoMatch) {
    targetDate = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 9, 0, 0, 0);
    hasDate = true;
  } else if (/\btomorrow\b/i.test(originalInput)) {
    targetDate = addDays(referenceNow, 1);
    targetDate.setHours(9, 0, 0, 0);
    hasDate = true;
  } else if (/\btoday\b|\btonight\b/i.test(originalInput)) {
    targetDate = new Date(referenceNow.getTime());
    hasDate = true;
  } else if (weekdayMatch) {
    const wd = WEEKDAYS[(weekdayMatch[2] ?? '').toLowerCase()];
    if (wd !== undefined) {
      let delta = (wd - referenceNow.getDay() + 7) % 7;
      if (delta === 0) delta = 7;
      targetDate = addDays(referenceNow, delta);
      targetDate.setHours(9, 0, 0, 0);
      hasDate = true;
    }
  } else if (/\b(sometime\s+next\s+week|next\s+week|this\s+weekend|soon|eventually)\b/i.test(originalInput)) {
    isAmbiguousDate = true;
    ambiguityReason = 'Approximate timeframe detected — pick an exact time or save as note.';
  }

  const twelveHr = /\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i.exec(originalInput);
  if (twelveHr) {
    let h = Number(twelveHr[1]);
    const m = twelveHr[2] ? Number(twelveHr[2]) : 0;
    if ((twelveHr[3] ?? '').toLowerCase() === 'pm' && h < 12) h += 12;
    if ((twelveHr[3] ?? '').toLowerCase() === 'am' && h === 12) h = 0;
    if (!targetDate) {
      targetDate = new Date(referenceNow.getTime());
      hasDate = true;
    }
    targetDate.setHours(h, m, 0, 0);
  }

  if (shouldCreateReminder && !hasDate) {
    isAmbiguousDate = true;
    ambiguityReason = ambiguityReason ?? 'No date/time detected — defaults to +1 hour if confirmed.';
  }

  if (/\b(work|project|proposal|meeting|client)\b/.test(lower)) tags.add('work');
  if (/\b(doctor|gym|workout|run|health)\b/.test(lower)) tags.add('health');

  let title = originalInput
    .replace(/(?:^|\s)#[a-zA-Z0-9_-]{2,40}/g, ' ')
    .replace(/^(?:tomorrow,?\s+|today,?\s+|tonight,?\s+)/i, '')
    .replace(/^(?:at\s+)?(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(?:am|pm)\s*,?\s*/i, '')
    .replace(/^(?:please\s+)?remind\s+me\s+(?:(?:tomorrow|today|tonight|next\s+\w+)\s+)?(?:to\s+)?/i, '')
    .replace(/^(?:reminder:\s*|goal:\s*|milestone:\s*|reflect(?:ion)?:\s*)/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) title = originalInput.slice(0, 140);
  else title = (title.charAt(0).toUpperCase() + title.slice(1)).slice(0, 140);

  return {
    originalInput,
    intent,
    title,
    scheduledAt: targetDate ? targetDate.toISOString() : null,
    isAmbiguousDate,
    ambiguityReason,
    suggestedTags: Array.from(tags).slice(0, 6),
    shouldCreateReminder,
    parserSource: 'deterministic',
  };
}

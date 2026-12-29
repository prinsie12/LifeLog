export type ParsedCaptureIntent =
  | 'reminder'
  | 'activity'
  | 'event'
  | 'memory'
  | 'goal'
  | 'reflection'
  | 'milestone';

export interface DeterministicCaptureResult {
  originalInput: string;
  intent: ParsedCaptureIntent;
  title: string;
  content: string;
  scheduledAt: string | null;
  hasExplicitDate: boolean;
  hasExplicitTime: boolean;
  isAmbiguousDate: boolean;
  ambiguityReason: string | null;
  suggestedTags: string[];
  shouldCreateReminder: boolean;
  confidence: 'high' | 'medium' | 'low';
  parserSource: 'deterministic';
}

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTH_INDEX: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function nextWeekdayDate(base: Date, targetWeekday: number, forceNextWeek: boolean): Date {
  const currentWeekday = base.getDay();
  let delta = (targetWeekday - currentWeekday + 7) % 7;
  if (delta === 0) {
    delta = 7;
  } else if (forceNextWeek && delta < 7) {
    // "next Friday" when today is Monday -> if delta <= 6, keep upcoming or next week cleanly:
    // Standard convention: "next <weekday>" if earlier/same in week advances to next week,
    // if later in same week and user explicitly wrote "next", prefer upcoming occurrence unless today.
    delta = delta <= 2 ? delta + 7 : delta;
  }
  return addDays(base, delta);
}

function parseTimeComponent(text: string): { hours: number; minutes: number; matched: string } | null {
  // 12-hour format: "at 3pm", "at 9:30 am", "7pm"
  const twelveHour = /\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i.exec(text);
  if (twelveHour) {
    let hours = Number(twelveHour[1]);
    const minutes = twelveHour[2] ? Number(twelveHour[2]) : 0;
    const meridiem = (twelveHour[3] ?? '').toLowerCase();
    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
    return { hours, minutes, matched: twelveHour[0] };
  }

  // 24-hour format: "at 14:30", "09:15"
  const twentyFourHour = /\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i.exec(text);
  if (twentyFourHour) {
    return {
      hours: Number(twentyFourHour[1]),
      minutes: Number(twentyFourHour[2]),
      matched: twentyFourHour[0],
    };
  }

  // Named times of day
  if (/\b(?:this\s+|tomorrow\s+)?morning\b/i.test(text)) {
    return { hours: 9, minutes: 0, matched: 'morning' };
  }
  if (/\b(?:this\s+|tomorrow\s+)?afternoon\b/i.test(text)) {
    return { hours: 14, minutes: 0, matched: 'afternoon' };
  }
  if (/\b(?:this\s+|tomorrow\s+)?evening\b/i.test(text) || /\btonight\b/i.test(text)) {
    return { hours: 19, minutes: 0, matched: 'evening' };
  }
  if (/\bnoon\b/i.test(text)) {
    return { hours: 12, minutes: 0, matched: 'noon' };
  }

  return null;
}

function extractHashtags(input: string): string[] {
  const tags = new Set<string>();
  const regex = /(?:^|\s)#([a-zA-Z0-9_-]{2,40})/g;
  let match: RegExpExecArray | null = regex.exec(input);
  while (match) {
    if (match[1]) {
      tags.add(match[1].toLowerCase());
    }
    match = regex.exec(input);
  }
  return Array.from(tags).slice(0, 8);
}

function stripLeadingCommandPhrases(text: string): string {
  let cleaned = text.trim();

  // Strip explicit hashtag tokens from title
  cleaned = cleaned.replace(/(?:^|\s)#[a-zA-Z0-9_-]{2,40}/g, ' ');

  // Strip common reminder prefixes while keeping meaningful action text
  const prefixPatterns = [
    /^(?:tomorrow,?\s+|today,?\s+|tonight,?\s+|next\s+(?:mon|monday|tue|tues|tuesday|wed|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday),?\s+)/i,
    /^(?:at\s+)?(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(?:am|pm)\s*,?\s*/i,
    /^(?:at\s+)?(?:[01]?\d|2[0-3]):[0-5]\d\s*,?\s*/i,
    /^(?:please\s+)?remind\s+me\s+(?:(?:tomorrow|today|tonight|next\s+\w+|this\s+\w+|in\s+\d+\s+(?:minutes?|hours?|days?|weeks?)|on\s+\w+(?:\s+\d{1,2})?(?:,?\s+\d{4})?)\s+)?(?:at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s+)?to\s+/i,
    /^(?:please\s+)?remind\s+me\s+to\s+/i,
    /^(?:please\s+)?remind\s+me\s+(?:about\s+)?/i,
    /^(?:don'?t\s+forget\s+to\s+)/i,
    /^(?:reminder:\s*|goal:\s*|milestone:\s*|reflect(?:ion)?:\s*|event:\s*|memory:\s*|note:\s*)/i,
  ];

  for (const pattern of prefixPatterns) {
    cleaned = cleaned.replace(pattern, '').trim();
  }

  // Strip trailing explicit date/time phrases when title still has substance
  const withoutTrailing = cleaned
    .replace(
      /\s+(?:on\s+\d{4}-\d{2}-\d{2}|tomorrow|today|tonight|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)|this\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun))(?:\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?[.!?]*$/i,
      ''
    )
    .replace(/\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?[.!?]*$/i, '')
    .trim();

  if (withoutTrailing.length >= 3) {
    cleaned = withoutTrailing;
  }

  cleaned = cleaned.replace(/\s+/g, ' ').replace(/^[,\-:\s]+|[.\s]+$/g, '').trim();
  if (!cleaned) {
    return text.trim().slice(0, 140);
  }
  return (cleaned.charAt(0).toUpperCase() + cleaned.slice(1)).slice(0, 140);
}

/**
 * Deterministic natural-language capture parser.
 * Shared across Web UI, Mobile UI, and Server AI Capture Parser (Service 1).
 * Works with zero latency and zero AI dependency, preserving original input verbatim.
 */
export function parseCaptureDeterministically(
  rawInput: string,
  referenceNow: Date = new Date()
): DeterministicCaptureResult {
  const originalInput = rawInput.trim();
  const lower = originalInput.toLowerCase();
  const hashtags = extractHashtags(originalInput);

  // 1. Detect explicit intent
  let intent: ParsedCaptureIntent = 'memory';
  let shouldCreateReminder = false;

  if (
    /\b(remind\s+me|reminder:?|don'?t\s+forget|follow\s+up\s+on)\b/i.test(originalInput)
  ) {
    intent = 'reminder';
    shouldCreateReminder = true;
  } else if (/^\s*goal:\s*/i.test(originalInput) || /\bmy\s+goal\s+is\b/i.test(originalInput)) {
    intent = 'goal';
  } else if (
    /^\s*milestone:\s*/i.test(originalInput) ||
    /\b(reached\s+milestone|hit\s+milestone|achieved\s+milestone)\b/i.test(originalInput)
  ) {
    intent = 'milestone';
  } else if (
    /^\s*reflect(?:ion)?:\s*/i.test(originalInput) ||
    /\b(grateful\s+for|today\s+i\s+learned|reflecting\s+on)\b/i.test(originalInput)
  ) {
    intent = 'reflection';
  } else if (
    /^\s*event:\s*/i.test(originalInput) ||
    /\b(meeting|appointment|dinner|lunch|flight|conference|interview|call\s+with)\b/i.test(
      originalInput
    )
  ) {
    intent = 'event';
  } else if (
    /^\s*(?:todo|task|activity):\s*/i.test(originalInput) ||
    /^(?:finish|review|submit|send|check|prepare|book|buy|clean|call|email|pay|update|write|fix)\b/i.test(
      originalInput
    )
  ) {
    intent = 'activity';
  }

  // 2. Detect dates & times deterministically
  let targetDate: Date | null = null;
  let hasExplicitDate = false;
  let isAmbiguousDate = false;
  let ambiguityReason: string | null = null;

  const relativeOffset = /\bin\s+(\d{1,3})\s+(minute|minutes|min|mins|hour|hours|hr|hrs|day|days|week|weeks)\b/i.exec(
    originalInput
  );
  const isoDateMatch = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(originalInput);
  const monthDayMatch =
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|sept|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i.exec(
      originalInput
    );
  const weekdayMatch =
    /\b(next|this|on)?\s*(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\b/i.exec(
      originalInput
    );

  if (relativeOffset) {
    const qty = Number(relativeOffset[1]);
    const unit = (relativeOffset[2] ?? '').toLowerCase();
    const next = new Date(referenceNow.getTime());
    if (unit.startsWith('min')) {
      next.setMinutes(next.getMinutes() + qty);
      targetDate = next;
      hasExplicitDate = true;
    } else if (unit.startsWith('h')) {
      next.setHours(next.getHours() + qty);
      targetDate = next;
      hasExplicitDate = true;
    } else if (unit.startsWith('d')) {
      targetDate = addDays(referenceNow, qty);
      hasExplicitDate = true;
    } else if (unit.startsWith('w')) {
      targetDate = addDays(referenceNow, qty * 7);
      hasExplicitDate = true;
    }
  } else if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const month = Number(isoDateMatch[2]) - 1;
    const day = Number(isoDateMatch[3]);
    targetDate = new Date(year, month, day, 9, 0, 0, 0);
    hasExplicitDate = true;
  } else if (monthDayMatch) {
    const monthIdx = MONTH_INDEX[(monthDayMatch[1] ?? '').toLowerCase()] ?? 0;
    const day = Number(monthDayMatch[2]);
    let year = monthDayMatch[3] ? Number(monthDayMatch[3]) : referenceNow.getFullYear();
    const candidate = new Date(year, monthIdx, day, 9, 0, 0, 0);
    if (!monthDayMatch[3] && candidate.getTime() < referenceNow.getTime() - 24 * 60 * 60 * 1000) {
      year += 1;
    }
    targetDate = new Date(year, monthIdx, day, 9, 0, 0, 0);
    hasExplicitDate = true;
  } else if (/\btomorrow\b/i.test(originalInput)) {
    targetDate = addDays(referenceNow, 1);
    targetDate.setHours(9, 0, 0, 0);
    hasExplicitDate = true;
  } else if (/\btoday\b|\btonight\b/i.test(originalInput)) {
    targetDate = new Date(referenceNow.getTime());
    hasExplicitDate = true;
  } else if (weekdayMatch) {
    const qualifier = (weekdayMatch[1] ?? '').toLowerCase();
    const weekdayName = (weekdayMatch[2] ?? '').toLowerCase();
    const idx = WEEKDAY_INDEX[weekdayName];
    if (idx !== undefined) {
      targetDate = nextWeekdayDate(referenceNow, idx, qualifier === 'next');
      targetDate.setHours(9, 0, 0, 0);
      hasExplicitDate = true;
    }
  } else if (
    /\b(sometime\s+next\s+week|next\s+week|next\s+month|this\s+weekend|soon|later\s+this\s+week|eventually|in\s+a\s+few\s+days)\b/i.test(
      originalInput
    )
  ) {
    isAmbiguousDate = true;
    ambiguityReason =
      'The phrase mentions an approximate timeframe without a specific date. Choose an exact date/time before scheduling.';
  }

  const timeParsed = parseTimeComponent(originalInput);
  const hasExplicitTime = Boolean(timeParsed) || Boolean(relativeOffset && /min|hour|hr/i.test(relativeOffset[2] ?? ''));

  if (timeParsed) {
    if (!targetDate) {
      targetDate = new Date(referenceNow.getTime());
      hasExplicitDate = true;
    }
    if (!relativeOffset || !/min|hour|hr/i.test(relativeOffset[2] ?? '')) {
      targetDate.setHours(timeParsed.hours, timeParsed.minutes, 0, 0);
    }
  }

  // If reminder intent detected without any explicit date, flag as ambiguous so user chooses when
  if (shouldCreateReminder && !hasExplicitDate) {
    isAmbiguousDate = true;
    ambiguityReason =
      ambiguityReason ??
      'Reminder intent detected, but no specific date or time was provided. Please select when to remind you.';
  }

  // Suggest subtle semantic tags from obvious domains (never overrides hashtags)
  const inferredTags = new Set<string>(hashtags);
  if (/\b(work|project|proposal|meeting|client|deadline|sprint)\b/.test(lower)) inferredTags.add('work');
  if (/\b(doctor|gym|workout|run|health|sleep|medicine)\b/.test(lower)) inferredTags.add('health');
  if (/\b(pay|bill|invoice|budget|bank|tax|rent)\b/.test(lower)) inferredTags.add('finance');
  if (/\b(family|mom|dad|friend|birthday|dinner)\b/.test(lower)) inferredTags.add('personal');

  const title = stripLeadingCommandPhrases(originalInput);
  const confidence: 'high' | 'medium' | 'low' =
    hasExplicitDate && (shouldCreateReminder || intent !== 'memory')
      ? 'high'
      : hasExplicitDate || intent !== 'memory'
        ? 'medium'
        : 'low';

  return {
    originalInput,
    intent,
    title,
    content: originalInput,
    scheduledAt: targetDate ? targetDate.toISOString() : null,
    hasExplicitDate,
    hasExplicitTime,
    isAmbiguousDate,
    ambiguityReason,
    suggestedTags: Array.from(inferredTags).slice(0, 6),
    shouldCreateReminder,
    confidence,
    parserSource: 'deterministic',
  };
}

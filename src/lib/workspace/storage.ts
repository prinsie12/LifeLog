import type {
  ContextualSuggestionItem,
  GoalItem,
  NotificationItem,
  ReminderItem,
  TimelineEntryItem,
  WorkspaceState,
} from '@/types/domain';
import { resolveSafeTimeZone } from '@/lib/dates/timezone';

export const WORKSPACE_STORAGE_KEY = 'lifelog.local.workspace.v1';

export function createEmptyWorkspaceState(timezone = 'UTC'): WorkspaceState {
  const safeTz = resolveSafeTimeZone(timezone);
  return {
    version: 1,
    profile: {
      displayName: 'Personal Workspace',
      email: 'local-preview@lifelog.local',
      timezone: safeTz,
    },
    settings: {
      theme: 'system',
      aiEnabled: true,
      audioTranscriptionConsent: false,
      inAppNotificationsEnabled: true,
      webPushEnabled: false,
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      defaultAlertSound: 'pixel_ping',
      customSoundPath: null,
      customSoundUrl: null,
      alertRepeatCount: 2,
      alertDurationSeconds: 15,
      pixelAlertsEnabled: true,
      voiceTranslateDefault: false,
    },
    entries: [],
    reminders: [],
    reminderLogs: [],
    notifications: [],
    suggestions: [],
    goals: [],
    milestones: [],
    dailyReflections: [],
  };
}

/**
 * Generates an opt-in, explicitly user-triggered sample life archive anchored to `now`
 * so users exploring Frontend Preview Mode can immediately test past/present/future
 * timeline browsing, On This Day resurfacing, unfinished activity rescheduling,
 * Life Pulse reminders, Memory Vault, and computed Life Insights.
 *
 * NEVER loaded automatically as fake production stats.
 */
export function createOptInSampleWorkspace(
  current: WorkspaceState,
  now = new Date()
): WorkspaceState {
  const tz = current.profile.timezone;
  const isoAt = (daysOffset: number, hours: number, minutes = 0, yearsOffset = 0) => {
    const d = new Date(now.getTime());
    d.setFullYear(d.getFullYear() + yearsOffset);
    d.setDate(d.getDate() + daysOffset);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  const entries: TimelineEntryItem[] = [
    // Historical "On This Day" — 2 years ago
    {
      id: 'sample-otd-2y',
      type: 'milestone',
      title: 'Signed lease on the studio overlooking the harbor',
      content:
        'Picked up the keys right before sunset. Empty floorboards, two boxes of books, and a quiet promise to build things that matter.',
      status: 'completed',
      startAt: isoAt(0, 17, 30, -2),
      endAt: null,
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: 'Chapters',
      tags: ['home', 'milestone'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(0, 18, 0, -2),
      updatedAt: isoAt(0, 18, 0, -2),
    },
    // Historical "On This Day" — 1 year ago
    {
      id: 'sample-otd-1y',
      type: 'memory',
      title: 'Late-night rain walk after finishing the winter reading list',
      content:
        'Walked 4 km along the riverside with headphones off. Noted down three questions I wanted the coming year to answer.',
      status: 'completed',
      startAt: isoAt(0, 21, 15, -1),
      endAt: null,
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: 'Reflections',
      tags: ['reading', 'clarity', 'walk'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(0, 21, 45, -1),
      updatedAt: isoAt(0, 21, 45, -1),
    },
    // Recent memory — 4 days ago
    {
      id: 'sample-past-memory',
      type: 'memory',
      title: 'Espresso and notebook session at Northern Roasters',
      content:
        'Sketched the architecture for personal knowledge systems and captured notes on keeping daily routines calm and intentional.',
      status: 'completed',
      startAt: isoAt(-4, 9, 30),
      endAt: isoAt(-4, 11, 0),
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: 'Everyday Moments',
      tags: ['coffee', 'focus', 'notes'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-4, 11, 10),
      updatedAt: isoAt(-4, 11, 10),
    },
    // Unfinished past activity — 2 days ago (preserved on original date!)
    {
      id: 'sample-unfinished-1',
      type: 'activity',
      title: 'Organize tax & insurance receipts into annual folder',
      content: 'Gather digital PDFs from Q4 and verify renewal dates before month-end.',
      status: 'planned',
      startAt: isoAt(-2, 14, 0),
      endAt: isoAt(-2, 15, 0),
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: null,
      tags: ['admin', 'finance'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-3, 9, 0),
      updatedAt: isoAt(-3, 9, 0),
    },
    // Unfinished past activity — yesterday
    {
      id: 'sample-unfinished-2',
      type: 'activity',
      title: 'Call dentist to confirm Q1 routine checkup',
      content: 'Ask for an early morning slot in the second week of next month.',
      status: 'in_progress',
      startAt: isoAt(-1, 10, 30),
      endAt: null,
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: null,
      tags: ['health'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-2, 18, 0),
      updatedAt: isoAt(-1, 11, 0),
    },
    // Today — completed morning activity
    {
      id: 'sample-today-1',
      type: 'activity',
      title: '5 km morning run along the park loop',
      content: 'Steady cadence, cool air, felt energized heading into deep work.',
      status: 'completed',
      startAt: isoAt(0, 7, 15),
      endAt: isoAt(0, 8, 0),
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: null,
      tags: ['health', 'running'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-1, 20, 0),
      updatedAt: isoAt(0, 8, 10),
    },
    // Today — in-progress deep work activity
    {
      id: 'sample-today-2',
      type: 'activity',
      title: 'Deep work: design personal yearly review template',
      content: 'Outline quarterly wins, lessons learned, and health/learning anchors.',
      status: 'in_progress',
      startAt: isoAt(0, 10, 0),
      endAt: isoAt(0, 12, 0),
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: null,
      tags: ['focus', 'planning'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(0, 8, 30),
      updatedAt: isoAt(0, 10, 5),
    },
    // Today — evening event
    {
      id: 'sample-today-3',
      type: 'event',
      title: 'Dinner with Maya & Daniel',
      content: 'Catching up after their trip to Kyoto. Bring the printed photo zine.',
      status: 'planned',
      startAt: isoAt(0, 19, 30),
      endAt: isoAt(0, 21, 30),
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: 'People',
      tags: ['friends', 'dinner'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-3, 12, 0),
      updatedAt: isoAt(-3, 12, 0),
    },
    // Future — tomorrow activity
    {
      id: 'sample-future-1',
      type: 'activity',
      title: 'Prep slides & notes for Monday design review',
      content: 'Summarize timeline interactions and edge cases for mobile navigation.',
      status: 'planned',
      startAt: isoAt(1, 15, 0),
      endAt: isoAt(1, 16, 30),
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: null,
      tags: ['work', 'focus'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(0, 9, 0),
      updatedAt: isoAt(0, 9, 0),
    },
    // Future — next week milestone
    {
      id: 'sample-future-2',
      type: 'milestone',
      title: 'Complete 30 consecutive days of daily reflections',
      content: 'Review recurring themes from the past month and highlight standout memories.',
      status: 'planned',
      startAt: isoAt(6, 20, 0),
      endAt: null,
      timezone: tz,
      isAllDay: false,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: 'Chapters',
      tags: ['reflection', 'milestone'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-5, 19, 0),
      updatedAt: isoAt(-5, 19, 0),
    },
    // Future — goal entry
    {
      id: 'sample-future-goal',
      type: 'goal',
      title: 'Run a sub-50 minute 10K this spring',
      content: 'Build consistency with three weekly runs and progressive tempo sessions.',
      status: 'in_progress',
      startAt: isoAt(14, 8, 0),
      endAt: null,
      timezone: tz,
      isAllDay: true,
      isDraft: false,
      hiddenFromOnThisDay: false,
      collection: 'Goals',
      tags: ['health', 'running'],
      attachments: [],
      archivedAt: null,
      createdAt: isoAt(-10, 7, 0),
      updatedAt: isoAt(-1, 8, 0),
    },
  ];

  const reminders: ReminderItem[] = [
    {
      id: 'sample-rem-1',
      entryId: 'sample-today-3',
      title: 'Bring printed photo zine to dinner',
      description: 'Pack it by the front door before leaving at 7:00 PM.',
      scheduledAt: isoAt(0, 18, 45),
      timezone: tz,
      recurrenceRule: null,
      status: 'scheduled',
      source: 'user',
      snoozedUntil: null,
      nextExecutionAt: isoAt(0, 18, 45),
      createdAt: isoAt(-1, 14, 0),
      updatedAt: isoAt(-1, 14, 0),
    },
    {
      id: 'sample-rem-2',
      entryId: null,
      title: 'Evening reflection check-in',
      description: 'Spend 3 minutes capturing one memory and tomorrow’s main focus.',
      scheduledAt: isoAt(0, 21, 0),
      timezone: tz,
      recurrenceRule: 'FREQ=DAILY;INTERVAL=1',
      status: 'scheduled',
      source: 'user',
      snoozedUntil: null,
      nextExecutionAt: isoAt(0, 21, 0),
      createdAt: isoAt(-7, 21, 0),
      updatedAt: isoAt(-7, 21, 0),
    },
    {
      id: 'sample-rem-3',
      entryId: 'sample-future-goal',
      title: 'Weekly 10K training log review',
      description: 'Check weekly mileage and recovery notes.',
      scheduledAt: isoAt(3, 9, 0),
      timezone: tz,
      recurrenceRule: 'FREQ=WEEKLY;INTERVAL=1',
      status: 'scheduled',
      source: 'ai_approved',
      snoozedUntil: null,
      nextExecutionAt: isoAt(3, 9, 0),
      createdAt: isoAt(-3, 9, 0),
      updatedAt: isoAt(-3, 9, 0),
    },
  ];

  const suggestions: ContextualSuggestionItem[] = [
    {
      id: 'sample-sug-1',
      suggestionType: 'contextual_reminder',
      status: 'pending',
      title: 'Follow up on unfinished admin receipts',
      rationale:
        'Based on your planned activity from 2 days ago ("Organize tax & insurance receipts into annual folder"), which is still unfinished.',
      suggestedAt: isoAt(1, 10, 0),
      sourceEntryIds: ['sample-unfinished-1'],
      createdAt: isoAt(0, 9, 0),
    },
    {
      id: 'sample-sug-2',
      suggestionType: 'milestone_check_in',
      status: 'pending',
      title: 'Prepare reflection milestone check-in',
      rationale:
        'Your milestone "Complete 30 consecutive days of daily reflections" is approaching in 6 days.',
      suggestedAt: isoAt(5, 19, 0),
      sourceEntryIds: ['sample-future-2'],
      createdAt: isoAt(0, 9, 5),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'sample-notif-1',
      reminderId: 'sample-rem-1',
      entryId: 'sample-today-3',
      title: 'Upcoming evening event',
      body: 'Dinner with Maya & Daniel is scheduled for 7:30 PM today.',
      actionUrl: '/timeline',
      readAt: null,
      dismissedAt: null,
      createdAt: isoAt(0, 9, 0),
    },
  ];

  const goals: GoalItem[] = [
    {
      id: 'sample-goal-1',
      entryId: 'sample-future-goal',
      title: 'Run a sub-50 minute 10K this spring',
      description: 'Three weekly sessions combining base miles and interval speedwork.',
      status: 'active',
      targetDate: isoAt(45, 0, 0).slice(0, 10),
      progressPercent: 62,
      createdAt: isoAt(-14, 8, 0),
      updatedAt: isoAt(0, 8, 15),
    },
    {
      id: 'sample-goal-2',
      entryId: 'sample-future-2',
      title: 'Build a 30-day daily reflection streak',
      description: 'Capture one memory and one clear intention every evening.',
      status: 'active',
      targetDate: isoAt(6, 0, 0).slice(0, 10),
      progressPercent: 80,
      createdAt: isoAt(-24, 21, 0),
      updatedAt: isoAt(-1, 21, 30),
    },
  ];

  return {
    ...current,
    entries,
    reminders,
    notifications,
    suggestions,
    goals,
  };
}

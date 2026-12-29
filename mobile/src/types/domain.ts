import type { PulseAlertSoundId } from '../lib/alert-sounds';

export type ThemePreference = 'light' | 'dark' | 'system';

export type TimelineEntryType =
  | 'memory'
  | 'activity'
  | 'event'
  | 'goal'
  | 'reflection'
  | 'milestone';

export type TimelineEntryStatus =
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'archived';

export type TimelineViewMode = 'all' | 'day' | 'week' | 'month' | 'year';

export type ReminderStatus = 'scheduled' | 'snoozed' | 'completed' | 'dismissed' | 'cancelled';

export type ReminderSource = 'user' | 'ai_approved';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';

export interface EntryAttachmentItem {
  id: string;
  entryId: string;
  kind: 'image' | 'audio';
  fileName: string;
  mimeType: string;
  uri: string;
  durationSeconds?: number;
  createdAt: string;
}

export interface TimelineEntryItem {
  id: string;
  type: TimelineEntryType;
  title: string;
  content: string;
  status: TimelineEntryStatus;
  startAt: string;
  endAt: string | null;
  timezone: string;
  isAllDay: boolean;
  isDraft: boolean;
  hiddenFromOnThisDay: boolean;
  collection: string | null;
  tags: string[];
  attachments: EntryAttachmentItem[];
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderItem {
  id: string;
  entryId: string | null;
  title: string;
  description: string;
  scheduledAt: string;
  timezone: string;
  recurrenceRule: string | null;
  status: ReminderStatus;
  source: ReminderSource;
  snoozedUntil: string | null;
  nextExecutionAt: string | null;
  deviceNotificationId?: string | null;
  alertSound?: PulseAlertSoundId;
  customSoundPath?: string | null;
  alertRepeatCount?: number;
  alertDurationSeconds?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivePixelAlert {
  id: string;
  reminderId: string | null;
  notificationId: string | null;
  title: string;
  body: string;
  scheduledAt: string;
  alertSound: PulseAlertSoundId;
  customSoundUrl?: string | null;
  alertRepeatCount?: number;
  alertDurationSeconds?: number;
  isPreview?: boolean;
}

export interface ReminderDeliveryLogItem {
  id: string;
  reminderId: string;
  scheduledFor: string;
  channel: 'in_app' | 'web_push' | 'device_local';
  deliveryStatus: 'delivered' | 'failed' | 'deferred';
  deliveryOutcome?:
    | 'delivered'
    | 'provider_accepted'
    | 'deferred'
    | 'retrying'
    | 'permanent_failed'
    | 'expired_subscription';
  attemptCount?: number;
  deliveredAt: string;
}

export interface NotificationItem {
  id: string;
  reminderId: string | null;
  entryId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  dismissedAt: string | null;
  createdAt: string;
}

export interface ContextualSuggestionItem {
  id: string;
  actionType?: string;
  executionStatus?: string;
  status: 'pending' | 'approved' | 'dismissed';
  title: string;
  rationale: string;
  suggestedAt: string;
  sourceEntryIds: string[];
  createdAt: string;
}

export interface MilestoneItem {
  id: string;
  goalId: string | null;
  entryId: string | null;
  title: string;
  status: 'planned' | 'achieved' | 'archived';
  targetDate: string | null;
  achievedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReflectionItem {
  id: string;
  entryId: string | null;
  reflectionDate: string;
  responses: Array<{ prompt: string; answer: string }>;
  moodScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoalItem {
  id: string;
  title: string;
  description: string;
  status: 'active' | 'completed';
  targetDate: string | null;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

export type MobileOnboardingStatus = 'not_started' | 'in_progress' | 'completed';

export type MobileNotificationPermissionStatus =
  | 'unknown'
  | 'granted'
  | 'denied'
  | 'unsupported';

export interface MobileOnboardingState {
  status: MobileOnboardingStatus;
  currentStep: number;
  completedSteps: string[];
  skippedSteps: string[];
  updatedAt: string | null;
  completedAt: string | null;
}

export interface MobileWorkspaceState {
  version: number;
  signedIn: boolean;
  onboardingCompleted: boolean;
  onboardingState?: MobileOnboardingState;
  notificationPermissionStatus?: MobileNotificationPermissionStatus;
  profile: {
    displayName: string;
    email: string;
    timezone: string;
    avatarStoragePath?: string | null;
    avatarPreviewUrl?: string | null;
  };
  settings: {
    theme: ThemePreference;
    aiEnabled: boolean;
    audioTranscriptionConsent: boolean;
    inAppNotificationsEnabled: boolean;
    quietHoursEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
    defaultAlertSound: PulseAlertSoundId;
    customSoundPath: string | null;
    customSoundUrl: string | null;
    alertRepeatCount: number;
    alertDurationSeconds: number;
    pixelAlertsEnabled: boolean;
    voiceTranslateDefault: boolean;
  };
  entries: TimelineEntryItem[];
  reminders: ReminderItem[];
  reminderLogs: ReminderDeliveryLogItem[];
  notifications: NotificationItem[];
  suggestions: ContextualSuggestionItem[];
  goals: GoalItem[];
  milestones: MilestoneItem[];
  dailyReflections: DailyReflectionItem[];
}

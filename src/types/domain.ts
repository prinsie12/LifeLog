import type { PulseAlertSoundId } from '@/lib/pulse/alert-sounds';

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

export type AttachmentKind = 'image' | 'audio';

export type ReminderStatus = 'scheduled' | 'snoozed' | 'completed' | 'dismissed' | 'cancelled';

export type ReminderSource = 'user' | 'ai_approved';

export type DeliveryChannel = 'in_app' | 'web_push' | 'email';

export type DeliveryStatus = 'pending' | 'delivered' | 'failed' | 'retrying';

export type GoalStatus = 'active' | 'completed' | 'archived';

export type MilestoneStatus = 'planned' | 'achieved' | 'archived';

export type AiSuggestionType =
  | 'contextual_reminder'
  | 'follow_up'
  | 'goal_revisit'
  | 'milestone_alert'
  | 'milestone_check_in';

export type AiSuggestionStatus = 'pending' | 'approved' | 'dismissed';

export type TimelineViewMode = 'day' | 'week' | 'month' | 'year';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';

export interface EntryAttachmentItem {
  id: string;
  entryId: string;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Local preview URL (data URL or blob URL in local preview; short-lived signed URL in Supabase mode) */
  previewUrl: string;
  durationMs: number | null;
  createdAt: string;
}

export interface TimelineEntryItem {
  id: string;
  type: TimelineEntryType;
  title: string;
  content: string;
  status: TimelineEntryStatus;
  startAt: string; // UTC ISO string
  endAt: string | null; // UTC ISO string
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
  scheduledAt: string; // UTC ISO string
  timezone: string;
  recurrenceRule: string | null;
  status: ReminderStatus;
  source: ReminderSource;
  snoozedUntil: string | null;
  nextExecutionAt: string | null;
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

export type DeliveryOutcome =
  | 'delivered'
  | 'provider_accepted'
  | 'deferred'
  | 'retrying'
  | 'permanent_failed'
  | 'expired_subscription';

export interface ReminderDeliveryLogItem {
  id: string;
  reminderId: string;
  scheduledFor: string;
  channel: DeliveryChannel;
  deliveryStatus: DeliveryStatus;
  deliveryOutcome?: DeliveryOutcome;
  attemptCount: number;
  deliveredAt: string | null;
  errorMessage: string | null;
}

export interface NotificationItem {
  id: string;
  reminderId: string | null;
  entryId: string | null;
  title: string;
  body: string;
  actionUrl: string | null;
  readAt: string | null;
  dismissedAt: string | null;
  createdAt: string;
}

export interface ContextualSuggestionItem {
  id: string;
  suggestionType: AiSuggestionType;
  actionType?: string;
  executionStatus?: string;
  status: AiSuggestionStatus;
  title: string;
  rationale: string;
  suggestedAt: string; // UTC ISO
  sourceEntryIds: string[];
  createdAt: string;
}

export interface MilestoneItem {
  id: string;
  goalId: string | null;
  entryId: string | null;
  title: string;
  status: MilestoneStatus;
  targetDate: string | null; // YYYY-MM-DD
  achievedAt: string | null; // UTC ISO
  createdAt: string;
  updatedAt: string;
}

export interface DailyReflectionItem {
  id: string;
  entryId: string | null;
  reflectionDate: string; // YYYY-MM-DD
  responses: ReflectionPromptResponse[];
  moodScore: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoalItem {
  id: string;
  entryId: string | null;
  title: string;
  description: string;
  status: GoalStatus;
  targetDate: string | null; // YYYY-MM-DD
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReflectionPromptResponse {
  prompt: string;
  answer: string;
}

export interface WorkspaceProfile {
  displayName: string;
  email: string;
  timezone: string;
}

export interface WorkspaceSettings {
  theme: ThemePreference;
  aiEnabled: boolean;
  audioTranscriptionConsent: boolean;
  inAppNotificationsEnabled: boolean;
  webPushEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  defaultAlertSound?: PulseAlertSoundId;
  customSoundPath?: string | null;
  customSoundUrl?: string | null;
  alertRepeatCount?: number;
  alertDurationSeconds?: number;
  pixelAlertsEnabled?: boolean;
  voiceTranslateDefault?: boolean;
}

export interface WorkspaceState {
  version: number;
  profile: WorkspaceProfile;
  settings: WorkspaceSettings;
  entries: TimelineEntryItem[];
  reminders: ReminderItem[];
  reminderLogs: ReminderDeliveryLogItem[];
  notifications: NotificationItem[];
  suggestions: ContextualSuggestionItem[];
  goals: GoalItem[];
  milestones: MilestoneItem[];
  dailyReflections: DailyReflectionItem[];
}

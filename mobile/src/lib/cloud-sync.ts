import { callMobileDecideSuggestion } from './ai-client';
import {
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
} from './alert-sounds';
import { mobileSupabase } from './supabase';
import type {
  ContextualSuggestionItem,
  DailyReflectionItem,
  EntryAttachmentItem,
  GoalItem,
  MilestoneItem,
  MobileWorkspaceState,
  NotificationItem,
  ReminderDeliveryLogItem,
  ReminderItem,
  ReminderSource,
  ReminderStatus,
  ThemePreference,
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
} from '../types/domain';

const MEDIA_BUCKET = 'lifelog-media';
const SIGNED_URL_EXPIRY_SECONDS = 3600;

const MOBILE_REALTIME_TABLES = [
  'profiles',
  'user_settings',
  'timeline_entries',
  'entry_attachments',
  'entry_tag_assignments',
  'reminders',
  'reminder_logs',
  'notifications',
  'goals',
  'milestones',
  'daily_reflections',
  'ai_suggestions',
] as const;

export async function subscribeMobileWorkspaceRealtime(
  onRemoteChange: () => void
): Promise<() => void> {
  const { supabase, user } = await requireSessionUser();

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerRefresh = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onRemoteChange();
    }, 380);
  };

  let channel = supabase.channel(`lifelog-mobile-sync-${user.id}`);
  for (const table of MOBILE_REALTIME_TABLES) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        filter: `user_id=eq.${user.id}`,
      },
      triggerRefresh
    );
  }

  channel.subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    void supabase.removeChannel(channel);
  };
}

export async function searchMobileTimelineEntries(
  query: string,
  limit = 200
): Promise<string[] | null> {
  const cleaned = query.trim();
  if (!mobileSupabase || cleaned.length < 2) return null;

  const { data, error } = await mobileSupabase.rpc('search_timeline_entries', {
    p_query: cleaned,
    p_limit: limit,
  });

  if (error || !Array.isArray(data)) return null;
  return data
    .map((row: { entry_id?: unknown }) => (typeof row.entry_id === 'string' ? row.entry_id : null))
    .filter((id): id is string => id !== null);
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'file';
}

function toThemePreference(raw: unknown): ThemePreference {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}

export function makeUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function ensureUuid(candidate: string): string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate)
    ? candidate
    : makeUuid();
}

async function requireSessionUser() {
  if (!mobileSupabase) throw new Error('Supabase is not configured.');
  const { data, error } = await mobileSupabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Your session expired. Please sign in again.');
  }
  return { supabase: mobileSupabase, user: data.user };
}

export async function fetchMobileCloudWorkspace(): Promise<MobileWorkspaceState> {
  const { supabase, user } = await requireSessionUser();
  const userId = user.id;

  const [
    profileRes,
    settingsRes,
    entriesRes,
    attachmentsRes,
    tagsRes,
    tagLinksRes,
    remindersRes,
    logsRes,
    notifsRes,
    goalsRes,
    milestonesRes,
    reflectionsRes,
    suggestionsRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('timeline_entries')
      .select('*')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('start_at', { ascending: false }),
    supabase.from('entry_attachments').select('*').eq('user_id', userId),
    supabase.from('entry_tags').select('*').eq('user_id', userId),
    supabase.from('entry_tag_assignments').select('*').eq('user_id', userId),
    supabase
      .from('reminders')
      .select('*')
      .eq('user_id', userId)
      .order('scheduled_at', { ascending: true }),
    supabase
      .from('reminder_logs')
      .select('*')
      .eq('user_id', userId)
      .order('delivered_at', { ascending: false })
      .limit(100),
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .is('dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('goals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('milestones')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('daily_reflections')
      .select('*')
      .eq('user_id', userId)
      .order('reflection_date', { ascending: false })
      .limit(90),
    supabase
      .from('ai_suggestions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (entriesRes.error) throw entriesRes.error;
  if (remindersRes.error) throw remindersRes.error;

  let profileRow = profileRes.data;
  if (!profileRow) {
    const fallbackName = user.email?.split('@')[0]?.trim() || 'LIFELOG Member';
    const created = await supabase
      .from('profiles')
      .insert({ user_id: userId, display_name: fallbackName, timezone: 'UTC' })
      .select('*')
      .single();
    profileRow = created.data;
  }

  let settingsRow = settingsRes.data;
  if (!settingsRow) {
    const created = await supabase
      .from('user_settings')
      .insert({ user_id: userId })
      .select('*')
      .single();
    settingsRow = created.data;
  }

  const tagById = new Map(
    (tagsRes.data ?? []).map((t) => [t.id as string, t.normalized_name as string])
  );
  const tagsByEntry = new Map<string, string[]>();
  for (const link of tagLinksRes.data ?? []) {
    const name = tagById.get(link.tag_id as string);
    if (!name) continue;
    const entryId = link.entry_id as string;
    const list = tagsByEntry.get(entryId) ?? [];
    list.push(name);
    tagsByEntry.set(entryId, list);
  }

  const attachmentsByEntry = new Map<string, EntryAttachmentItem[]>();
  const rawAttachments = attachmentsRes.data ?? [];
  if (rawAttachments.length > 0) {
    const signedResults = await Promise.all(
      rawAttachments.map(async (att) => {
        const { data } = await supabase.storage
          .from(MEDIA_BUCKET)
          .createSignedUrl(att.storage_path as string, SIGNED_URL_EXPIRY_SECONDS);
        return { att, signedUrl: data?.signedUrl ?? '' };
      })
    );
    for (const { att, signedUrl } of signedResults) {
      const entryId = att.entry_id as string;
      const item: EntryAttachmentItem = {
        id: att.id as string,
        entryId,
        kind: att.kind === 'audio' ? 'audio' : 'image',
        fileName: att.file_name as string,
        mimeType: att.mime_type as string,
        uri: signedUrl,
        durationSeconds:
          typeof att.duration_seconds === 'number' ? att.duration_seconds : undefined,
        createdAt: att.created_at as string,
      };
      const list = attachmentsByEntry.get(entryId) ?? [];
      list.push(item);
      attachmentsByEntry.set(entryId, list);
    }
  }

  const entries: TimelineEntryItem[] = (entriesRes.data ?? []).map((row) => ({
    id: row.id as string,
    type: row.type as TimelineEntryType,
    title: row.title as string,
    content: (row.content as string) ?? '',
    status: row.status as TimelineEntryStatus,
    startAt: row.start_at as string,
    endAt: (row.end_at as string | null) ?? null,
    timezone: (row.timezone as string) ?? 'UTC',
    isAllDay: Boolean(row.is_all_day),
    isDraft: Boolean(row.is_draft),
    hiddenFromOnThisDay: Boolean(row.hidden_from_on_this_day),
    collection: (row.collection as string | null) ?? null,
    tags: tagsByEntry.get(row.id as string) ?? [],
    attachments: attachmentsByEntry.get(row.id as string) ?? [],
    archivedAt: (row.archived_at as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));

  const reminders: ReminderItem[] = (remindersRes.data ?? []).map((row) => ({
    id: row.id as string,
    entryId: (row.entry_id as string | null) ?? null,
    title: row.title as string,
    description: (row.description as string) ?? '',
    scheduledAt: row.scheduled_at as string,
    timezone: (row.timezone as string) ?? 'UTC',
    recurrenceRule: (row.recurrence_rule as string | null) ?? null,
    status: row.status as ReminderStatus,
    source: row.source as ReminderSource,
    snoozedUntil: (row.snoozed_until as string | null) ?? null,
    nextExecutionAt: (row.next_execution_at as string | null) ?? null,
    deviceNotificationId: (row.device_notification_id as string | null) ?? null,
    alertSound: normalizePulseAlertSound(row.alert_sound as string | null),
    customSoundPath: (row.custom_sound_path as string | null) ?? null,
    alertRepeatCount: normalizeAlertRepeatCount(
      typeof row.alert_repeat_count === 'number' ? row.alert_repeat_count : 1
    ),
    alertDurationSeconds: normalizeAlertDurationSeconds(
      typeof row.alert_duration_seconds === 'number' ? row.alert_duration_seconds : 15
    ),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));

  const reminderLogs: ReminderDeliveryLogItem[] = (logsRes.data ?? []).map((row) => ({
    id: row.id as string,
    reminderId: row.reminder_id as string,
    scheduledFor: row.scheduled_for as string,
    channel:
      row.channel === 'web_push' || row.channel === 'device_local' ? row.channel : 'in_app',
    deliveryStatus:
      row.delivery_status === 'failed' || row.delivery_status === 'deferred'
        ? row.delivery_status
        : 'delivered',
    deliveryOutcome:
      typeof row.delivery_outcome === 'string'
        ? (row.delivery_outcome as ReminderDeliveryLogItem['deliveryOutcome'])
        : undefined,
    attemptCount: typeof row.attempt_count === 'number' ? row.attempt_count : 1,
    deliveredAt: row.delivered_at as string,
  }));

  const notifications: NotificationItem[] = (notifsRes.data ?? []).map((row) => ({
    id: row.id as string,
    reminderId: (row.reminder_id as string | null) ?? null,
    entryId: (row.entry_id as string | null) ?? null,
    title: row.title as string,
    body: (row.body as string) ?? '',
    readAt: (row.read_at as string | null) ?? null,
    dismissedAt: (row.dismissed_at as string | null) ?? null,
    createdAt: row.created_at as string,
  }));

  const goals: GoalItem[] = (goalsRes.data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string) ?? '',
    status: row.status === 'completed' ? 'completed' : 'active',
    targetDate: (row.target_date as string | null) ?? null,
    progressPercent: Number(row.progress_percent ?? 0),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));

  const milestones: MilestoneItem[] = (milestonesRes.data ?? []).map((row) => ({
    id: row.id as string,
    goalId: (row.goal_id as string | null) ?? null,
    entryId: (row.entry_id as string | null) ?? null,
    title: row.title as string,
    status:
      row.status === 'achieved' || row.status === 'archived'
        ? (row.status as MilestoneItem['status'])
        : 'planned',
    targetDate: (row.target_date as string | null) ?? null,
    achievedAt: (row.achieved_at as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));

  const dailyReflections: DailyReflectionItem[] = (reflectionsRes.data ?? []).map((row) => ({
    id: row.id as string,
    entryId: (row.entry_id as string | null) ?? null,
    reflectionDate: row.reflection_date as string,
    responses: Array.isArray(row.responses)
      ? (row.responses as Array<{ prompt: string; answer: string }>)
      : [],
    moodScore: typeof row.mood_score === 'number' ? row.mood_score : null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));

  const suggestions: ContextualSuggestionItem[] = (suggestionsRes.data ?? []).map((row) => ({
    id: row.id as string,
    actionType: typeof row.action_type === 'string' ? row.action_type : undefined,
    executionStatus: typeof row.execution_status === 'string' ? row.execution_status : undefined,
    status: row.status as ContextualSuggestionItem['status'],
    title: row.title as string,
    rationale: (row.rationale as string) ?? '',
    suggestedAt: row.suggested_at as string,
    sourceEntryIds: Array.isArray(row.source_entry_ids) ? (row.source_entry_ids as string[]) : [],
    createdAt: row.created_at as string,
  }));

  const quietStart = (settingsRow?.quiet_hours_start as string | null) ?? null;
  const quietEnd = (settingsRow?.quiet_hours_end as string | null) ?? null;

  const rawPrefs =
    settingsRow?.preferences &&
    typeof settingsRow.preferences === 'object' &&
    !Array.isArray(settingsRow.preferences)
      ? (settingsRow.preferences as Record<string, unknown>)
      : {};
  const rawOnb =
    rawPrefs.onboarding && typeof rawPrefs.onboarding === 'object'
      ? (rawPrefs.onboarding as Record<string, unknown>)
      : null;
  const rawPerm =
    rawPrefs.notificationPermission && typeof rawPrefs.notificationPermission === 'object'
      ? (rawPrefs.notificationPermission as Record<string, unknown>)
      : null;
  const rawPulse =
    rawPrefs.pulse && typeof rawPrefs.pulse === 'object'
      ? (rawPrefs.pulse as Record<string, unknown>)
      : null;

  const customSoundPath =
    typeof rawPulse?.customSoundPath === 'string' && rawPulse.customSoundPath.trim().length > 0
      ? rawPulse.customSoundPath.trim()
      : null;
  let customSoundUrl: string | null = null;
  if (customSoundPath) {
    try {
      const { data: signedSound } = await supabase.storage
        .from(MEDIA_BUCKET)
        .createSignedUrl(customSoundPath, SIGNED_URL_EXPIRY_SECONDS);
      customSoundUrl = signedSound?.signedUrl ?? null;
    } catch {
      customSoundUrl = null;
    }
  }

  const avatarStoragePath = (profileRow?.avatar_storage_path as string | null) ?? null;
  let avatarPreviewUrl: string | null = null;
  if (avatarStoragePath) {
    try {
      const { data: signedAvatar } = await supabase.storage
        .from(MEDIA_BUCKET)
        .createSignedUrl(avatarStoragePath, SIGNED_URL_EXPIRY_SECONDS);
      avatarPreviewUrl = signedAvatar?.signedUrl ?? null;
    } catch {
      avatarPreviewUrl = null;
    }
  }

  return {
    version: 1,
    signedIn: true,
    onboardingCompleted: Boolean(profileRow?.onboarding_completed_at),
    onboardingState: {
      status: profileRow?.onboarding_completed_at
        ? 'completed'
        : rawOnb?.status === 'in_progress'
          ? 'in_progress'
          : 'not_started',
      currentStep:
        typeof rawOnb?.currentStep === 'number'
          ? Math.max(8, Math.min(16, Math.round(rawOnb.currentStep)))
          : 8,
      completedSteps: Array.isArray(rawOnb?.completedSteps)
        ? (rawOnb.completedSteps.filter((v): v is string => typeof v === 'string'))
        : [],
      skippedSteps: Array.isArray(rawOnb?.skippedSteps)
        ? (rawOnb.skippedSteps.filter((v): v is string => typeof v === 'string'))
        : [],
      updatedAt: typeof rawOnb?.updatedAt === 'string' ? rawOnb.updatedAt : null,
      completedAt:
        typeof rawOnb?.completedAt === 'string'
          ? rawOnb.completedAt
          : ((profileRow?.onboarding_completed_at as string | null) ?? null),
    },
    notificationPermissionStatus:
      rawPerm?.status === 'granted' ||
      rawPerm?.status === 'denied' ||
      rawPerm?.status === 'unsupported'
        ? rawPerm.status
        : 'unknown',
    profile: {
      displayName: (profileRow?.display_name as string) || user.email?.split('@')[0] || 'LIFELOG Member',
      email: user.email ?? '',
      timezone: (profileRow?.timezone as string) || 'UTC',
      avatarStoragePath,
      avatarPreviewUrl,
    },
    settings: {
      theme: toThemePreference(settingsRow?.theme),
      aiEnabled: settingsRow?.ai_enabled !== false,
      audioTranscriptionConsent: Boolean(settingsRow?.audio_transcription_consent),
      inAppNotificationsEnabled: settingsRow?.in_app_notifications_enabled !== false,
      quietHoursEnabled: Boolean(quietStart && quietEnd),
      quietHoursStart: quietStart ? quietStart.slice(0, 5) : '22:00',
      quietHoursEnd: quietEnd ? quietEnd.slice(0, 5) : '07:00',
      defaultAlertSound: normalizePulseAlertSound(
        typeof rawPulse?.defaultAlertSound === 'string' ? rawPulse.defaultAlertSound : 'pixel_ping'
      ),
      customSoundPath,
      customSoundUrl,
      alertRepeatCount: normalizeAlertRepeatCount(
        typeof rawPulse?.alertRepeatCount === 'number' ? rawPulse.alertRepeatCount : 2
      ),
      alertDurationSeconds: normalizeAlertDurationSeconds(
        typeof rawPulse?.alertDurationSeconds === 'number' ? rawPulse.alertDurationSeconds : 15
      ),
      pixelAlertsEnabled: rawPulse?.pixelAlertsEnabled !== false,
      voiceTranslateDefault: Boolean(rawPulse?.voiceTranslateDefault),
    },
    entries,
    reminders,
    reminderLogs,
    notifications,
    suggestions,
    goals,
    milestones,
    dailyReflections,
  };
}

export async function cloudUploadAvatar(
  uri: string,
  mimeType = 'image/jpeg',
  fileName = 'avatar.jpg'
): Promise<{ storagePath: string; signedUrl: string }> {
  const { supabase, user } = await requireSessionUser();
  const safeName = sanitizeFileName(fileName);
  const storagePath = `${user.id}/avatar/${Date.now()}-${safeName}`;
  const resp = await fetch(uri);
  const buffer = await resp.arrayBuffer();
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, buffer, { contentType: mimeType, upsert: true });
  if (error) throw error;
  const { data } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  return { storagePath, signedUrl: data?.signedUrl ?? uri };
}

export async function cloudSaveOnboardingProgress(input: {
  onboardingState: NonNullable<MobileWorkspaceState['onboardingState']>;
  notificationPermissionStatus?: MobileWorkspaceState['notificationPermissionStatus'];
  displayName?: string;
  avatarStoragePath?: string | null;
  timezone?: string;
  theme?: ThemePreference;
  inAppNotificationsEnabled?: boolean;
  aiEnabled?: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
}): Promise<void> {
  const { supabase, user } = await requireSessionUser();

  const { data: settingsRow } = await supabase
    .from('user_settings')
    .select('preferences')
    .eq('user_id', user.id)
    .maybeSingle();

  const existingPrefs =
    settingsRow?.preferences &&
    typeof settingsRow.preferences === 'object' &&
    !Array.isArray(settingsRow.preferences)
      ? { ...(settingsRow.preferences as Record<string, unknown>) }
      : {};
  existingPrefs.onboarding = input.onboardingState;
  if (input.notificationPermissionStatus) {
    existingPrefs.notificationPermission = {
      status: input.notificationPermissionStatus,
      updatedAt: new Date().toISOString(),
    };
  }

  const profilePatch: Record<string, unknown> = {};
  if (input.displayName !== undefined) profilePatch.display_name = input.displayName.trim();
  if (input.timezone !== undefined) profilePatch.timezone = input.timezone;
  if (input.avatarStoragePath !== undefined) {
    profilePatch.avatar_storage_path = input.avatarStoragePath;
  }

  const settingsPatch: Record<string, unknown> = { preferences: existingPrefs };
  if (input.theme !== undefined) settingsPatch.theme = input.theme;
  if (input.inAppNotificationsEnabled !== undefined) {
    settingsPatch.in_app_notifications_enabled = input.inAppNotificationsEnabled;
  }
  if (input.aiEnabled !== undefined) settingsPatch.ai_enabled = input.aiEnabled;
  if (input.quietHoursEnabled !== undefined) {
    settingsPatch.quiet_hours_start = input.quietHoursEnabled
      ? `${input.quietHoursStart ?? '22:00'}:00`
      : null;
    settingsPatch.quiet_hours_end = input.quietHoursEnabled
      ? `${input.quietHoursEnd ?? '07:00'}:00`
      : null;
  }

  const ops: PromiseLike<{ error: unknown }>[] = [
    supabase.from('user_settings').update(settingsPatch).eq('user_id', user.id),
  ];
  if (Object.keys(profilePatch).length > 0) {
    ops.push(supabase.from('profiles').update(profilePatch).eq('user_id', user.id));
  }
  const results = await Promise.all(ops);
  for (const res of results) {
    if (res.error) throw res.error;
  }
}

export async function cloudCompleteOnboarding(input: {
  displayName: string;
  timezone: string;
  theme: ThemePreference;
  inAppNotificationsEnabled: boolean;
  aiEnabled?: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  avatarStoragePath?: string | null;
  onboardingState?: MobileWorkspaceState['onboardingState'];
  notificationPermissionStatus?: MobileWorkspaceState['notificationPermissionStatus'];
}): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase.rpc('complete_user_onboarding', {
    p_display_name: input.displayName.trim(),
    p_timezone: input.timezone,
    p_theme: input.theme,
    p_in_app_notifications_enabled: input.inAppNotificationsEnabled,
    p_web_push_enabled: false,
    p_quiet_hours_start: input.quietHoursEnabled ? `${input.quietHoursStart}:00` : null,
    p_quiet_hours_end: input.quietHoursEnabled ? `${input.quietHoursEnd}:00` : null,
  });
  if (error) throw error;

  const nowIso = new Date().toISOString();
  await cloudSaveOnboardingProgress({
    onboardingState: {
      status: 'completed',
      currentStep: 16,
      completedSteps: input.onboardingState?.completedSteps ?? ['complete'],
      skippedSteps: input.onboardingState?.skippedSteps ?? [],
      updatedAt: nowIso,
      completedAt: nowIso,
    },
    notificationPermissionStatus: input.notificationPermissionStatus,
    avatarStoragePath: input.avatarStoragePath,
    aiEnabled: input.aiEnabled,
  }).catch(() => {
    // Primary atomic RPC already succeeded
  });
  void user;
}

export async function cloudUpdateProfile(patch: {
  displayName?: string;
  timezone?: string;
}): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const row: Record<string, unknown> = {};
  if (patch.displayName !== undefined) row.display_name = patch.displayName.trim();
  if (patch.timezone !== undefined) row.timezone = patch.timezone;
  if (Object.keys(row).length === 0) return;

  const { error } = await supabase.from('profiles').update(row).eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudUpdateSettings(
  next: MobileWorkspaceState['settings']
): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { data: current } = await supabase
    .from('user_settings')
    .select('preferences')
    .eq('user_id', user.id)
    .maybeSingle();

  const existingPrefs =
    current?.preferences &&
    typeof current.preferences === 'object' &&
    !Array.isArray(current.preferences)
      ? (current.preferences as Record<string, unknown>)
      : {};

  const nextPrefs = {
    ...existingPrefs,
    pulse: {
      defaultAlertSound: next.defaultAlertSound,
      customSoundPath: next.customSoundPath,
      alertRepeatCount: normalizeAlertRepeatCount(next.alertRepeatCount),
      alertDurationSeconds: normalizeAlertDurationSeconds(next.alertDurationSeconds),
      pixelAlertsEnabled: next.pixelAlertsEnabled,
      voiceTranslateDefault: next.voiceTranslateDefault,
    },
  };

  const { error } = await supabase
    .from('user_settings')
    .update({
      theme: next.theme,
      ai_enabled: next.aiEnabled,
      audio_transcription_consent: next.audioTranscriptionConsent,
      in_app_notifications_enabled: next.inAppNotificationsEnabled,
      quiet_hours_start: next.quietHoursEnabled ? `${next.quietHoursStart}:00` : null,
      quiet_hours_end: next.quietHoursEnabled ? `${next.quietHoursEnd}:00` : null,
      preferences: nextPrefs,
    })
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudUploadCustomAlertSound(
  uri: string,
  mimeType = 'audio/mp4',
  fileName = 'custom-alert.m4a'
): Promise<{ storagePath: string; signedUrl: string }> {
  const { supabase, user } = await requireSessionUser();
  const safeName = sanitizeFileName(fileName);
  const storagePath = `${user.id}/sounds/${Date.now()}-${safeName}`;
  const resp = await fetch(uri);
  const buffer = await resp.arrayBuffer();
  if (buffer.byteLength > 1_500_000) {
    throw new Error('Custom alert clip must be 1.5 MB or smaller.');
  }
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, buffer, { contentType: mimeType, upsert: true });
  if (error) throw error;

  const { data: signed, error: signErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  if (signErr || !signed?.signedUrl) {
    throw signErr ?? new Error('Unable to generate signed URL for alert sound.');
  }
  return { storagePath, signedUrl: signed.signedUrl };
}

async function syncTags(entryId: string, userId: string, tags: string[]): Promise<void> {
  if (!mobileSupabase) return;
  const normalized = Array.from(
    new Set(tags.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0 && t.length <= 60))
  );
  await mobileSupabase
    .from('entry_tag_assignments')
    .delete()
    .eq('entry_id', entryId)
    .eq('user_id', userId);
  if (normalized.length === 0) return;

  const { data: tagRows, error: tagErr } = await mobileSupabase
    .from('entry_tags')
    .upsert(
      normalized.map((name) => ({ user_id: userId, name, normalized_name: name })),
      { onConflict: 'user_id,normalized_name' }
    )
    .select('id');
  if (tagErr || !tagRows) throw tagErr ?? new Error('Unable to save tags.');

  const { error: assignErr } = await mobileSupabase.from('entry_tag_assignments').insert(
    tagRows.map((row) => ({
      user_id: userId,
      entry_id: entryId,
      tag_id: row.id as string,
    }))
  );
  if (assignErr) throw assignErr;
}

async function uploadLocalMediaAttachment(
  entryId: string,
  userId: string,
  att: EntryAttachmentItem
): Promise<string> {
  if (!mobileSupabase) return att.uri;
  const storagePath = `${userId}/${entryId}/${att.id}-${sanitizeFileName(att.fileName)}`;
  let byteSize = 0;

  if (att.uri.startsWith('file://') || att.uri.startsWith('content://')) {
    const response = await fetch(att.uri);
    const arrayBuffer = await response.arrayBuffer();
    byteSize = arrayBuffer.byteLength;
    const { error: upErr } = await mobileSupabase.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, arrayBuffer, {
        contentType: att.mimeType,
        upsert: true,
      });
    if (upErr) throw upErr;
  }

  const { error: dbErr } = await mobileSupabase.from('entry_attachments').insert({
    id: att.id,
    user_id: userId,
    entry_id: entryId,
    kind: att.kind,
    storage_path: storagePath,
    file_name: att.fileName,
    mime_type: att.mimeType,
    byte_size: byteSize,
    duration_seconds: att.durationSeconds ?? null,
  });
  if (dbErr) throw dbErr;

  const { data: signed } = await mobileSupabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  return signed?.signedUrl ?? att.uri;
}

export async function cloudCreateEntry(
  entry: TimelineEntryItem,
  linkedReminder: ReminderItem | null
): Promise<Map<string, string>> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase.from('timeline_entries').insert({
    id: entry.id,
    user_id: user.id,
    type: entry.type,
    title: entry.title,
    content: entry.content,
    status: entry.status,
    start_at: entry.startAt,
    end_at: entry.endAt,
    timezone: entry.timezone,
    is_all_day: entry.isAllDay,
    is_draft: entry.isDraft,
    hidden_from_on_this_day: entry.hiddenFromOnThisDay,
    collection: entry.collection,
    archived_at: entry.archivedAt,
  });
  if (error) throw error;

  if (entry.tags.length > 0) {
    await syncTags(entry.id, user.id, entry.tags);
  }

  const signedMap = new Map<string, string>();
  for (const att of entry.attachments) {
    const signedUrl = await uploadLocalMediaAttachment(entry.id, user.id, att);
    signedMap.set(att.id, signedUrl);
  }

  if (linkedReminder) {
    await cloudCreateReminder(linkedReminder, null, null);
  }
  return signedMap;
}

export async function cloudUpdateEntry(
  id: string,
  patch: Partial<{
    title: string;
    content: string;
    type: TimelineEntryType;
    status: TimelineEntryStatus;
    startAt: string;
    collection: string | null;
    tags: string[];
    isDraft: boolean;
    archivedAt: string | null;
    hiddenFromOnThisDay: boolean;
  }>
): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.content !== undefined) row.content = patch.content;
  if (patch.type !== undefined) row.type = patch.type;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.startAt !== undefined) row.start_at = patch.startAt;
  if (patch.collection !== undefined) row.collection = patch.collection;
  if (patch.isDraft !== undefined) row.is_draft = patch.isDraft;
  if (patch.archivedAt !== undefined) row.archived_at = patch.archivedAt;
  if (patch.hiddenFromOnThisDay !== undefined) {
    row.hidden_from_on_this_day = patch.hiddenFromOnThisDay;
  }

  if (Object.keys(row).length > 0) {
    const { error } = await supabase
      .from('timeline_entries')
      .update(row)
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) throw error;
  }
  if (patch.tags !== undefined) {
    await syncTags(id, user.id, patch.tags);
  }
}

export async function cloudDeleteAttachment(attachmentId: string): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { data: existing, error: fetchErr } = await supabase
    .from('entry_attachments')
    .select('id, storage_path')
    .eq('id', attachmentId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (fetchErr) throw fetchErr;
  if (!existing) return;

  if (typeof existing.storage_path === 'string' && existing.storage_path.length > 0) {
    const { error: storageErr } = await supabase.storage
      .from(MEDIA_BUCKET)
      .remove([existing.storage_path]);
    if (storageErr) throw storageErr;
  }

  const { error: deleteErr } = await supabase
    .from('entry_attachments')
    .delete()
    .eq('id', attachmentId)
    .eq('user_id', user.id);
  if (deleteErr) throw deleteErr;
}

export async function cloudDeleteEntry(id: string): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { data: attachments } = await supabase
    .from('entry_attachments')
    .select('storage_path')
    .eq('entry_id', id)
    .eq('user_id', user.id);

  if (attachments && attachments.length > 0) {
    await supabase.storage
      .from(MEDIA_BUCKET)
      .remove(attachments.map((a) => a.storage_path as string));
  }

  const { error } = await supabase
    .from('timeline_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudSaveDailyReflection(input: {
  entryId: string;
  reflectionId: string;
  title: string;
  content: string;
  startAt: string;
  timezone: string;
  reflectionDate: string;
  responses: Array<{ prompt: string; answer: string }>;
  moodScore: number | null;
  tags?: string[];
}): Promise<void> {
  const { supabase } = await requireSessionUser();
  const { error } = await supabase.rpc('save_daily_reflection', {
    p_entry_id: input.entryId,
    p_reflection_id: input.reflectionId,
    p_title: input.title,
    p_content: input.content,
    p_start_at: input.startAt,
    p_timezone: input.timezone,
    p_reflection_date: input.reflectionDate,
    p_responses: input.responses,
    p_mood_score: input.moodScore,
    p_tags: input.tags ?? ['reflection', 'daily'],
  });
  if (error) throw error;
}

export async function cloudCreateReminder(
  reminder: ReminderItem,
  notification: NotificationItem | null,
  log: ReminderDeliveryLogItem | null
): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase.from('reminders').insert({
    id: reminder.id,
    user_id: user.id,
    entry_id: reminder.entryId,
    title: reminder.title,
    description: reminder.description,
    scheduled_at: reminder.scheduledAt,
    timezone: reminder.timezone,
    recurrence_rule: reminder.recurrenceRule,
    status: reminder.status,
    source: reminder.source,
    snoozed_until: reminder.snoozedUntil,
    next_execution_at: reminder.nextExecutionAt,
    device_notification_id: reminder.deviceNotificationId ?? null,
    alert_sound: reminder.alertSound ?? 'default',
    custom_sound_path: reminder.customSoundPath ?? null,
    alert_repeat_count: normalizeAlertRepeatCount(reminder.alertRepeatCount),
    alert_duration_seconds: normalizeAlertDurationSeconds(reminder.alertDurationSeconds),
  });
  if (error) throw error;

  if (notification) {
    await supabase.from('notifications').insert({
      id: notification.id,
      user_id: user.id,
      reminder_id: notification.reminderId,
      entry_id: notification.entryId,
      title: notification.title,
      body: notification.body,
    });
  }
  if (log) {
    await supabase.from('reminder_logs').insert({
      id: log.id,
      user_id: user.id,
      reminder_id: log.reminderId,
      scheduled_for: log.scheduledFor,
      channel: log.channel,
      delivery_status: log.deliveryStatus,
      delivered_at: log.deliveredAt,
    });
  }
}

export async function cloudUpdateReminder(
  id: string,
  patch: Record<string, unknown>,
  log?: ReminderDeliveryLogItem | null
): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase
    .from('reminders')
    .update(patch)
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;

  if (log) {
    await supabase.from('reminder_logs').insert({
      id: log.id,
      user_id: user.id,
      reminder_id: log.reminderId,
      scheduled_for: log.scheduledFor,
      channel: log.channel,
      delivery_status: log.deliveryStatus,
      delivered_at: log.deliveredAt,
    });
  }
}

export async function cloudDeleteReminder(id: string): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase
    .from('reminders')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudUpdateSuggestion(
  id: string,
  status: 'approved' | 'dismissed',
  createdReminder?: ReminderItem | null
): Promise<void> {
  if (!createdReminder) {
    const serverRes = await callMobileDecideSuggestion(
      id,
      status === 'approved' ? 'approve' : 'reject'
    );
    if (serverRes.ok) {
      return;
    }
  }

  const { supabase, user } = await requireSessionUser();
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('ai_suggestions')
    .update({
      status,
      execution_status: status === 'approved' ? 'applied' : 'rejected',
      approved_at: status === 'approved' ? nowIso : null,
      applied_at: status === 'approved' ? nowIso : null,
      dismissed_at: status === 'dismissed' ? nowIso : null,
    })
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;

  if (createdReminder) {
    await cloudCreateReminder(createdReminder, null, null);
  }
}

export async function cloudMarkNotificationsRead(id: string | 'all'): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const nowIso = new Date().toISOString();
  let query = supabase.from('notifications').update({ read_at: nowIso }).eq('user_id', user.id);
  if (id === 'all') {
    query = query.is('read_at', null);
  } else {
    query = query.eq('id', id);
  }
  const { error } = await query;
  if (error) throw error;
}

export async function cloudCreateGoal(goal: GoalItem): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase.from('goals').insert({
    id: goal.id,
    user_id: user.id,
    title: goal.title,
    description: goal.description,
    status: goal.status,
    target_date: goal.targetDate,
    progress_percent: goal.progressPercent,
  });
  if (error) throw error;
}

export async function cloudUpdateGoal(id: string, patch: Record<string, unknown>): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase
    .from('goals')
    .update(patch)
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudDeleteGoal(id: string): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase
    .from('goals')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudCreateMilestone(milestone: MilestoneItem): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase.from('milestones').insert({
    id: milestone.id,
    user_id: user.id,
    goal_id: milestone.goalId,
    entry_id: milestone.entryId,
    title: milestone.title,
    status: milestone.status,
    target_date: milestone.targetDate,
    achieved_at: milestone.achievedAt,
  });
  if (error) throw error;
}

export async function cloudUpdateMilestone(
  id: string,
  patch: Record<string, unknown>
): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase
    .from('milestones')
    .update(patch)
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudDeleteMilestone(id: string): Promise<void> {
  const { supabase, user } = await requireSessionUser();
  const { error } = await supabase
    .from('milestones')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function cloudExportPersonalData(): Promise<unknown> {
  const { supabase } = await requireSessionUser();
  const { data, error } = await supabase.functions.invoke('account-lifecycle', {
    body: { action: 'export' },
  });
  if (error) throw error;
  return data;
}

export async function cloudDeleteAccount(confirmation: 'DELETE'): Promise<void> {
  const { supabase } = await requireSessionUser();
  const { data, error } = await supabase.functions.invoke('account-lifecycle', {
    body: { action: 'delete', confirmation },
  });
  if (error) throw error;
  if (!data || (data as { ok?: boolean }).ok !== true) {
    throw new Error('Account deletion did not complete.');
  }
}

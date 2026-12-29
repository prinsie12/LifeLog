'use client';

import {
  ALLOWED_CUSTOM_SOUND_MIME_TYPES,
  MAX_CUSTOM_SOUND_BYTES,
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
  type PulseAlertSoundId,
} from '@/lib/pulse/alert-sounds';
import { createClient } from '@/lib/supabase/client';
import type { Database, Json } from '@/types/database';
import type {
  AiSuggestionStatus,
  AiSuggestionType,
  ContextualSuggestionItem,
  DailyReflectionItem,
  DeliveryOutcome,
  EntryAttachmentItem,
  GoalItem,
  GoalStatus,
  MilestoneItem,
  MilestoneStatus,
  NotificationItem,
  ReflectionPromptResponse,
  ReminderDeliveryLogItem,
  ReminderItem,
  ReminderSource,
  ReminderStatus,
  ThemePreference,
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
  WorkspaceProfile,
  WorkspaceSettings,
  WorkspaceState,
} from '@/types/domain';

const MEDIA_BUCKET = 'lifelog-media';
const SIGNED_URL_EXPIRY_SECONDS = 3600;

const REALTIME_SYNC_TABLES = [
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

export async function subscribeSupabaseWorkspaceRealtime(
  onRemoteChange: () => void,
  onStatusChange?: (status: 'connected' | 'reconnecting') => void
): Promise<() => void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerRefresh = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onRemoteChange();
    }, 380);
  };

  let channel = supabase.channel(`lifelog-web-sync-${userId}`);
  for (const table of REALTIME_SYNC_TABLES) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        filter: `user_id=eq.${userId}`,
      },
      triggerRefresh
    );
  }

  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      onStatusChange?.('connected');
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      onStatusChange?.('reconnecting');
    }
  });

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    void supabase.removeChannel(channel);
  };
}

export async function searchSupabaseTimelineEntries(
  query: string,
  limit = 200
): Promise<string[] | null> {
  const cleaned = query.trim();
  if (cleaned.length < 2) return null;

  const supabase = createClient();
  const { data, error } = await supabase.rpc('search_timeline_entries', {
    p_query: cleaned,
    p_limit: limit,
  });

  if (error || !data) return null;
  return data.map((row) => row.entry_id);
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'file';
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+)/);
  const mime = mimeMatch?.[1] ?? fallbackMime;
  const binary = atob(base64 ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function getAuthenticatedUserId(): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  return data.user.id;
}

export async function fetchSupabaseWorkspaceData(
  baseProfile: WorkspaceProfile,
  baseSettings: WorkspaceSettings
): Promise<WorkspaceState> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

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

  const tagById = new Map((tagsRes.data ?? []).map((t) => [t.id, t.normalized_name]));
  const tagsByEntry = new Map<string, string[]>();
  for (const link of tagLinksRes.data ?? []) {
    const name = tagById.get(link.tag_id);
    if (!name) continue;
    const list = tagsByEntry.get(link.entry_id) ?? [];
    list.push(name);
    tagsByEntry.set(link.entry_id, list);
  }

  // Generate expiring signed URLs for private media attachments (never public URLs)
  const attachmentsByEntry = new Map<string, EntryAttachmentItem[]>();
  const rawAttachments = attachmentsRes.data ?? [];
  if (rawAttachments.length > 0) {
    const signedResults = await Promise.all(
      rawAttachments.map(async (att) => {
        const { data } = await supabase.storage
          .from(MEDIA_BUCKET)
          .createSignedUrl(att.storage_path, SIGNED_URL_EXPIRY_SECONDS);
        return { att, signedUrl: data?.signedUrl ?? '' };
      })
    );

    for (const { att, signedUrl } of signedResults) {
      const item: EntryAttachmentItem = {
        id: att.id,
        entryId: att.entry_id,
        kind: att.kind === 'audio' ? 'audio' : 'image',
        fileName: att.file_name,
        mimeType: att.mime_type,
        sizeBytes: att.byte_size,
        previewUrl: signedUrl,
        durationMs: att.duration_seconds !== null ? att.duration_seconds * 1000 : null,
        createdAt: att.created_at,
      };
      const list = attachmentsByEntry.get(att.entry_id) ?? [];
      list.push(item);
      attachmentsByEntry.set(att.entry_id, list);
    }
  }

  const entries: TimelineEntryItem[] = (entriesRes.data ?? []).map((row) => ({
    id: row.id,
    type: row.type as TimelineEntryType,
    title: row.title,
    content: row.content,
    status: row.status as TimelineEntryStatus,
    startAt: row.start_at,
    endAt: row.end_at,
    timezone: row.timezone,
    isAllDay: row.is_all_day,
    isDraft: row.is_draft,
    hiddenFromOnThisDay: row.hidden_from_on_this_day,
    collection: row.collection,
    tags: tagsByEntry.get(row.id) ?? [],
    attachments: attachmentsByEntry.get(row.id) ?? [],
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const reminders: ReminderItem[] = (remindersRes.data ?? []).map((row) => ({
    id: row.id,
    entryId: row.entry_id,
    title: row.title,
    description: row.description,
    scheduledAt: row.scheduled_at,
    timezone: row.timezone,
    recurrenceRule: row.recurrence_rule,
    status: row.status as ReminderStatus,
    source: row.source as ReminderSource,
    snoozedUntil: row.snoozed_until,
    nextExecutionAt: row.next_execution_at,
    alertSound: normalizePulseAlertSound(row.alert_sound),
    customSoundPath: row.custom_sound_path ?? null,
    alertRepeatCount: normalizeAlertRepeatCount(row.alert_repeat_count),
    alertDurationSeconds: normalizeAlertDurationSeconds(row.alert_duration_seconds),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const reminderLogs: ReminderDeliveryLogItem[] = (logsRes.data ?? []).map((row) => ({
    id: row.id,
    reminderId: row.reminder_id,
    scheduledFor: row.scheduled_for,
    channel:
      row.channel === 'web_push' || row.channel === 'email' ? row.channel : 'in_app',
    deliveryStatus:
      row.delivery_status === 'failed'
        ? 'failed'
        : row.delivery_status === 'deferred'
          ? 'pending'
          : 'delivered',
    deliveryOutcome: (row.delivery_outcome as DeliveryOutcome) ?? 'delivered',
    attemptCount: row.attempt_count ?? 1,
    deliveredAt: row.delivered_at,
    errorMessage: row.error_message,
  }));

  const notifications: NotificationItem[] = (notifsRes.data ?? []).map((row) => ({
    id: row.id,
    reminderId: row.reminder_id,
    entryId: row.entry_id,
    title: row.title,
    body: row.body,
    actionUrl: row.action_url ?? (row.reminder_id ? '/pulse' : row.entry_id ? '/timeline' : null),
    readAt: row.read_at,
    dismissedAt: row.dismissed_at,
    createdAt: row.created_at,
  }));

  const goals: GoalItem[] = (goalsRes.data ?? []).map((row) => ({
    id: row.id,
    entryId: row.entry_id,
    title: row.title,
    description: row.description,
    status: row.status as GoalStatus,
    targetDate: row.target_date,
    progressPercent: row.progress_percent,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const milestones: MilestoneItem[] = (milestonesRes.data ?? []).map((row) => ({
    id: row.id,
    goalId: row.goal_id,
    entryId: row.entry_id,
    title: row.title,
    status:
      row.status === 'achieved' || row.status === 'archived'
        ? (row.status as MilestoneStatus)
        : 'planned',
    targetDate: row.target_date,
    achievedAt: row.achieved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const dailyReflections: DailyReflectionItem[] = (reflectionsRes.data ?? []).map((row) => ({
    id: row.id,
    entryId: row.entry_id,
    reflectionDate: row.reflection_date,
    responses: Array.isArray(row.responses)
      ? (row.responses as unknown as ReflectionPromptResponse[])
      : [],
    moodScore: row.mood_score,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const suggestions: ContextualSuggestionItem[] = (suggestionsRes.data ?? []).map((row) => ({
    id: row.id,
    suggestionType: (row.suggestion_type as AiSuggestionType) || 'contextual_reminder',
    actionType: row.action_type,
    executionStatus: row.execution_status,
    status: row.status as AiSuggestionStatus,
    title: row.title,
    rationale: row.rationale,
    suggestedAt: row.suggested_at,
    sourceEntryIds: row.source_entry_ids ?? [],
    createdAt: row.created_at,
  }));

  const liveProfile: WorkspaceProfile = profileRes.data
    ? {
        displayName: profileRes.data.display_name,
        email: baseProfile.email,
        timezone: profileRes.data.timezone,
      }
    : baseProfile;

  const rawPrefs =
    settingsRes.data?.preferences &&
    typeof settingsRes.data.preferences === 'object' &&
    !Array.isArray(settingsRes.data.preferences)
      ? (settingsRes.data.preferences as Record<string, unknown>)
      : {};
  const rawPulse =
    rawPrefs.pulse && typeof rawPrefs.pulse === 'object' && !Array.isArray(rawPrefs.pulse)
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

  const liveSettings: WorkspaceSettings = settingsRes.data
    ? {
        theme:
          settingsRes.data.theme === 'light' ||
          settingsRes.data.theme === 'dark' ||
          settingsRes.data.theme === 'system'
            ? (settingsRes.data.theme as ThemePreference)
            : baseSettings.theme,
        aiEnabled: settingsRes.data.ai_enabled,
        audioTranscriptionConsent: settingsRes.data.audio_transcription_consent,
        inAppNotificationsEnabled: settingsRes.data.in_app_notifications_enabled,
        webPushEnabled: settingsRes.data.web_push_enabled,
        quietHoursEnabled: Boolean(
          settingsRes.data.quiet_hours_start && settingsRes.data.quiet_hours_end
        ),
        quietHoursStart: settingsRes.data.quiet_hours_start?.slice(0, 5) ?? '22:00',
        quietHoursEnd: settingsRes.data.quiet_hours_end?.slice(0, 5) ?? '07:00',
        defaultAlertSound: normalizePulseAlertSound(
          typeof rawPulse?.defaultAlertSound === 'string'
            ? rawPulse.defaultAlertSound
            : 'pixel_ping'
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
      }
    : baseSettings;

  return {
    version: 1,
    profile: liveProfile,
    settings: liveSettings,
    entries,
    reminders,
    reminderLogs,
    notifications,
    goals,
    milestones,
    dailyReflections,
    suggestions,
  };
}

async function syncEntryTags(entryId: string, userId: string, tags: string[]): Promise<void> {
  const supabase = createClient();
  const normalized = Array.from(
    new Set(tags.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0 && t.length <= 60))
  );

  await supabase
    .from('entry_tag_assignments')
    .delete()
    .eq('entry_id', entryId)
    .eq('user_id', userId);

  if (normalized.length === 0) return;

  const { data: tagRows, error: tagErr } = await supabase
    .from('entry_tags')
    .upsert(
      normalized.map((name) => ({
        user_id: userId,
        name,
        normalized_name: name,
      })),
      { onConflict: 'user_id,normalized_name' }
    )
    .select('id');

  if (tagErr || !tagRows) throw tagErr ?? new Error('Unable to save tags.');

  const { error: assignErr } = await supabase.from('entry_tag_assignments').insert(
    tagRows.map((row) => ({
      user_id: userId,
      entry_id: entryId,
      tag_id: row.id,
    }))
  );
  if (assignErr) throw assignErr;
}

export async function uploadAndRecordAttachment(
  entryId: string,
  attachment: EntryAttachmentItem
): Promise<string> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const storagePath = `${userId}/${entryId}/${attachment.id}-${sanitizeFileName(attachment.fileName)}`;

  if (attachment.previewUrl.startsWith('data:')) {
    const blob = dataUrlToBlob(attachment.previewUrl, attachment.mimeType);
    const { error: uploadErr } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, blob, {
        contentType: attachment.mimeType,
        upsert: true,
      });
    if (uploadErr) throw uploadErr;
  }

  const { error: dbErr } = await supabase.from('entry_attachments').insert({
    id: attachment.id,
    user_id: userId,
    entry_id: entryId,
    kind: attachment.kind,
    storage_path: storagePath,
    file_name: attachment.fileName,
    mime_type: attachment.mimeType,
    byte_size: attachment.sizeBytes,
    duration_seconds:
      attachment.durationMs !== null ? Math.round(attachment.durationMs / 1000) : null,
  });
  if (dbErr) throw dbErr;

  const { data: signed } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  return signed?.signedUrl ?? attachment.previewUrl;
}

export async function persistCreateEntry(
  entry: TimelineEntryItem,
  linkedReminder: ReminderItem | null
): Promise<Map<string, string>> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const { error } = await supabase.from('timeline_entries').insert({
    id: entry.id,
    user_id: userId,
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
    await syncEntryTags(entry.id, userId, entry.tags);
  }

  const signedUrls = new Map<string, string>();
  for (const att of entry.attachments) {
    const signedUrl = await uploadAndRecordAttachment(entry.id, att);
    signedUrls.set(att.id, signedUrl);
  }

  if (linkedReminder) {
    await persistCreateReminder(linkedReminder, null);
  }
  return signedUrls;
}

export async function persistUpdateEntry(
  id: string,
  patch: Partial<{
    type: TimelineEntryType;
    title: string;
    content: string;
    status: TimelineEntryStatus;
    startAt: string;
    endAt: string | null;
    isAllDay: boolean;
    isDraft: boolean;
    collection: string | null;
    hiddenFromOnThisDay: boolean;
    archivedAt: string | null;
    tags: string[];
  }>
): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const rowPatch: Database['public']['Tables']['timeline_entries']['Update'] = {};
  if (patch.type !== undefined) rowPatch.type = patch.type;
  if (patch.title !== undefined) rowPatch.title = patch.title;
  if (patch.content !== undefined) rowPatch.content = patch.content;
  if (patch.status !== undefined) rowPatch.status = patch.status;
  if (patch.startAt !== undefined) rowPatch.start_at = patch.startAt;
  if (patch.endAt !== undefined) rowPatch.end_at = patch.endAt;
  if (patch.isAllDay !== undefined) rowPatch.is_all_day = patch.isAllDay;
  if (patch.isDraft !== undefined) rowPatch.is_draft = patch.isDraft;
  if (patch.collection !== undefined) rowPatch.collection = patch.collection;
  if (patch.hiddenFromOnThisDay !== undefined) {
    rowPatch.hidden_from_on_this_day = patch.hiddenFromOnThisDay;
  }
  if (patch.archivedAt !== undefined) rowPatch.archived_at = patch.archivedAt;

  if (Object.keys(rowPatch).length > 0) {
    const { error } = await supabase
      .from('timeline_entries')
      .update(rowPatch)
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
  }

  if (patch.tags !== undefined) {
    await syncEntryTags(id, userId, patch.tags);
  }
}

export async function persistDeleteAttachment(attachmentId: string): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const { data: existing, error: fetchErr } = await supabase
    .from('entry_attachments')
    .select('id, storage_path')
    .eq('id', attachmentId)
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) return;

  if (existing.storage_path) {
    const { error: storageErr } = await supabase.storage
      .from(MEDIA_BUCKET)
      .remove([existing.storage_path]);
    if (storageErr) throw storageErr;
  }

  const { error: deleteErr } = await supabase
    .from('entry_attachments')
    .delete()
    .eq('id', attachmentId)
    .eq('user_id', userId);
  if (deleteErr) throw deleteErr;
}

export async function persistDeleteEntry(id: string): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const { data: attachments } = await supabase
    .from('entry_attachments')
    .select('storage_path')
    .eq('entry_id', id)
    .eq('user_id', userId);

  if (attachments && attachments.length > 0) {
    await supabase.storage
      .from(MEDIA_BUCKET)
      .remove(attachments.map((a) => a.storage_path));
  }

  const { error } = await supabase
    .from('timeline_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function persistAtomicDailyReflection(input: {
  entryId: string;
  reflectionId: string;
  title: string;
  content: string;
  startAt: string;
  timezone: string;
  reflectionDate: string;
  responses: ReflectionPromptResponse[];
  moodScore: number | null;
  tags?: string[];
}): Promise<{ entryId: string; reflectionId: string }> {
  const supabase = createClient();
  await getAuthenticatedUserId();

  const { data, error } = await supabase.rpc('save_daily_reflection', {
    p_entry_id: input.entryId,
    p_reflection_id: input.reflectionId,
    p_title: input.title,
    p_content: input.content,
    p_start_at: input.startAt,
    p_timezone: input.timezone,
    p_reflection_date: input.reflectionDate,
    p_responses: input.responses as unknown as Json,
    p_mood_score: input.moodScore,
    p_tags: input.tags ?? ['reflection', 'daily'],
  });
  if (error) throw error;
  const first = data?.[0];
  return {
    entryId: first?.entry_id ?? input.entryId,
    reflectionId: first?.reflection_id ?? input.reflectionId,
  };
}

export async function persistCreateReminder(
  reminder: ReminderItem,
  notification: NotificationItem | null
): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const { error } = await supabase.from('reminders').insert({
    id: reminder.id,
    user_id: userId,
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
    alert_sound: reminder.alertSound ?? 'default',
    custom_sound_path: reminder.customSoundPath ?? null,
    alert_repeat_count: normalizeAlertRepeatCount(reminder.alertRepeatCount),
    alert_duration_seconds: normalizeAlertDurationSeconds(reminder.alertDurationSeconds),
  });
  if (error) throw error;

  if (notification) {
    await supabase.from('notifications').insert({
      id: notification.id,
      user_id: userId,
      reminder_id: notification.reminderId,
      entry_id: notification.entryId,
      title: notification.title,
      body: notification.body,
    });
  }
}

export async function persistUpdateReminder(
  id: string,
  patch: Database['public']['Tables']['reminders']['Update'],
  deliveryLog?: ReminderDeliveryLogItem | null
): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const { error } = await supabase
    .from('reminders')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;

  if (deliveryLog) {
    await supabase.from('reminder_logs').insert({
      id: deliveryLog.id,
      user_id: userId,
      reminder_id: deliveryLog.reminderId,
      scheduled_for: deliveryLog.scheduledFor,
      channel: deliveryLog.channel,
      delivery_status: deliveryLog.deliveryStatus === 'failed' ? 'failed' : 'delivered',
      error_message: deliveryLog.errorMessage,
      delivered_at: deliveryLog.deliveredAt ?? new Date().toISOString(),
    });
  }
}

export async function persistPulsePreferences(patch: {
  defaultAlertSound?: PulseAlertSoundId;
  customSoundPath?: string | null;
  alertRepeatCount?: number;
  alertDurationSeconds?: number;
  pixelAlertsEnabled?: boolean;
  voiceTranslateDefault?: boolean;
}): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();

  const { data: current, error: readErr } = await supabase
    .from('user_settings')
    .select('preferences')
    .eq('user_id', userId)
    .maybeSingle();
  if (readErr) throw readErr;

  const existingPrefs =
    current?.preferences &&
    typeof current.preferences === 'object' &&
    !Array.isArray(current.preferences)
      ? (current.preferences as Record<string, unknown>)
      : {};
  const existingPulse =
    existingPrefs.pulse &&
    typeof existingPrefs.pulse === 'object' &&
    !Array.isArray(existingPrefs.pulse)
      ? (existingPrefs.pulse as Record<string, unknown>)
      : {};

  const nextPrefs = {
    ...existingPrefs,
    pulse: {
      ...existingPulse,
      ...(patch.defaultAlertSound !== undefined
        ? { defaultAlertSound: patch.defaultAlertSound }
        : {}),
      ...(patch.customSoundPath !== undefined ? { customSoundPath: patch.customSoundPath } : {}),
      ...(patch.alertRepeatCount !== undefined
        ? { alertRepeatCount: normalizeAlertRepeatCount(patch.alertRepeatCount) }
        : {}),
      ...(patch.alertDurationSeconds !== undefined
        ? { alertDurationSeconds: normalizeAlertDurationSeconds(patch.alertDurationSeconds) }
        : {}),
      ...(patch.pixelAlertsEnabled !== undefined
        ? { pixelAlertsEnabled: patch.pixelAlertsEnabled }
        : {}),
      ...(patch.voiceTranslateDefault !== undefined
        ? { voiceTranslateDefault: patch.voiceTranslateDefault }
        : {}),
    },
  };

  const { error } = await supabase
    .from('user_settings')
    .update({ preferences: nextPrefs as unknown as NonNullable<Json> })
    .eq('user_id', userId);
  if (error) throw error;
}

export async function uploadCustomPulseSoundFile(
  file: File
): Promise<{ storagePath: string; signedUrl: string }> {
  const mime = (file.type || 'audio/mpeg').toLowerCase();
  if (!ALLOWED_CUSTOM_SOUND_MIME_TYPES.has(mime)) {
    throw new Error('Please upload an MP3, WAV, M4A, WebM, or OGG audio clip.');
  }
  if (file.size <= 0 || file.size > MAX_CUSTOM_SOUND_BYTES) {
    throw new Error('Custom alert clip must be 1.5 MB or smaller.');
  }

  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'alert.mp3';
  const storagePath = `${userId}/sounds/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, file, { contentType: mime, upsert: true });
  if (error) throw error;

  const { data: signed, error: signErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
  if (signErr || !signed?.signedUrl) {
    throw signErr ?? new Error('Unable to create signed URL for custom alert sound.');
  }

  await persistPulsePreferences({
    defaultAlertSound: 'custom',
    customSoundPath: storagePath,
  });

  return { storagePath, signedUrl: signed.signedUrl };
}

export async function persistDeleteReminder(id: string): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('reminders')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function persistSuggestionDecision(
  id: string,
  status: 'approved' | 'dismissed',
  createdReminder?: ReminderItem | null
): Promise<void> {
  // Prefer atomic server-side allowlisted suggestion decision endpoint when available
  if (typeof window !== 'undefined' && !createdReminder) {
    const response = await fetch(`/api/ai/suggestions/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: status === 'approved' ? 'approve' : 'reject' }),
    });
    if (response.ok) {
      return;
    }
  }

  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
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
    .eq('user_id', userId);
  if (error) throw error;

  if (createdReminder) {
    await persistCreateReminder(createdReminder, null);
  }
}

export async function persistNotificationUpdate(
  id: string | 'all',
  patch: { read_at?: string; dismissed_at?: string }
): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  let query = supabase.from('notifications').update(patch).eq('user_id', userId);
  if (id !== 'all') {
    query = query.eq('id', id);
  } else {
    query = query.is('read_at', null);
  }
  const { error } = await query;
  if (error) throw error;
}

export async function persistCreateGoal(goal: GoalItem): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase.from('goals').insert({
    id: goal.id,
    user_id: userId,
    entry_id: goal.entryId,
    title: goal.title,
    description: goal.description,
    status: goal.status,
    target_date: goal.targetDate,
    progress_percent: goal.progressPercent,
  });
  if (error) throw error;
}

export async function persistUpdateGoal(
  id: string,
  patch: Database['public']['Tables']['goals']['Update']
): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('goals')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function persistDeleteGoal(id: string): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('goals')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function persistCreateMilestone(milestone: MilestoneItem): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase.from('milestones').insert({
    id: milestone.id,
    user_id: userId,
    goal_id: milestone.goalId,
    entry_id: milestone.entryId,
    title: milestone.title,
    status: milestone.status,
    target_date: milestone.targetDate,
    achieved_at: milestone.achievedAt,
  });
  if (error) throw error;
}

export async function persistUpdateMilestone(
  id: string,
  patch: Database['public']['Tables']['milestones']['Update']
): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('milestones')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function persistDeleteMilestone(id: string): Promise<void> {
  const supabase = createClient();
  const userId = await getAuthenticatedUserId();
  const { error } = await supabase
    .from('milestones')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

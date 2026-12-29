import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/types/database';

const MEDIA_BUCKET = 'lifelog-media';

export interface PersonalDataExportPayload {
  exportVersion: '1.0';
  product: 'LIFELOG';
  exportedAt: string;
  account: {
    id: string;
    email: string | null;
  };
  counts: {
    timelineEntries: number;
    entryAttachments: number;
    entryTags: number;
    reminders: number;
    reminderLogs: number;
    notifications: number;
    notificationSubscriptions: number;
    dailyReflections: number;
    goals: number;
    milestones: number;
    aiSuggestions: number;
    aiEmbeddings: number;
    aiUsageLogs: number;
    aiSummaryCache: number;
    aiRelatedDismissals: number;
  };
  data: {
    profile: Database['public']['Tables']['profiles']['Row'] | null;
    settings: Database['public']['Tables']['user_settings']['Row'] | null;
    timelineEntries: Database['public']['Tables']['timeline_entries']['Row'][];
    entryAttachments: Database['public']['Tables']['entry_attachments']['Row'][];
    entryTags: Database['public']['Tables']['entry_tags']['Row'][];
    entryTagAssignments: Database['public']['Tables']['entry_tag_assignments']['Row'][];
    reminders: Database['public']['Tables']['reminders']['Row'][];
    reminderLogs: Database['public']['Tables']['reminder_logs']['Row'][];
    notifications: Database['public']['Tables']['notifications']['Row'][];
    notificationSubscriptions: Database['public']['Tables']['notification_subscriptions']['Row'][];
    dailyReflections: Database['public']['Tables']['daily_reflections']['Row'][];
    goals: Database['public']['Tables']['goals']['Row'][];
    milestones: Database['public']['Tables']['milestones']['Row'][];
    aiSuggestions: Database['public']['Tables']['ai_suggestions']['Row'][];
    aiEmbeddings: Array<{
      id: string;
      timeline_entry_id: string;
      embedding_model: string;
      embedding_dimensions: number;
      status: string;
      updated_at: string;
    }>;
    aiUsageLogs: Database['public']['Tables']['ai_usage_logs']['Row'][];
    aiSummaryCache: Database['public']['Tables']['ai_summary_cache']['Row'][];
    aiRelatedDismissals: Database['public']['Tables']['ai_related_dismissals']['Row'][];
  };
}

/**
 * Exports all 14 user-owned tables strictly via the caller's RLS-enforced session client.
 * Never uses the privileged admin client for reading user data.
 */
export async function exportUserPersonalData(
  supabase: SupabaseClient<Database>,
  user: { id: string; email?: string | null }
): Promise<PersonalDataExportPayload> {
  const userId = user.id;

  const [
    profileRes,
    settingsRes,
    entriesRes,
    attachmentsRes,
    tagsRes,
    tagAssignmentsRes,
    remindersRes,
    reminderLogsRes,
    notificationsRes,
    subscriptionsRes,
    reflectionsRes,
    goalsRes,
    milestonesRes,
    suggestionsRes,
    embeddingsRes,
    usageLogsRes,
    summaryCacheRes,
    relatedDismissalsRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('timeline_entries')
      .select('*')
      .eq('user_id', userId)
      .order('start_at', { ascending: false }),
    supabase
      .from('entry_attachments')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('entry_tags').select('*').eq('user_id', userId).order('name', { ascending: true }),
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
      .order('delivered_at', { ascending: false }),
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('notification_subscriptions').select('*').eq('user_id', userId),
    supabase
      .from('daily_reflections')
      .select('*')
      .eq('user_id', userId)
      .order('reflection_date', { ascending: false }),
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
      .from('ai_suggestions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('ai_embeddings')
      .select('id, timeline_entry_id, embedding_model, embedding_dimensions, status, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('ai_usage_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('ai_summary_cache')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('ai_related_dismissals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  const errors = [
    profileRes.error,
    settingsRes.error,
    entriesRes.error,
    attachmentsRes.error,
    tagsRes.error,
    tagAssignmentsRes.error,
    remindersRes.error,
    reminderLogsRes.error,
    notificationsRes.error,
    subscriptionsRes.error,
    reflectionsRes.error,
    goalsRes.error,
    milestonesRes.error,
    suggestionsRes.error,
    embeddingsRes.error,
    usageLogsRes.error,
    summaryCacheRes.error,
    relatedDismissalsRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw new Error('Failed to assemble complete personal data export.');
  }

  const timelineEntries = entriesRes.data ?? [];
  const entryAttachments = attachmentsRes.data ?? [];
  const entryTags = tagsRes.data ?? [];
  const entryTagAssignments = tagAssignmentsRes.data ?? [];
  const reminders = remindersRes.data ?? [];
  const reminderLogs = reminderLogsRes.data ?? [];
  const notifications = notificationsRes.data ?? [];
  const notificationSubscriptions = subscriptionsRes.data ?? [];
  const dailyReflections = reflectionsRes.data ?? [];
  const goals = goalsRes.data ?? [];
  const milestones = milestonesRes.data ?? [];
  const aiSuggestions = suggestionsRes.data ?? [];
  const aiEmbeddings = embeddingsRes.data ?? [];
  const aiUsageLogs = usageLogsRes.data ?? [];
  const aiSummaryCache = summaryCacheRes.data ?? [];
  const aiRelatedDismissals = relatedDismissalsRes.data ?? [];

  return {
    exportVersion: '1.0',
    product: 'LIFELOG',
    exportedAt: new Date().toISOString(),
    account: {
      id: userId,
      email: user.email ?? null,
    },
    counts: {
      timelineEntries: timelineEntries.length,
      entryAttachments: entryAttachments.length,
      entryTags: entryTags.length,
      reminders: reminders.length,
      reminderLogs: reminderLogs.length,
      notifications: notifications.length,
      notificationSubscriptions: notificationSubscriptions.length,
      dailyReflections: dailyReflections.length,
      goals: goals.length,
      milestones: milestones.length,
      aiSuggestions: aiSuggestions.length,
      aiEmbeddings: aiEmbeddings.length,
      aiUsageLogs: aiUsageLogs.length,
      aiSummaryCache: aiSummaryCache.length,
      aiRelatedDismissals: aiRelatedDismissals.length,
    },
    data: {
      profile: profileRes.data ?? null,
      settings: settingsRes.data ?? null,
      timelineEntries,
      entryAttachments,
      entryTags,
      entryTagAssignments,
      reminders,
      reminderLogs,
      notifications,
      notificationSubscriptions,
      dailyReflections,
      goals,
      milestones,
      aiSuggestions,
      aiEmbeddings,
      aiUsageLogs,
      aiSummaryCache,
      aiRelatedDismissals,
    },
  };
}

async function listUserBucketPaths(
  admin: SupabaseClient<Database>,
  prefix: string
): Promise<string[]> {
  const collected: string[] = [];
  let offset = 0;
  const pageSize = 100;

  while (true) {
    const { data, error } = await admin.storage.from(MEDIA_BUCKET).list(prefix, {
      limit: pageSize,
      offset,
    });
    if (error || !data || data.length === 0) break;

    for (const item of data) {
      const fullPath = `${prefix}/${item.name}`;
      if (item.id === null) {
        const nested = await listUserBucketPaths(admin, fullPath);
        collected.push(...nested);
      } else {
        collected.push(fullPath);
      }
    }

    if (data.length < pageSize) break;
    offset += pageSize;
  }

  return collected;
}

/**
 * Permanently deletes an authenticated user's private Storage files, revokes active sessions,
 * and deletes the auth.users record (cascading all 14 public.* tables atomically).
 */
export async function deleteAuthenticatedAccount(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<{ removedMediaObjects: number }> {
  const admin = createAdminClient();

  // 1. Collect attachment paths from DB + direct private bucket walk under `${userId}/`
  const [dbPathsRes, bucketPaths] = await Promise.all([
    admin.from('entry_attachments').select('storage_path').eq('user_id', userId),
    listUserBucketPaths(admin, userId),
  ]);

  const allPaths = Array.from(
    new Set([
      ...(dbPathsRes.data ?? [])
        .map((r) => r.storage_path)
        .filter((p) => p.startsWith(`${userId}/`)),
      ...bucketPaths,
    ])
  );

  // Remove private Storage files in safe batches of 100
  for (let i = 0; i < allPaths.length; i += 100) {
    const chunk = allPaths.slice(i, i + 100);
    const { error: removeErr } = await admin.storage.from(MEDIA_BUCKET).remove(chunk);
    if (removeErr) {
      throw new Error('Could not remove private media attachments before account deletion.');
    }
  }

  // 2. Revoke sessions FIRST (Supabase security checklist: deleting a user does not revoke active sessions)
  await supabase.auth.signOut({ scope: 'global' });

  // 3. Delete user from auth.users (ON DELETE CASCADE erases all 14 tables atomically)
  const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);
  if (deleteErr) {
    throw new Error('Could not complete account deletion.');
  }

  return { removedMediaObjects: allPaths.length };
}

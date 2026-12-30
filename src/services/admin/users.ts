import 'server-only';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordAdminAuditLog } from '@/services/admin/audit';

export interface AdminUserDirectoryItem {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  suspended: boolean;
  timezone: string;
  aiEnabled: boolean;
  webPushEnabled: boolean;
  entriesCount: number;
  remindersCount: number;
  attachmentsCount: number;
  storageBytes: number;
  createdAt: string;
  lastSignInAt: string | null;
}

export const adminUserActionSchema = z.object({
  action: z.enum([
    'suspend',
    'unsuspend',
    'resend_verification',
    'grant_admin',
    'revoke_admin',
  ]),
});

export type AdminUserAction = z.infer<typeof adminUserActionSchema>['action'];

/**
 * Privacy-first user directory: returns operational account metadata and aggregate
 * counts ONLY — never selects private memory titles, descriptions, reflections, or files.
 */
export async function listAdminUsers(options?: {
  search?: string;
}): Promise<AdminUserDirectoryItem[]> {
  const admin = createAdminClient();
  const [authRes, profilesRes, settingsRes, entriesRes, remindersRes, attachmentsRes] =
    await Promise.all([
      admin.auth.admin.listUsers({ page: 1, perPage: 300 }),
      admin.from('profiles').select('user_id, display_name, timezone, onboarding_completed_at'),
      admin.from('user_settings').select('user_id, ai_enabled, web_push_enabled'),
      admin.from('timeline_entries').select('user_id'),
      admin.from('reminders').select('user_id'),
      admin.from('entry_attachments').select('user_id, byte_size'),
    ]);

  const profileByUser = new Map((profilesRes.data ?? []).map((p) => [p.user_id, p]));
  const settingsByUser = new Map((settingsRes.data ?? []).map((s) => [s.user_id, s]));

  const entriesCountByUser = new Map<string, number>();
  for (const row of entriesRes.data ?? []) {
    entriesCountByUser.set(row.user_id, (entriesCountByUser.get(row.user_id) ?? 0) + 1);
  }

  const remindersCountByUser = new Map<string, number>();
  for (const row of remindersRes.data ?? []) {
    remindersCountByUser.set(row.user_id, (remindersCountByUser.get(row.user_id) ?? 0) + 1);
  }

  const attachmentsStatsByUser = new Map<string, { count: number; bytes: number }>();
  for (const row of attachmentsRes.data ?? []) {
    const prev = attachmentsStatsByUser.get(row.user_id) ?? { count: 0, bytes: 0 };
    prev.count += 1;
    prev.bytes += Number(row.byte_size) || 0;
    attachmentsStatsByUser.set(row.user_id, prev);
  }

  const nowMs = Date.now();
  let list: AdminUserDirectoryItem[] = (authRes.data?.users ?? []).map((u) => {
    const prof = profileByUser.get(u.id);
    const set = settingsByUser.get(u.id);
    const att = attachmentsStatsByUser.get(u.id) ?? { count: 0, bytes: 0 };
    const appMeta = (u.app_metadata ?? {}) as Record<string, unknown>;
    const bannedUntil = (u as { banned_until?: string | null }).banned_until;
    const isSuspended = Boolean(bannedUntil && new Date(bannedUntil).getTime() > nowMs);

    return {
      id: u.id,
      email: u.email ?? '(no email)',
      displayName: prof?.display_name || u.email?.split('@')[0] || 'LIFELOG User',
      role: appMeta.role === 'admin' ? 'admin' : 'user',
      emailVerified: Boolean(u.email_confirmed_at),
      onboardingCompleted: Boolean(prof?.onboarding_completed_at),
      suspended: isSuspended,
      timezone: prof?.timezone ?? 'UTC',
      aiEnabled: set?.ai_enabled !== false,
      webPushEnabled: Boolean(set?.web_push_enabled),
      entriesCount: entriesCountByUser.get(u.id) ?? 0,
      remindersCount: remindersCountByUser.get(u.id) ?? 0,
      attachmentsCount: att.count,
      storageBytes: att.bytes,
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
    };
  });

  const q = options?.search?.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (item) =>
        item.email.toLowerCase().includes(q) ||
        item.displayName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }

  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function performAdminUserAction(input: {
  adminUserId: string;
  targetUserId: string;
  action: AdminUserAction;
}): Promise<{ message: string }> {
  const { adminUserId, targetUserId, action } = input;

  if (adminUserId === targetUserId && (action === 'suspend' || action === 'revoke_admin')) {
    throw new Error('You cannot suspend or remove admin privileges from your own account.');
  }

  const admin = createAdminClient();
  const { data: targetRes, error: targetErr } = await admin.auth.admin.getUserById(targetUserId);
  if (targetErr || !targetRes.user) {
    throw new Error('Target user account was not found.');
  }

  const targetUser = targetRes.user;
  const currentAppMeta =
    targetUser.app_metadata && typeof targetUser.app_metadata === 'object'
      ? ({ ...targetUser.app_metadata } as Record<string, unknown>)
      : {};

  if (action === 'suspend') {
    const { error } = await admin.auth.admin.updateUserById(targetUserId, {
      ban_duration: '876000h',
    });
    if (error) throw new Error(error.message);
    await recordAdminAuditLog({
      adminUserId,
      action: 'user.suspend',
      targetUserId,
      metadata: { targetEmailDomain: targetUser.email?.split('@')[1] ?? 'unknown' },
    });
    return { message: 'Account suspended.' };
  }

  if (action === 'unsuspend') {
    const { error } = await admin.auth.admin.updateUserById(targetUserId, {
      ban_duration: 'none',
    });
    if (error) throw new Error(error.message);
    await recordAdminAuditLog({
      adminUserId,
      action: 'user.unsuspend',
      targetUserId,
    });
    return { message: 'Account reactivated.' };
  }

  if (action === 'resend_verification') {
    if (!targetUser.email) {
      throw new Error('Account has no email address.');
    }
    if (targetUser.email_confirmed_at) {
      return { message: 'Account email is already verified.' };
    }
    const { error } = await admin.auth.resend({
      type: 'signup',
      email: targetUser.email,
    });
    if (error) throw new Error(error.message);
    await recordAdminAuditLog({
      adminUserId,
      action: 'user.resend_verification',
      targetUserId,
    });
    return { message: 'Verification email resent.' };
  }

  if (action === 'grant_admin') {
    const { error } = await admin.auth.admin.updateUserById(targetUserId, {
      app_metadata: { ...currentAppMeta, role: 'admin' },
    });
    if (error) throw new Error(error.message);
    await recordAdminAuditLog({
      adminUserId,
      action: 'user.grant_admin',
      targetUserId,
    });
    return { message: 'Admin privileges granted.' };
  }

  // revoke_admin
  const { data: allUsers } = await admin.auth.admin.listUsers({ page: 1, perPage: 300 });
  const adminCount = (allUsers?.users ?? []).filter(
    (u) => (u.app_metadata as Record<string, unknown> | undefined)?.role === 'admin'
  ).length;
  if (adminCount <= 1) {
    throw new Error('Cannot revoke admin role from the last remaining administrator.');
  }

  const nextAppMeta = { ...currentAppMeta };
  delete nextAppMeta.role;
  const { error } = await admin.auth.admin.updateUserById(targetUserId, {
    app_metadata: nextAppMeta,
  });
  if (error) throw new Error(error.message);
  await recordAdminAuditLog({
    adminUserId,
    action: 'user.revoke_admin',
    targetUserId,
  });
  return { message: 'Admin privileges revoked.' };
}

import 'server-only';
import { getSupabasePublicConfig } from '@/lib/env';
import { getServerEnv } from '@/lib/env.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getDefaultChatModel, isAiProviderConfigured } from '@/services/ai/provider';
import { getSystemSettings, type SystemSettingsState } from '@/services/admin/system-settings';

export interface AdminSchedulerRunSummary {
  id: string;
  triggerSource: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  claimedCount: number;
  processedCount: number;
  deferredCount: number;
  retriedCount: number;
  failedCount: number;
  errorMessage: string | null;
}

export interface AdminAuditEntry {
  id: string;
  adminUserId: string;
  adminEmail: string;
  action: string;
  targetUserId: string | null;
  targetEmail: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    verifiedUsers: number;
    onboardedUsers: number;
    adminUsers: number;
    activeReminders: number;
    totalEntriesCount: number;
    totalStorageBytes: number;
    aiRequests24h: number;
    aiTokens24h: number;
  };
  health: {
    postgresOk: boolean;
    lastPulseRunAt: string | null;
    lastPulseStatus: string | null;
    vapidConfigured: boolean;
    aiProviderConfigured: boolean;
    aiProviderName: string | null;
    aiModelName: string | null;
  };
  systemSettings: SystemSettingsState;
  recentRuns: AdminSchedulerRunSummary[];
  recentAudits: AdminAuditEntry[];
}

export interface AdminPulseMonitorData {
  runs: AdminSchedulerRunSummary[];
  deliveryBreakdown7d: Record<string, number>;
  totalDeliveries7d: number;
  pushSubscriptions: {
    active: number;
    inactive: number;
  };
  activeScheduledReminders: number;
  snoozedReminders: number;
}

export interface AdminAiOpsData {
  windowDays: 1 | 7 | 30;
  totals: {
    requests: number;
    succeeded: number;
    blocked: number;
    failed: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    avgLatencyMs: number;
  };
  byOperation: Array<{
    operation: string;
    requests: number;
    succeeded: number;
    failed: number;
    totalTokens: number;
    avgLatencyMs: number;
  }>;
  byModel: Array<{
    provider: string;
    model: string;
    requests: number;
    totalTokens: number;
  }>;
  recentErrors: Array<{
    id: string;
    operation: string;
    provider: string;
    model: string;
    status: string;
    errorCode: string | null;
    latencyMs: number;
    createdAt: string;
  }>;
  providerStatus: {
    configured: boolean;
    provider: string | null;
    model: string | null;
  };
}

async function resolveUserEmailMap(): Promise<Map<string, string>> {
  const admin = createAdminClient();
  const map = new Map<string, string>();
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  for (const user of data?.users ?? []) {
    if (user.id && user.email) {
      map.set(user.id, user.email);
    }
  }
  return map;
}

export async function getAdminAuditLogs(limit = 50): Promise<AdminAuditEntry[]> {
  const admin = createAdminClient();
  const [logsRes, emailMap] = await Promise.all([
    admin
      .from('admin_audit_logs')
      .select('id, admin_user_id, action, target_user_id, metadata, created_at')
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(limit, 200))),
    resolveUserEmailMap(),
  ]);

  return (logsRes.data ?? []).map((row) => ({
    id: row.id,
    adminUserId: row.admin_user_id,
    adminEmail: emailMap.get(row.admin_user_id) ?? row.admin_user_id.slice(0, 8),
    action: row.action,
    targetUserId: row.target_user_id,
    targetEmail: row.target_user_id
      ? (emailMap.get(row.target_user_id) ?? row.target_user_id.slice(0, 8))
      : null,
    metadata:
      row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: row.created_at,
  }));
}

export async function getAdminOverviewData(): Promise<AdminOverviewData> {
  const admin = createAdminClient();
  const env = getServerEnv();
  const pub = getSupabasePublicConfig();
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // Strictly operational aggregate/metadata selects — NEVER selects private user titles/content/media
  const [
    authUsersRes,
    profilesRes,
    entriesCountRes,
    activeRemindersRes,
    attachmentsSizeRes,
    ai24hRes,
    recentRunsRes,
    recentAudits,
    systemSettings,
  ] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 500 }),
    admin.from('profiles').select('user_id, onboarding_completed_at'),
    admin.from('timeline_entries').select('id', { count: 'exact', head: true }),
    admin
      .from('reminders')
      .select('id', { count: 'exact', head: true })
      .in('status', ['scheduled', 'snoozed']),
    admin.from('entry_attachments').select('byte_size'),
    admin
      .from('ai_usage_logs')
      .select('total_tokens')
      .gte('created_at', since24h),
    admin
      .from('pulse_scheduler_runs')
      .select(
        'id, trigger_source, status, started_at, finished_at, claimed_count, processed_count, deferred_count, retried_count, failed_count, error_message'
      )
      .order('started_at', { ascending: false })
      .limit(6),
    getAdminAuditLogs(6),
    getSystemSettings(),
  ]);

  const users = authUsersRes.data?.users ?? [];
  const totalUsers = users.length;
  const verifiedUsers = users.filter((u) => Boolean(u.email_confirmed_at)).length;
  const adminUsers = users.filter(
    (u) => (u.app_metadata as Record<string, unknown> | undefined)?.role === 'admin'
  ).length;
  const onboardedUsers = (profilesRes.data ?? []).filter((p) =>
    Boolean(p.onboarding_completed_at)
  ).length;

  const totalStorageBytes = (attachmentsSizeRes.data ?? []).reduce(
    (acc, row) => acc + (Number(row.byte_size) || 0),
    0
  );

  const aiRows = ai24hRes.data ?? [];
  const aiRequests24h = aiRows.length;
  const aiTokens24h = aiRows.reduce((acc, row) => acc + (Number(row.total_tokens) || 0), 0);

  const recentRuns: AdminSchedulerRunSummary[] = (recentRunsRes.data ?? []).map((r) => ({
    id: r.id,
    triggerSource: r.trigger_source,
    status: r.status,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    claimedCount: r.claimed_count,
    processedCount: r.processed_count,
    deferredCount: r.deferred_count,
    retriedCount: r.retried_count,
    failedCount: r.failed_count,
    errorMessage: r.error_message,
  }));

  const aiConfigured = isAiProviderConfigured();
  const aiProviderName = env.AI_PROVIDER ?? null;
  const aiModelName = aiProviderName
    ? (env.AI_MODEL ?? env.AI_MODEL_DEFAULT ?? getDefaultChatModel(aiProviderName))
    : null;

  return {
    kpis: {
      totalUsers,
      verifiedUsers,
      onboardedUsers,
      adminUsers,
      activeReminders: activeRemindersRes.count ?? 0,
      totalEntriesCount: entriesCountRes.count ?? 0,
      totalStorageBytes,
      aiRequests24h,
      aiTokens24h,
    },
    health: {
      postgresOk: !profilesRes.error && !entriesCountRes.error,
      lastPulseRunAt: recentRuns[0]?.startedAt ?? null,
      lastPulseStatus: recentRuns[0]?.status ?? null,
      vapidConfigured: Boolean(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && pub
      ),
      aiProviderConfigured: aiConfigured,
      aiProviderName,
      aiModelName,
    },
    systemSettings,
    recentRuns,
    recentAudits,
  };
}

export async function getAdminPulseMonitorData(): Promise<AdminPulseMonitorData> {
  const admin = createAdminClient();
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [runsRes, logsRes, pushRes, scheduledRes, snoozedRes] = await Promise.all([
    admin
      .from('pulse_scheduler_runs')
      .select(
        'id, trigger_source, status, started_at, finished_at, claimed_count, processed_count, deferred_count, retried_count, failed_count, error_message'
      )
      .order('started_at', { ascending: false })
      .limit(35),
    admin
      .from('reminder_logs')
      .select('delivery_outcome, delivery_status')
      .gte('created_at', since7d),
    admin.from('notification_subscriptions').select('id, is_active'),
    admin
      .from('reminders')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'scheduled'),
    admin
      .from('reminders')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'snoozed'),
  ]);

  const runs: AdminSchedulerRunSummary[] = (runsRes.data ?? []).map((r) => ({
    id: r.id,
    triggerSource: r.trigger_source,
    status: r.status,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    claimedCount: r.claimed_count,
    processedCount: r.processed_count,
    deferredCount: r.deferred_count,
    retriedCount: r.retried_count,
    failedCount: r.failed_count,
    errorMessage: r.error_message,
  }));

  const breakdown: Record<string, number> = {
    delivered: 0,
    provider_accepted: 0,
    deferred: 0,
    retrying: 0,
    permanent_failed: 0,
    expired_subscription: 0,
  };
  const logRows = logsRes.data ?? [];
  for (const row of logRows) {
    const key = row.delivery_outcome || row.delivery_status || 'delivered';
    breakdown[key] = (breakdown[key] ?? 0) + 1;
  }

  const pushRows = pushRes.data ?? [];
  const activePush = pushRows.filter((r) => r.is_active).length;

  return {
    runs,
    deliveryBreakdown7d: breakdown,
    totalDeliveries7d: logRows.length,
    pushSubscriptions: {
      active: activePush,
      inactive: pushRows.length - activePush,
    },
    activeScheduledReminders: scheduledRes.count ?? 0,
    snoozedReminders: snoozedRes.count ?? 0,
  };
}

export async function getAdminAiOpsData(windowDays: 1 | 7 | 30 = 7): Promise<AdminAiOpsData> {
  const admin = createAdminClient();
  const env = getServerEnv();
  const sinceIso = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

  // Strictly operational metadata — ai_usage_logs NEVER stores user prompts or memory content
  const { data } = await admin
    .from('ai_usage_logs')
    .select(
      'id, operation, provider, model, status, prompt_tokens, completion_tokens, total_tokens, latency_ms, error_code, created_at'
    )
    .gte('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(1000);

  const rows = data ?? [];
  let succeeded = 0;
  let blocked = 0;
  let failed = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalTokens = 0;
  let latencySum = 0;

  const opMap = new Map<
    string,
    { requests: number; succeeded: number; failed: number; totalTokens: number; latencySum: number }
  >();
  const modelMap = new Map<string, { provider: string; model: string; requests: number; totalTokens: number }>();

  for (const r of rows) {
    if (r.status === 'succeeded') succeeded += 1;
    else if (r.status === 'blocked') blocked += 1;
    else failed += 1;

    promptTokens += r.prompt_tokens || 0;
    completionTokens += r.completion_tokens || 0;
    totalTokens += r.total_tokens || 0;
    latencySum += r.latency_ms || 0;

    const op = opMap.get(r.operation) ?? {
      requests: 0,
      succeeded: 0,
      failed: 0,
      totalTokens: 0,
      latencySum: 0,
    };
    op.requests += 1;
    if (r.status === 'succeeded') op.succeeded += 1;
    else op.failed += 1;
    op.totalTokens += r.total_tokens || 0;
    op.latencySum += r.latency_ms || 0;
    opMap.set(r.operation, op);

    const mKey = `${r.provider}::${r.model}`;
    const mEntry = modelMap.get(mKey) ?? {
      provider: r.provider,
      model: r.model,
      requests: 0,
      totalTokens: 0,
    };
    mEntry.requests += 1;
    mEntry.totalTokens += r.total_tokens || 0;
    modelMap.set(mKey, mEntry);
  }

  const aiProviderName = env.AI_PROVIDER ?? null;
  const aiModelName = aiProviderName
    ? (env.AI_MODEL ?? env.AI_MODEL_DEFAULT ?? getDefaultChatModel(aiProviderName))
    : null;

  return {
    windowDays,
    totals: {
      requests: rows.length,
      succeeded,
      blocked,
      failed,
      promptTokens,
      completionTokens,
      totalTokens,
      avgLatencyMs: rows.length > 0 ? Math.round(latencySum / rows.length) : 0,
    },
    byOperation: Array.from(opMap.entries())
      .map(([operation, stat]) => ({
        operation,
        requests: stat.requests,
        succeeded: stat.succeeded,
        failed: stat.failed,
        totalTokens: stat.totalTokens,
        avgLatencyMs: stat.requests > 0 ? Math.round(stat.latencySum / stat.requests) : 0,
      }))
      .sort((a, b) => b.requests - a.requests),
    byModel: Array.from(modelMap.values()).sort((a, b) => b.requests - a.requests),
    recentErrors: rows
      .filter((r) => r.status !== 'succeeded')
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        operation: r.operation,
        provider: r.provider,
        model: r.model,
        status: r.status,
        errorCode: r.error_code,
        latencyMs: r.latency_ms,
        createdAt: r.created_at,
      })),
    providerStatus: {
      configured: isAiProviderConfigured(),
      provider: aiProviderName,
      model: aiModelName,
    },
  };
}

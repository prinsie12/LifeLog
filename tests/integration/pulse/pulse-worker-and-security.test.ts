import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database';

function loadEnvLocalIfPresent(): void {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;

    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key] && value) {
        process.env[key] = value;
      }
    }
  }
}

loadEnvLocalIfPresent();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const HAS_LIVE_SUPABASE = Boolean(
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && SUPABASE_SECRET_KEY
);

const describeLive = HAS_LIVE_SUPABASE ? describe : describe.skip;

describeLive('Live LIFE PULSE Worker Authentication, End-to-End Execution & Security', () => {
  let adminClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let anonClient: SupabaseClient<Database>;

  let userAId = '';
  let userBId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailA = `lifelog-pulse-int-a-${suffix}@example.com`;
  const emailB = `lifelog-pulse-int-b-${suffix}@example.com`;
  const password = `LifeLogPulseInt!${suffix}`;
  const workerUrl = `${SUPABASE_URL}/functions/v1/lifelog-pulse`;

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const createdA = await adminClient.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    if (createdA.error || !createdA.data.user) {
      throw new Error(`Failed creating Account A: ${createdA.error?.message}`);
    }
    userAId = createdA.data.user.id;

    const createdB = await adminClient.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    if (createdB.error || !createdB.data.user) {
      throw new Error(`Failed creating Account B: ${createdB.error?.message}`);
    }
    userBId = createdB.data.user.id;

    clientA = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await clientA.auth.signInWithPassword({ email: emailA, password });

    clientB = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await clientB.auth.signInWithPassword({ email: emailB, password });

    anonClient = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }, 30_000);

  afterAll(async () => {
    if (!adminClient) return;
    if (userAId) await adminClient.auth.admin.deleteUser(userAId);
    if (userBId) await adminClient.auth.admin.deleteUser(userBId);
  }, 30_000);

  it('blocks unauthenticated, invalid-token, and normal end-user JWT calls to lifelog-pulse', async () => {
    const noAuth = await fetch(workerUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ triggerSource: 'test' }),
    });
    expect(noAuth.status).toBe(401);

    const wrongToken = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Lifelog-Pulse-Token': 'not-a-valid-vault-token-12345',
      },
      body: JSON.stringify({ triggerSource: 'test' }),
    });
    expect(wrongToken.status).toBe(401);

    // End-user JWT must NOT be authorized to trigger the privileged worker
    const { data: sessA } = await clientA.auth.getSession();
    const userJwtCall = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessA.session!.access_token}`,
      },
      body: JSON.stringify({ triggerSource: 'test' }),
    });
    expect(userJwtCall.status).toBe(401);
  }, 15_000);

  it('blocks anon and authenticated roles from executing worker RPCs or reading pulse_scheduler_runs', async () => {
    const authClaim = await clientA.rpc('claim_due_reminders', { p_batch_size: 5 });
    expect(authClaim.error).not.toBeNull();

    const anonClaim = await anonClient.rpc('claim_due_reminders', { p_batch_size: 5 });
    expect(anonClaim.error).not.toBeNull();

    const authVerify = await clientA.rpc('verify_pulse_worker_token', {
      p_token: 'some-random-token-123456',
    });
    expect(authVerify.error).not.toBeNull();

    const authRuns = await clientA.from('pulse_scheduler_runs').select('*');
    expect(authRuns.error !== null || (authRuns.data?.length ?? 0) === 0).toBe(true);

    const anonRuns = await anonClient.from('pulse_scheduler_runs').select('*');
    expect(anonRuns.error !== null || (anonRuns.data?.length ?? 0) === 0).toBe(true);
  });

  it('enforces cross-account ownership on notification_subscriptions and auto-revokes expired subscriptions', async () => {
    const endpoint = `https://fcm.googleapis.com/fcm/send/test-sub-${suffix}`;
    const subRes = await clientA
      .from('notification_subscriptions')
      .insert({
        user_id: userAId,
        channel: 'web_push',
        endpoint,
        keys: { p256dh: 'test-p256dh-key-123456', auth: 'test-auth-key-1234' },
        device_label: 'Chrome Test',
      })
      .select('id')
      .single();
    expect(subRes.error).toBeNull();
    const subId = subRes.data!.id;

    // Account B cannot read or revoke Account A's push subscription
    const readB = await clientB.from('notification_subscriptions').select('*').eq('id', subId);
    expect(readB.data).toEqual([]);
    const revokeB = await clientB
      .from('notification_subscriptions')
      .update({ is_active: false })
      .eq('id', subId)
      .select('id');
    expect(revokeB.data ?? []).toEqual([]);

    // Worker logs a 410 expired_subscription -> automatically marks is_active = false & revoked_at
    const remRes = await clientA
      .from('reminders')
      .insert({
        user_id: userAId,
        title: 'Push expiry check',
        scheduled_at: new Date(Date.now() + 3_600_000).toISOString(),
        next_execution_at: new Date(Date.now() + 3_600_000).toISOString(),
        status: 'scheduled',
      })
      .select('id')
      .single();
    expect(remRes.error).toBeNull();

    const { error: recErr } = await adminClient.rpc('record_push_delivery_result', {
      p_user_id: userAId,
      p_reminder_id: remRes.data!.id,
      p_subscription_id: subId,
      p_occurrence_key: `rem:${remRes.data!.id}:${Date.now()}`,
      p_occurrence_at: new Date().toISOString(),
      p_outcome: 'expired_subscription',
      p_attempt_count: 1,
      p_provider_status_code: 410,
      p_error_message: 'Subscription gone (410)',
    });
    expect(recErr).toBeNull();

    const { data: subAfter } = await clientA
      .from('notification_subscriptions')
      .select('is_active, revoked_at, failure_count')
      .eq('id', subId)
      .single();
    expect(subAfter?.is_active).toBe(false);
    expect(subAfter?.revoked_at).not.toBeNull();
    expect(subAfter?.failure_count).toBe(1);
  });

  it('executes due one-time and recurring reminders via live lifelog-pulse worker and respects quiet hours', async () => {
    // Ensure Account A has UTC timezone and quiet hours OFF initially
    await clientA.from('profiles').update({ timezone: 'UTC' }).eq('user_id', userAId);
    await clientA
      .from('user_settings')
      .update({
        in_app_notifications_enabled: true,
        web_push_enabled: false,
        quiet_hours_start: null,
        quiet_hours_end: null,
      })
      .eq('user_id', userAId);

    const pastIso = new Date(Date.now() - 120_000).toISOString();
    const oneTimeId = crypto.randomUUID();
    const recurringId = crypto.randomUUID();

    await clientA.from('reminders').insert([
      {
        id: oneTimeId,
        user_id: userAId,
        title: 'Stage N2 Live One-Time',
        description: 'Should complete cleanly via Edge Function',
        scheduled_at: pastIso,
        next_execution_at: pastIso,
        timezone: 'UTC',
        status: 'scheduled',
      },
      {
        id: recurringId,
        user_id: userAId,
        title: 'Stage N2 Live Daily',
        description: 'Should advance next_execution_at cleanly',
        scheduled_at: pastIso,
        next_execution_at: pastIso,
        recurrence_rule: 'FREQ=DAILY;INTERVAL=1',
        timezone: 'UTC',
        status: 'scheduled',
      },
    ]);

    const res = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
      },
      body: JSON.stringify({ triggerSource: 'test', batchSize: 50 }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; processed: number };
    expect(body.ok).toBe(true);
    expect(body.processed).toBeGreaterThanOrEqual(2);

    const { data: oneTimeAfter } = await clientA
      .from('reminders')
      .select('status, next_execution_at, last_processed_at, processing_state')
      .eq('id', oneTimeId)
      .single();
    expect(oneTimeAfter?.status).toBe('completed');
    expect(oneTimeAfter?.next_execution_at).toBeNull();
    expect(oneTimeAfter?.last_processed_at).not.toBeNull();
    expect(oneTimeAfter?.processing_state).toBe('idle');

    const { data: recAfter } = await clientA
      .from('reminders')
      .select('status, next_execution_at, last_processed_at')
      .eq('id', recurringId)
      .single();
    expect(recAfter?.status).toBe('scheduled');
    expect(new Date(recAfter!.next_execution_at!).getTime()).toBeGreaterThan(Date.now());

    // Notifications created idempotently (exactly 1 per reminder)
    const { data: notifs } = await clientA
      .from('notifications')
      .select('reminder_id, occurrence_key')
      .in('reminder_id', [oneTimeId, recurringId]);
    expect(notifs?.length).toBe(2);
    expect(notifs?.every((n) => typeof n.occurrence_key === 'string')).toBe(true);

    // Quiet hours deferral via live worker: set quiet hours window covering current UTC hour
    const nowUtcHour = new Date().getUTCHours();
    const startH = String((nowUtcHour + 23) % 24).padStart(2, '0');
    const endH = String((nowUtcHour + 2) % 24).padStart(2, '0');
    await clientA
      .from('user_settings')
      .update({ quiet_hours_start: `${startH}:00`, quiet_hours_end: `${endH}:00` })
      .eq('user_id', userAId);

    const quietRemId = crypto.randomUUID();
    await clientA.from('reminders').insert({
      id: quietRemId,
      user_id: userAId,
      title: 'Stage N2 Quiet Hours Test',
      scheduled_at: pastIso,
      next_execution_at: pastIso,
      timezone: 'UTC',
      status: 'scheduled',
    });

    const quietRun = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
      },
      body: JSON.stringify({ triggerSource: 'test', batchSize: 50 }),
    });
    expect(quietRun.status).toBe(200);

    // Poll briefly in case live 1-minute pg_cron tick was mid-flight processing the claim
    let quietAfter: {
      status: string;
      processing_state: string;
      deferred_until: string | null;
      active_occurrence_at: string | null;
      attempt_count: number;
    } | null = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const { data } = await clientA
        .from('reminders')
        .select('status, processing_state, deferred_until, active_occurrence_at, attempt_count')
        .eq('id', quietRemId)
        .single();
      quietAfter = data;
      if (quietAfter?.processing_state === 'deferred') break;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    expect(quietAfter?.status).toBe('scheduled');
    expect(quietAfter?.processing_state).toBe('deferred');
    expect(quietAfter?.deferred_until).not.toBeNull();
    expect(new Date(quietAfter!.deferred_until!).getTime()).toBeGreaterThan(Date.now());
    expect(quietAfter?.active_occurrence_at).not.toBeNull();
    expect(quietAfter?.attempt_count).toBe(0);

    // Zero notifications fired while deferred in quiet hours
    const { data: quietNotifs } = await clientA
      .from('notifications')
      .select('id')
      .eq('reminder_id', quietRemId);
    expect(quietNotifs).toEqual([]);
  }, 30_000);
});

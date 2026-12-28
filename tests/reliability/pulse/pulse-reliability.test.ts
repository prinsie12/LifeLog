import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildOccurrenceKey } from '@/lib/pulse/engine';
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

describeLive('LIFE PULSE Reliability Suite — Concurrency, Crash Recovery, Idempotency & Retries', () => {
  let adminClient: SupabaseClient<Database>;
  let userClient: SupabaseClient<Database>;
  let userId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `lifelog-pulse-rel-${suffix}@example.com`;
  const password = `LifeLogPulseRel!${suffix}`;

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const created = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (created.error || !created.data.user) {
      throw new Error(`Failed creating reliability test user: ${created.error?.message}`);
    }
    userId = created.data.user.id;

    userClient = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await userClient.auth.signInWithPassword({ email, password });
  }, 30_000);

  afterAll(async () => {
    if (!adminClient || !userId) return;
    await adminClient.auth.admin.deleteUser(userId);
  }, 30_000);

  it('prevents duplicate claims when 5 concurrent workers race via FOR UPDATE SKIP LOCKED', async () => {
    const remId = crypto.randomUUID();
    const dueIso = new Date(Date.now() - 600_000).toISOString();

    const ins = await userClient.from('reminders').insert({
      id: remId,
      user_id: userId,
      title: 'Concurrency race reminder',
      scheduled_at: dueIso,
      next_execution_at: dueIso,
      status: 'scheduled',
    });
    expect(ins.error).toBeNull();

    // 5 concurrent worker calls at the exact same instant
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        adminClient.rpc('claim_due_reminders', {
          p_batch_size: 25,
          p_lease_seconds: 120,
        })
      )
    );

    const winners = results.flatMap((res) =>
      (res.data ?? []).filter((row) => row.reminder_id === remId)
    );
    expect(winners.length).toBe(1);

    // Cleanly mark dismissed so it doesn't interfere with subsequent tests
    await userClient.from('reminders').update({ status: 'dismissed' }).eq('id', remId);
  }, 20_000);

  it('enforces bounded batch sizes and ignores completed/dismissed/cancelled reminders', async () => {
    const dueIso = new Date(Date.now() - 500_000).toISOString();
    const ids: string[] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const closedId: string = crypto.randomUUID();

    await userClient.from('reminders').insert([
      ...ids.map((id, idx) => ({
        id,
        user_id: userId,
        title: `Batch item ${idx + 1}`,
        scheduled_at: dueIso,
        next_execution_at: dueIso,
        status: 'scheduled',
      })),
      {
        id: closedId,
        user_id: userId,
        title: 'Dismissed item must never be claimed',
        scheduled_at: dueIso,
        next_execution_at: dueIso,
        status: 'dismissed',
      },
    ]);

    const batch1 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 2,
      p_lease_seconds: 120,
    });
    expect(batch1.error).toBeNull();
    const claimed1 = (batch1.data ?? []).filter((r) => ids.includes(r.reminder_id));
    expect(claimed1.length).toBeLessThanOrEqual(2);
    expect((batch1.data ?? []).some((r) => r.reminder_id === closedId)).toBe(false);

    const batch2 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 10,
      p_lease_seconds: 120,
    });
    const claimed2 = (batch2.data ?? []).filter((r) => ids.includes(r.reminder_id));

    const totalUnique = new Set([...claimed1, ...claimed2].map((r) => r.reminder_id));
    expect(totalUnique.size).toBe(3);

    await userClient.from('reminders').update({ status: 'dismissed' }).in('id', ids);
  }, 20_000);

  it('recovers expired claims after worker crash, fences stale claim tokens, and enforces DB notification idempotency', async () => {
    const remId = crypto.randomUUID();
    const t0 = new Date('2026-06-15T10:00:00.000Z');
    const dueIso = new Date('2026-06-15T09:59:00.000Z').toISOString();
    const occurrenceKey = buildOccurrenceKey(remId, dueIso);

    await userClient.from('reminders').insert({
      id: remId,
      user_id: userId,
      title: 'Crash recovery test',
      scheduled_at: dueIso,
      next_execution_at: dueIso,
      status: 'scheduled',
    });

    // 1. Worker 1 claims with 15-second lease at t0, then crashes before completing
    const claim1 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 15,
      p_now: t0.toISOString(),
    });
    const w1Row = (claim1.data ?? []).find((r) => r.reminder_id === remId);
    expect(w1Row).toBeTruthy();
    const staleToken = w1Row!.claim_token;

    // 2. Worker 2 tries at t0 + 5s -> lease still active, cannot steal claim
    const claim2 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 15,
      p_now: new Date(t0.getTime() + 5_000).toISOString(),
    });
    expect((claim2.data ?? []).some((r) => r.reminder_id === remId)).toBe(false);

    // 3. Recovery Worker 3 runs at t0 + 20s (after lease expiry) -> reclaims SAME occurrence
    const tRecovery = new Date(t0.getTime() + 20_000);
    const claim3 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 120,
      p_now: tRecovery.toISOString(),
    });
    const w3Row = (claim3.data ?? []).find((r) => r.reminder_id === remId);
    expect(w3Row).toBeTruthy();
    expect(w3Row!.claim_token).not.toBe(staleToken);
    expect(new Date(w3Row!.active_occurrence_at!).getTime()).toBe(new Date(dueIso).getTime());

    // 4. Stale Worker 1 wakes up late and attempts to complete with its expired token -> FENCED OUT!
    const staleComplete = await adminClient.rpc('complete_claimed_reminder', {
      p_reminder_id: remId,
      p_claim_token: staleToken,
      p_occurrence_key: occurrenceKey,
      p_occurrence_at: dueIso,
      p_next_execution_at: null,
      p_notification_title: 'Stale write should fail',
      p_notification_body: '',
    });
    expect(staleComplete.error).toBeNull();
    expect(staleComplete.data?.[0]?.applied).toBe(false);

    // 5. Recovery Worker 3 completes cleanly with its fresh claim token -> EXACTLY ONE notification
    const validComplete = await adminClient.rpc('complete_claimed_reminder', {
      p_reminder_id: remId,
      p_claim_token: w3Row!.claim_token,
      p_occurrence_key: occurrenceKey,
      p_occurrence_at: dueIso,
      p_next_execution_at: null,
      p_notification_title: 'Recovered cleanly',
      p_notification_body: 'Single logical notification guaranteed',
      p_processed_at: tRecovery.toISOString(),
    });
    expect(validComplete.error).toBeNull();
    expect(validComplete.data?.[0]?.applied).toBe(true);
    expect(validComplete.data?.[0]?.notification_created).toBe(true);

    // 6. Direct database duplicate notification insert with same occurrence_key MUST fail (unique constraint 23505)
    const dupNotif = await adminClient.from('notifications').insert({
      user_id: userId,
      reminder_id: remId,
      title: 'Duplicate attempt',
      body: 'Should violate unique index',
      occurrence_key: occurrenceKey,
    });
    expect(dupNotif.error).not.toBeNull();
    expect(dupNotif.error?.code).toBe('23505');

    const { data: allNotifs } = await userClient
      .from('notifications')
      .select('id')
      .eq('reminder_id', remId);
    expect(allNotifs?.length).toBe(1);
  }, 25_000);

  it('retries transient failures up to max_attempts, dead-letters safely, and resets on user reschedule', async () => {
    const remId = crypto.randomUUID();
    const t0 = new Date('2026-06-16T10:00:00.000Z');
    const dueIso = new Date('2026-06-16T09:59:00.000Z').toISOString();
    const occurrenceKey = buildOccurrenceKey(remId, dueIso);

    await adminClient.from('reminders').insert({
      id: remId,
      user_id: userId,
      title: 'Bounded retry & dead-letter test',
      scheduled_at: dueIso,
      next_execution_at: dueIso,
      status: 'scheduled',
      max_attempts: 2,
    });

    // Attempt 1 -> transient failure -> retrying with 60s backoff
    const c1 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 120,
      p_now: t0.toISOString(),
    });
    const row1 = (c1.data ?? []).find((r) => r.reminder_id === remId)!;
    expect(row1).toBeTruthy();

    const f1 = await adminClient.rpc('fail_claimed_reminder', {
      p_reminder_id: remId,
      p_claim_token: row1.claim_token,
      p_occurrence_key: occurrenceKey,
      p_occurrence_at: dueIso,
      p_channel: 'web_push',
      p_error_message: 'HTTP 503 temporary push gateway outage',
      p_is_permanent: false,
      p_retry_after_seconds: 60,
      p_provider_status_code: 503,
      p_now: t0.toISOString(),
    });
    expect(f1.error).toBeNull();
    expect(f1.data?.[0]?.applied).toBe(true);
    expect(f1.data?.[0]?.attempt_count).toBe(1);
    expect(f1.data?.[0]?.dead_lettered).toBe(false);

    // Must NOT be claimable before backoff expires (t0 + 30s)
    const earlyRetry = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 120,
      p_now: new Date(t0.getTime() + 30_000).toISOString(),
    });
    expect((earlyRetry.data ?? []).some((r) => r.reminder_id === remId)).toBe(false);

    // Claimable once backoff passes (t0 + 65s) -> Attempt 2 hits max_attempts -> dead_letter!
    const t2 = new Date(t0.getTime() + 65_000);
    const c2 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 120,
      p_now: t2.toISOString(),
    });
    const row2 = (c2.data ?? []).find((r) => r.reminder_id === remId)!;
    expect(row2).toBeTruthy();

    const f2 = await adminClient.rpc('fail_claimed_reminder', {
      p_reminder_id: remId,
      p_claim_token: row2.claim_token,
      p_occurrence_key: occurrenceKey,
      p_occurrence_at: dueIso,
      p_channel: 'web_push',
      p_error_message: 'HTTP 503 persistent outage',
      p_is_permanent: false,
      p_retry_after_seconds: 120,
      p_provider_status_code: 503,
      p_now: t2.toISOString(),
    });
    expect(f2.error).toBeNull();
    expect(f2.data?.[0]?.attempt_count).toBe(2);
    expect(f2.data?.[0]?.dead_lettered).toBe(true);

    // Reminder is preserved (NOT silently deleted or completed!) and no longer reclaimed
    const { data: deadRow } = await userClient
      .from('reminders')
      .select('status, processing_state, attempt_count')
      .eq('id', remId)
      .single();
    expect(deadRow?.status).toBe('scheduled');
    expect(deadRow?.processing_state).toBe('dead_letter');
    expect(deadRow?.attempt_count).toBe(2);

    const c3 = await adminClient.rpc('claim_due_reminders', {
      p_batch_size: 25,
      p_lease_seconds: 120,
      p_now: new Date(t2.getTime() + 3_600_000).toISOString(),
    });
    expect((c3.data ?? []).some((r) => r.reminder_id === remId)).toBe(false);

    // When user explicitly reschedules, trigger resets processing_state -> idle & attempt_count -> 0
    const newFuture = new Date(Date.now() + 7_200_000).toISOString();
    await userClient
      .from('reminders')
      .update({ next_execution_at: newFuture, scheduled_at: newFuture })
      .eq('id', remId);

    const { data: resetRow } = await userClient
      .from('reminders')
      .select('processing_state, attempt_count, last_error')
      .eq('id', remId)
      .single();
    expect(resetRow?.processing_state).toBe('idle');
    expect(resetRow?.attempt_count).toBe(0);
    expect(resetRow?.last_error).toBeNull();
  }, 25_000);
});

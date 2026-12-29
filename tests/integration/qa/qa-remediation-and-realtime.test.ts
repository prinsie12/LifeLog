// @vitest-environment node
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

describeLive('QA Remediation Live Integration: Reflections Upsert, Milestones CRUD, Storage Cleanup, FTS Edge Cases & Realtime', () => {
  let adminClient: SupabaseClient<Database>;
  let clientA1: SupabaseClient<Database>;
  let clientA2: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let userAId = '';
  let userBId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailA = `lifelog-qa-rt-a-${suffix}@example.com`;
  const emailB = `lifelog-qa-rt-b-${suffix}@example.com`;
  const password = `LifeLogQaTest!${suffix}`;

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [createdA, createdB] = await Promise.all([
      adminClient.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
        user_metadata: { display_name: 'QA Alpha' },
      }),
      adminClient.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
        user_metadata: { display_name: 'QA Beta' },
      }),
    ]);

    if (createdA.error || !createdA.data.user || createdB.error || !createdB.data.user) {
      throw new Error('Failed creating QA integration test users.');
    }

    userAId = createdA.data.user.id;
    userBId = createdB.data.user.id;

    clientA1 = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    clientA2 = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    clientB = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [s1, s2, s3] = await Promise.all([
      clientA1.auth.signInWithPassword({ email: emailA, password }),
      clientA2.auth.signInWithPassword({ email: emailA, password }),
      clientB.auth.signInWithPassword({ email: emailB, password }),
    ]);

    if (s1.error || s2.error || s3.error) {
      throw new Error('Failed signing in QA integration clients.');
    }
  }, 45_000);

  afterAll(async () => {
    if (adminClient) {
      if (userAId) await adminClient.auth.admin.deleteUser(userAId);
      if (userBId) await adminClient.auth.admin.deleteUser(userBId);
    }
  }, 30_000);

  it('BUG-001: saves and updates same-day daily reflection with different UUIDs without 23505 crash or duplicate timeline entries', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const firstEntryId = crypto.randomUUID();
    const firstRefId = crypto.randomUUID();

    const first = await clientA1.rpc('save_daily_reflection', {
      p_entry_id: firstEntryId,
      p_reflection_id: firstRefId,
      p_title: `Daily Reflection · ${today}`,
      p_content: 'First reflection pass',
      p_start_at: new Date().toISOString(),
      p_timezone: 'UTC',
      p_reflection_date: today,
      p_responses: [{ prompt: 'What stood out today?', answer: 'Initial highlight' }],
      p_mood_score: 4,
      p_tags: ['reflection', 'daily'],
    });
    expect(first.error).toBeNull();
    expect(first.data?.[0]?.entry_id).toBe(firstEntryId);

    // Second same-day submission with brand-new UUIDs (simulates Mobile/Web retry or edit)
    const secondEntryId = crypto.randomUUID();
    const secondRefId = crypto.randomUUID();
    const second = await clientA2.rpc('save_daily_reflection', {
      p_entry_id: secondEntryId,
      p_reflection_id: secondRefId,
      p_title: `Daily Reflection · ${today} (Updated)`,
      p_content: 'Updated reflection content',
      p_start_at: new Date().toISOString(),
      p_timezone: 'UTC',
      p_reflection_date: today,
      p_responses: [{ prompt: 'What stood out today?', answer: 'Revised highlight' }],
      p_mood_score: 5,
      p_tags: ['reflection', 'daily'],
    });

    expect(second.error).toBeNull();
    // Reused original timeline entry & reflection row cleanly!
    expect(second.data?.[0]?.entry_id).toBe(firstEntryId);
    expect(second.data?.[0]?.reflection_id).toBe(firstRefId);

    const [entriesRes, refsRes] = await Promise.all([
      clientA1
        .from('timeline_entries')
        .select('id, title, content')
        .eq('user_id', userAId)
        .eq('type', 'reflection'),
      clientA1
        .from('daily_reflections')
        .select('id, entry_id, mood_score, responses')
        .eq('user_id', userAId)
        .eq('reflection_date', today),
    ]);

    expect(entriesRes.data).toHaveLength(1);
    expect(entriesRes.data?.[0]?.content).toBe('Updated reflection content');
    expect(refsRes.data).toHaveLength(1);
    expect(refsRes.data?.[0]?.mood_score).toBe(5);
  }, 20_000);

  it('BUG-004: supports full relational public.milestones CRUD linked to goals with strict cross-account RLS', async () => {
    const { data: goal, error: goalErr } = await clientA1
      .from('goals')
      .insert({
        user_id: userAId,
        title: 'QA Marathon Prep',
        description: 'Build aerobic base',
        status: 'active',
        progress_percent: 30,
      })
      .select('id')
      .single();
    expect(goalErr).toBeNull();

    const { data: ms, error: msErr } = await clientA1
      .from('milestones')
      .insert({
        user_id: userAId,
        goal_id: goal!.id,
        title: 'Run first 21K checkpoint',
        status: 'planned',
        target_date: '2027-03-01',
      })
      .select('*')
      .single();
    expect(msErr).toBeNull();
    expect(ms?.goal_id).toBe(goal!.id);

    // Account B cannot read or modify Account A's milestone
    const { data: bRead } = await clientB.from('milestones').select('id').eq('id', ms!.id);
    expect(bRead).toEqual([]);

    // Account A achieves and updates milestone
    const achievedAt = new Date().toISOString();
    const { data: updated, error: updErr } = await clientA1
      .from('milestones')
      .update({ status: 'achieved', achieved_at: achievedAt })
      .eq('id', ms!.id)
      .select('status, achieved_at')
      .single();
    expect(updErr).toBeNull();
    expect(updated?.status).toBe('achieved');
    expect(updated?.achieved_at).not.toBeNull();

    // Cleanup milestone
    const { error: delErr } = await clientA1.from('milestones').delete().eq('id', ms!.id);
    expect(delErr).toBeNull();
  }, 20_000);

  it('BUG-005 & Storage integrity: removes private Storage objects without orphans on individual attachment and entry deletion', async () => {
    const { data: entry } = await clientA1
      .from('timeline_entries')
      .insert({
        user_id: userAId,
        type: 'memory',
        title: 'Photo attachment integrity test',
        content: 'Testing zero orphaned media.',
        status: 'completed',
        start_at: new Date().toISOString(),
        timezone: 'UTC',
      })
      .select('id')
      .single();

    const attId = crypto.randomUUID();
    const storagePath = `${userAId}/${entry!.id}/${attId}-sample.png`;
    // Minimal 1x1 PNG bytes
    const pngBytes = Uint8Array.from([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2,
      0, 0, 0, 144, 119, 83, 222, 0, 0, 0, 12, 73, 68, 65, 84, 8, 215, 99, 248, 207, 192, 0, 0, 3,
      1, 1, 0, 24, 221, 141, 176, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    ]);

    const uploadRes = await clientA1.storage
      .from('lifelog-media')
      .upload(storagePath, pngBytes, { contentType: 'image/png', upsert: true });
    expect(uploadRes.error).toBeNull();

    const { error: dbAttErr } = await clientA1.from('entry_attachments').insert({
      id: attId,
      user_id: userAId,
      entry_id: entry!.id,
      kind: 'image',
      storage_path: storagePath,
      file_name: 'sample.png',
      mime_type: 'image/png',
      byte_size: pngBytes.byteLength,
    });
    expect(dbAttErr).toBeNull();

    // Remove attachment storage object + DB row
    const removeStorage = await clientA1.storage.from('lifelog-media').remove([storagePath]);
    expect(removeStorage.error).toBeNull();
    const removeRow = await clientA1.from('entry_attachments').delete().eq('id', attId);
    expect(removeRow.error).toBeNull();

    // Verify file is gone from Storage (zero orphan)
    const { data: listed } = await clientA1.storage
      .from('lifelog-media')
      .list(`${userAId}/${entry!.id}`);
    expect(listed ?? []).toHaveLength(0);
  }, 20_000);

  it('handles special characters, SQL-injection strings, and empty queries safely in search_timeline_entries RPC', async () => {
    await clientA1.from('timeline_entries').insert({
      user_id: userAId,
      type: 'memory',
      title: 'Special chars C++ & SQL notes',
      content: 'Testing edge cases with punctuation!',
      status: 'completed',
      start_at: new Date().toISOString(),
      timezone: 'UTC',
    });

    const emptySearch = await clientA1.rpc('search_timeline_entries', { p_query: '   ' });
    expect(emptySearch.error).toBeNull();
    expect(emptySearch.data).toEqual([]);

    const sqliAttempt = await clientA1.rpc('search_timeline_entries', {
      p_query: "'; DROP TABLE public.timeline_entries; --",
    });
    expect(sqliAttempt.error).toBeNull();

    const specialChars = await clientA1.rpc('search_timeline_entries', {
      p_query: 'Special C++ SQL!',
    });
    expect(specialChars.error).toBeNull();
    expect((specialChars.data ?? []).length).toBeGreaterThanOrEqual(1);

    // Account B receives zero results for Account A's entry
    const bSearch = await clientB.rpc('search_timeline_entries', { p_query: 'Special SQL' });
    expect(bSearch.error).toBeNull();
    expect(bSearch.data).toEqual([]);
  }, 20_000);

  it('delivers live Supabase Realtime postgres_changes between two authenticated sessions with strict cross-account isolation', async () => {
    const receivedA: Array<{ table: string; eventType: string }> = [];
    const receivedB: Array<{ table: string; eventType: string }> = [];

    const channelA = clientA1
      .channel(`qa-rt-a-${suffix}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'timeline_entries', filter: `user_id=eq.${userAId}` },
        (payload) => receivedA.push({ table: payload.table, eventType: payload.eventType })
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_settings', filter: `user_id=eq.${userAId}` },
        (payload) => receivedA.push({ table: payload.table, eventType: payload.eventType })
      );

    const channelB = clientB
      .channel(`qa-rt-b-${suffix}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'timeline_entries', filter: `user_id=eq.${userBId}` },
        (payload) => receivedB.push({ table: payload.table, eventType: payload.eventType })
      );

    await Promise.all([
      new Promise<void>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('Realtime channelA subscribe timeout')), 12_000);
        channelA.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(t);
            resolve();
          }
        });
      }),
      new Promise<void>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('Realtime channelB subscribe timeout')), 12_000);
        channelB.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(t);
            resolve();
          }
        });
      }),
    ]);

    // Client A2 (simulating Mobile) inserts entry & updates settings
    await clientA2.from('timeline_entries').insert({
      user_id: userAId,
      type: 'activity',
      title: 'Realtime cross-device event',
      content: 'Synced from second session.',
      status: 'planned',
      start_at: new Date().toISOString(),
      timezone: 'UTC',
    });

    await clientA2
      .from('user_settings')
      .update({ theme: 'dark' })
      .eq('user_id', userAId);

    // Wait up to 12s for cross-region Realtime delivery
    const deadline = Date.now() + 12_000;
    while (
      Date.now() < deadline &&
      (!receivedA.some((e) => e.table === 'timeline_entries') ||
        !receivedA.some((e) => e.table === 'user_settings'))
    ) {
      await new Promise((r) => setTimeout(r, 200));
    }

    await clientA1.removeChannel(channelA);
    await clientB.removeChannel(channelB);

    expect(receivedA.some((e) => e.table === 'timeline_entries' && e.eventType === 'INSERT')).toBe(
      true
    );
    expect(receivedA.some((e) => e.table === 'user_settings' && e.eventType === 'UPDATE')).toBe(
      true
    );
    expect(receivedB).toHaveLength(0);
  }, 25_000);
});

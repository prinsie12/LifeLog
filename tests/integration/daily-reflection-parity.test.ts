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

describeLive('Live Atomic Daily Reflection RPC (Web & Mobile Parity)', () => {
  let adminClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let anonClient: SupabaseClient<Database>;
  let userAId = '';
  let userBId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailA = `lifelog-refl-a-${suffix}@example.com`;
  const emailB = `lifelog-refl-b-${suffix}@example.com`;
  const password = `LifeLogRefl!${suffix}`;

  const entryId = crypto.randomUUID();
  const reflectionId = crypto.randomUUID();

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

  it('atomically persists to both timeline_entries and daily_reflections and prevents duplicates on retry', async () => {
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);

    const first = await clientA.rpc('save_daily_reflection', {
      p_entry_id: entryId,
      p_reflection_id: reflectionId,
      p_title: 'Daily Reflection · Atomic Test',
      p_content: 'What stood out today?\nShipped Stage N2 Phase 1 cleanly.',
      p_start_at: nowIso,
      p_timezone: 'Asia/Kuala_Lumpur',
      p_reflection_date: today,
      p_responses: [{ prompt: 'What stood out today?', answer: 'Shipped Stage N2 Phase 1 cleanly.' }],
      p_mood_score: 5,
      p_tags: ['reflection', 'daily'],
    });
    expect(first.error).toBeNull();
    expect(first.data?.[0]?.entry_id).toBe(entryId);
    expect(first.data?.[0]?.reflection_id).toBe(reflectionId);

    // Retry with the same entryId must NOT create a second timeline entry or second reflection row
    const retry = await clientA.rpc('save_daily_reflection', {
      p_entry_id: entryId,
      p_reflection_id: crypto.randomUUID(),
      p_title: 'Daily Reflection · Atomic Test',
      p_content: 'What stood out today?\nUpdated on retry.',
      p_start_at: nowIso,
      p_timezone: 'Asia/Kuala_Lumpur',
      p_reflection_date: today,
      p_responses: [{ prompt: 'What stood out today?', answer: 'Updated on retry.' }],
      p_mood_score: 4,
      p_tags: ['reflection', 'daily'],
    });
    expect(retry.error).toBeNull();

    const entries = await clientA.from('timeline_entries').select('id').eq('user_id', userAId);
    expect(entries.data?.length).toBe(1);

    const reflections = await clientA
      .from('daily_reflections')
      .select('id, entry_id, mood_score')
      .eq('user_id', userAId);
    expect(reflections.data?.length).toBe(1);
    expect(reflections.data?.[0]?.entry_id).toBe(entryId);
    expect(reflections.data?.[0]?.mood_score).toBe(4);
  });

  it('rolls back the entire transaction on invalid mood_score so no orphaned timeline entry is created', async () => {
    const invalidEntryId = crypto.randomUUID();
    const res = await clientA.rpc('save_daily_reflection', {
      p_entry_id: invalidEntryId,
      p_reflection_id: crypto.randomUUID(),
      p_title: 'Should roll back completely',
      p_content: 'Invalid mood score test.',
      p_start_at: new Date().toISOString(),
      p_timezone: 'UTC',
      p_reflection_date: new Date().toISOString().slice(0, 10),
      p_responses: [],
      p_mood_score: 99,
      p_tags: ['reflection'],
    });
    expect(res.error).not.toBeNull();

    const checkEntry = await clientA
      .from('timeline_entries')
      .select('id')
      .eq('id', invalidEntryId);
    expect(checkEntry.data).toEqual([]);
  });

  it('enforces cross-account ownership and blocks anon execution', async () => {
    // Account B cannot attach a reflection to Account A's entryId
    const hijack = await clientB.rpc('save_daily_reflection', {
      p_entry_id: entryId,
      p_reflection_id: crypto.randomUUID(),
      p_title: 'Hijack attempt',
      p_content: 'Blocked',
      p_start_at: new Date().toISOString(),
      p_timezone: 'UTC',
      p_reflection_date: new Date().toISOString().slice(0, 10),
      p_responses: [],
      p_mood_score: 3,
      p_tags: ['reflection'],
    });
    expect(hijack.error).not.toBeNull();

    // Anon cannot call save_daily_reflection
    const anonCall = await anonClient.rpc('save_daily_reflection', {
      p_entry_id: crypto.randomUUID(),
      p_reflection_id: crypto.randomUUID(),
      p_title: 'Anon attempt',
      p_content: 'Blocked',
      p_start_at: new Date().toISOString(),
      p_timezone: 'UTC',
      p_reflection_date: new Date().toISOString().slice(0, 10),
      p_responses: [],
      p_mood_score: 3,
      p_tags: ['reflection'],
    });
    expect(anonCall.error).not.toBeNull();
  });
});

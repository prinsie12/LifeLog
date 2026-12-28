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

// Minimal valid 1x1 PNG binary
const TINY_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const PHASE2_TABLES = [
  'timeline_entries',
  'entry_attachments',
  'entry_tags',
  'entry_tag_assignments',
  'reminders',
  'reminder_logs',
  'notifications',
  'notification_subscriptions',
  'daily_reflections',
  'goals',
  'milestones',
  'ai_suggestions',
] as const;

describeLive('Live two-account RLS isolation across all 12 core tables, Storage & FTS RPC', () => {
  let adminClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let anonClient: SupabaseClient<Database>;

  let userAId = '';
  let userBId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailA = `lifelog-core-a-${suffix}@example.com`;
  const emailB = `lifelog-core-b-${suffix}@example.com`;
  const password = `LifeLogCoreRls!${suffix}`;

  let entryAId = '';
  let attachmentAId = '';
  let tagAId = '';
  let reminderAId = '';
  let goalAId = '';
  let milestoneAId = '';
  let reflectionAId = '';
  let notificationAId = '';
  let suggestionAId = '';
  let storagePathA = '';

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const createdA = await adminClient.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Core Alpha' },
    });
    if (createdA.error || !createdA.data.user) {
      throw new Error(`Failed creating Account A: ${createdA.error?.message}`);
    }
    userAId = createdA.data.user.id;

    const createdB = await adminClient.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Core Beta' },
    });
    if (createdB.error || !createdB.data.user) {
      throw new Error(`Failed creating Account B: ${createdB.error?.message}`);
    }
    userBId = createdB.data.user.id;

    clientA = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const loginA = await clientA.auth.signInWithPassword({ email: emailA, password });
    if (loginA.error) throw new Error(`Account A sign-in failed: ${loginA.error.message}`);

    clientB = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const loginB = await clientB.auth.signInWithPassword({ email: emailB, password });
    if (loginB.error) throw new Error(`Account B sign-in failed: ${loginB.error.message}`);

    anonClient = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }, 30_000);

  afterAll(async () => {
    if (!adminClient) return;
    if (storagePathA) {
      await adminClient.storage.from('lifelog-media').remove([storagePathA]);
    }
    if (userAId) await adminClient.auth.admin.deleteUser(userAId);
    if (userBId) await adminClient.auth.admin.deleteUser(userBId);
  }, 30_000);

  it('allows Account A to create and read private records across all 12 Phase-2 tables', async () => {
    const nowIso = new Date().toISOString();

    const entryRes = await clientA
      .from('timeline_entries')
      .insert({
        user_id: userAId,
        type: 'memory',
        title: 'Kyoto autumn train ride',
        content: 'Watched golden maple trees along the river with warm matcha.',
        status: 'completed',
        start_at: nowIso,
        timezone: 'Asia/Tokyo',
        collection: 'Japan 2026',
      })
      .select('id')
      .single();
    expect(entryRes.error).toBeNull();
    entryAId = entryRes.data!.id;

    storagePathA = `${userAId}/${entryAId}/kyoto-frame.png`;

    const attRes = await clientA
      .from('entry_attachments')
      .insert({
        user_id: userAId,
        entry_id: entryAId,
        kind: 'image',
        storage_path: storagePathA,
        file_name: 'kyoto-frame.png',
        mime_type: 'image/png',
        byte_size: TINY_PNG_BYTES.byteLength,
      })
      .select('id')
      .single();
    expect(attRes.error).toBeNull();
    attachmentAId = attRes.data!.id;

    const tagRes = await clientA
      .from('entry_tags')
      .insert({
        user_id: userAId,
        name: 'Travel',
        normalized_name: 'travel',
      })
      .select('id')
      .single();
    expect(tagRes.error).toBeNull();
    tagAId = tagRes.data!.id;

    const assignRes = await clientA.from('entry_tag_assignments').insert({
      user_id: userAId,
      entry_id: entryAId,
      tag_id: tagAId,
    });
    expect(assignRes.error).toBeNull();

    const remRes = await clientA
      .from('reminders')
      .insert({
        user_id: userAId,
        entry_id: entryAId,
        title: 'Print Kyoto photo album',
        description: 'Select top 12 monochrome frames.',
        scheduled_at: nowIso,
        next_execution_at: nowIso,
        timezone: 'Asia/Tokyo',
        status: 'scheduled',
        source: 'user',
      })
      .select('id')
      .single();
    expect(remRes.error).toBeNull();
    reminderAId = remRes.data!.id;

    const logRes = await clientA.from('reminder_logs').insert({
      user_id: userAId,
      reminder_id: reminderAId,
      scheduled_for: nowIso,
      channel: 'in_app',
      delivery_status: 'delivered',
    });
    expect(logRes.error).toBeNull();

    const notifRes = await clientA
      .from('notifications')
      .insert({
        user_id: userAId,
        reminder_id: reminderAId,
        entry_id: entryAId,
        title: 'Reminder scheduled',
        body: 'Print Kyoto photo album',
      })
      .select('id')
      .single();
    expect(notifRes.error).toBeNull();
    notificationAId = notifRes.data!.id;

    const subRes = await clientA.from('notification_subscriptions').insert({
      user_id: userAId,
      channel: 'web_push',
      endpoint: `https://push.example.com/sub/${suffix}`,
      keys: { p256dh: 'test-key', auth: 'test-auth' },
    });
    expect(subRes.error).toBeNull();

    const reflRes = await clientA
      .from('daily_reflections')
      .insert({
        user_id: userAId,
        entry_id: entryAId,
        reflection_date: nowIso.slice(0, 10),
        responses: [{ prompt: 'Highlight', answer: 'Quiet evening walk' }],
        mood_score: 5,
      })
      .select('id')
      .single();
    expect(reflRes.error).toBeNull();
    reflectionAId = reflRes.data!.id;

    const goalRes = await clientA
      .from('goals')
      .insert({
        user_id: userAId,
        entry_id: entryAId,
        title: 'Publish personal photo zine',
        description: 'Curate monochrome moments.',
        status: 'active',
        progress_percent: 40,
      })
      .select('id')
      .single();
    expect(goalRes.error).toBeNull();
    goalAId = goalRes.data!.id;

    const mileRes = await clientA
      .from('milestones')
      .insert({
        user_id: userAId,
        goal_id: goalAId,
        entry_id: entryAId,
        title: 'First proof copy printed',
        status: 'planned',
      })
      .select('id')
      .single();
    expect(mileRes.error).toBeNull();
    milestoneAId = mileRes.data!.id;

    const sugRes = await clientA
      .from('ai_suggestions')
      .insert({
        user_id: userAId,
        suggestion_type: 'contextual_reminder',
        status: 'pending',
        title: 'Revisit Japan 2026 album',
        rationale: 'Based on your completed memory.',
        suggested_at: nowIso,
        source_entry_ids: [entryAId],
      })
      .select('id')
      .single();
    expect(sugRes.error).toBeNull();
    suggestionAId = sugRes.data!.id;

    expect(attachmentAId).toBeTruthy();
    expect(milestoneAId).toBeTruthy();
    expect(reflectionAId).toBeTruthy();
    expect(notificationAId).toBeTruthy();
    expect(suggestionAId).toBeTruthy();
  }, 20_000);

  it('blocks Account B from reading, mutating, spoofing, or deleting Account A data across all 12 tables', async () => {
    // 1. Account B SELECT returns empty for all 12 tables
    for (const table of PHASE2_TABLES) {
      const res = await clientB.from(table).select('*').eq('user_id', userAId);
      expect(res.error, `SELECT error on ${table}`).toBeNull();
      expect(res.data, `Account B read leaked rows from ${table}`).toEqual([]);
    }

    // 2. Account B UPDATE & DELETE attempts affect 0 rows
    const updEntry = await clientB
      .from('timeline_entries')
      .update({ title: 'Tampered' })
      .eq('id', entryAId)
      .select('id');
    expect(updEntry.data ?? []).toEqual([]);

    const delEntry = await clientB
      .from('timeline_entries')
      .delete()
      .eq('id', entryAId)
      .select('id');
    expect(delEntry.data ?? []).toEqual([]);

    const updRem = await clientB
      .from('reminders')
      .update({ status: 'dismissed' })
      .eq('id', reminderAId)
      .select('id');
    expect(updRem.data ?? []).toEqual([]);

    const delGoal = await clientB.from('goals').delete().eq('id', goalAId).select('id');
    expect(delGoal.data ?? []).toEqual([]);

    // 3. Account B INSERT spoofing user_id = userAId is rejected
    const spoofEntry = await clientB.from('timeline_entries').insert({
      user_id: userAId,
      type: 'memory',
      title: 'Injected',
      start_at: new Date().toISOString(),
    });
    expect(spoofEntry.error).not.toBeNull();

    const spoofRem = await clientB.from('reminders').insert({
      user_id: userAId,
      title: 'Injected reminder',
      scheduled_at: new Date().toISOString(),
    });
    expect(spoofRem.error).not.toBeNull();

    // 4. Account A cannot reassign ownership to userBId via UPDATE (WITH CHECK enforcement)
    const reassign = await clientA
      .from('timeline_entries')
      .update({ user_id: userBId })
      .eq('id', entryAId);
    expect(reassign.error).not.toBeNull();

    // 5. Verify Account A's original row is completely intact
    const verifyA = await clientA
      .from('timeline_entries')
      .select('title')
      .eq('id', entryAId)
      .single();
    expect(verifyA.data?.title).toBe('Kyoto autumn train ride');
  }, 20_000);

  it('blocks unauthenticated (anon) access across all 12 Phase-2 tables', async () => {
    for (const table of PHASE2_TABLES) {
      const res = await anonClient.from(table).select('*');
      expect(
        res.error !== null || (res.data?.length ?? 0) === 0,
        `Anon read leaked rows on ${table}`
      ).toBe(true);
    }
  }, 15_000);

  it('enforces private lifelog-media Storage isolation, signed URLs, and MIME validation', async () => {
    // Account A uploads valid PNG to own prefix
    const uploadA = await clientA.storage
      .from('lifelog-media')
      .upload(storagePathA, TINY_PNG_BYTES, { contentType: 'image/png', upsert: true });
    expect(uploadA.error).toBeNull();

    // Account A upsert works (validates INSERT + SELECT + UPDATE Storage RLS)
    const upsertA = await clientA.storage
      .from('lifelog-media')
      .upload(storagePathA, TINY_PNG_BYTES, { contentType: 'image/png', upsert: true });
    expect(upsertA.error).toBeNull();

    // Account A gets expiring signed URL and can fetch the private object
    const signedA = await clientA.storage.from('lifelog-media').createSignedUrl(storagePathA, 60);
    expect(signedA.error).toBeNull();
    expect(signedA.data?.signedUrl).toBeTruthy();
    const fetchSignedA = await fetch(signedA.data!.signedUrl);
    expect(fetchSignedA.status).toBe(200);

    // Public URL must NEVER expose private personal attachments
    const publicAttempt = clientA.storage.from('lifelog-media').getPublicUrl(storagePathA);
    const fetchPublic = await fetch(publicAttempt.data.publicUrl);
    expect(fetchPublic.status).not.toBe(200);

    // Account B cannot download, sign, overwrite, upload into, or delete Account A's object
    const downloadB = await clientB.storage.from('lifelog-media').download(storagePathA);
    expect(downloadB.error).not.toBeNull();

    const signedB = await clientB.storage.from('lifelog-media').createSignedUrl(storagePathA, 60);
    expect(signedB.error).not.toBeNull();

    const overwriteB = await clientB.storage
      .from('lifelog-media')
      .upload(storagePathA, TINY_PNG_BYTES, { contentType: 'image/png', upsert: true });
    expect(overwriteB.error).not.toBeNull();

    const intrudeB = await clientB.storage
      .from('lifelog-media')
      .upload(`${userAId}/intrusion.png`, TINY_PNG_BYTES, { contentType: 'image/png' });
    expect(intrudeB.error).not.toBeNull();

    await clientB.storage.from('lifelog-media').remove([storagePathA]);
    // Confirm Account A's object still exists and downloads cleanly after Account B's delete attempt
    const verifyAfterDeleteAttempt = await clientA.storage
      .from('lifelog-media')
      .download(storagePathA);
    expect(verifyAfterDeleteAttempt.error).toBeNull();

    // Disallowed MIME type is rejected by bucket policy
    const badMime = await clientA.storage
      .from('lifelog-media')
      .upload(`${userAId}/script.html`, Buffer.from('<h1>nope</h1>'), {
        contentType: 'text/html',
      });
    expect(badMime.error).not.toBeNull();
  }, 25_000);

  it('runs PostgreSQL FTS search_timeline_entries with stemming, prefix, tag matching, and strict RLS', async () => {
    // Full-text word match
    const matchExact = await clientA.rpc('search_timeline_entries', { p_query: 'kyoto' });
    expect(matchExact.error).toBeNull();
    expect(matchExact.data?.map((r) => r.entry_id)).toContain(entryAId);

    // Prefix match
    const matchPrefix = await clientA.rpc('search_timeline_entries', { p_query: 'matc' });
    expect(matchPrefix.error).toBeNull();
    expect(matchPrefix.data?.map((r) => r.entry_id)).toContain(entryAId);

    // Tag match (with leading #)
    const matchTag = await clientA.rpc('search_timeline_entries', { p_query: '#travel' });
    expect(matchTag.error).toBeNull();
    expect(matchTag.data?.map((r) => r.entry_id)).toContain(entryAId);

    // Cross-account isolation: Account B sees zero results for Account A's keywords
    const crossSearch = await clientB.rpc('search_timeline_entries', { p_query: 'kyoto' });
    expect(crossSearch.error).toBeNull();
    expect(crossSearch.data).toEqual([]);

    // Unauthenticated anon execution must be rejected
    const anonSearch = await anonClient.rpc('search_timeline_entries', { p_query: 'kyoto' });
    expect(anonSearch.error).not.toBeNull();
  }, 15_000);
});

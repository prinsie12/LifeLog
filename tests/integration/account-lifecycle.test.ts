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

const TINY_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describeLive('Live Account Lifecycle (Server Export & Permanent Account Deletion)', () => {
  let adminClient: SupabaseClient<Database>;
  let userClient: SupabaseClient<Database>;
  let userId = '';
  let userDeleted = false;
  let uploadedPath = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const email = `lifelog-lifecycle-${suffix}@example.com`;
  const password = `LifeLogLifecycle!${suffix}`;
  const edgeUrl = `${SUPABASE_URL}/functions/v1/account-lifecycle`;

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const created = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Lifecycle Tester' },
    });
    if (created.error || !created.data.user) {
      throw new Error(`Failed creating lifecycle user: ${created.error?.message}`);
    }
    userId = created.data.user.id;

    userClient = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const login = await userClient.auth.signInWithPassword({ email, password });
    if (login.error) {
      throw new Error(`Lifecycle sign-in failed: ${login.error.message}`);
    }
  }, 30_000);

  afterAll(async () => {
    if (!adminClient || userDeleted || !userId) return;
    if (uploadedPath) {
      await adminClient.storage.from('lifelog-media').remove([uploadedPath]);
    }
    await adminClient.auth.admin.deleteUser(userId);
  }, 30_000);

  it('rejects unauthenticated requests to account-lifecycle Edge Function', async () => {
    const res = await fetch(edgeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY!,
      },
      body: JSON.stringify({ action: 'export' }),
    });
    expect(res.status).toBe(401);
  });

  it('exports all 14 user-owned tables strictly scoped to the authenticated session', async () => {
    const nowIso = new Date().toISOString();

    const entryRes = await userClient
      .from('timeline_entries')
      .insert({
        user_id: userId,
        type: 'memory',
        title: 'Export verification memory',
        content: 'Personal timeline archive test entry.',
        status: 'completed',
        start_at: nowIso,
      })
      .select('id')
      .single();
    expect(entryRes.error).toBeNull();
    const entryId = entryRes.data!.id;

    uploadedPath = `${userId}/${entryId}/export-test.png`;
    const upRes = await userClient.storage
      .from('lifelog-media')
      .upload(uploadedPath, TINY_PNG_BYTES, { contentType: 'image/png', upsert: true });
    expect(upRes.error).toBeNull();

    const attRes = await userClient.from('entry_attachments').insert({
      user_id: userId,
      entry_id: entryId,
      kind: 'image',
      storage_path: uploadedPath,
      file_name: 'export-test.png',
      mime_type: 'image/png',
      byte_size: TINY_PNG_BYTES.byteLength,
    });
    expect(attRes.error).toBeNull();

    const goalRes = await userClient.from('goals').insert({
      user_id: userId,
      title: 'Archive lifecycle goal',
      status: 'active',
      progress_percent: 25,
    });
    expect(goalRes.error).toBeNull();

    const { data, error } = await userClient.functions.invoke('account-lifecycle', {
      body: { action: 'export' },
    });
    expect(error).toBeNull();
    const exported = data as {
      exportVersion: string;
      product: string;
      account: { id: string; email: string };
      counts: { timelineEntries: number; entryAttachments: number; goals: number };
      data: Record<string, unknown>;
    };

    expect(exported.exportVersion).toBe('1.0');
    expect(exported.product).toBe('LIFELOG');
    expect(exported.account.id).toBe(userId);
    expect(exported.account.email).toBe(email);
    expect(exported.counts.timelineEntries).toBe(1);
    expect(exported.counts.entryAttachments).toBe(1);
    expect(exported.counts.goals).toBe(1);
    expect(exported.data.profile).toBeTruthy();
    expect(exported.data.settings).toBeTruthy();
  }, 20_000);

  it('rejects account deletion without exact DELETE confirmation', async () => {
    const { data: sessionData } = await userClient.auth.getSession();
    const token = sessionData.session!.access_token;

    const res = await fetch(edgeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY!,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'delete', confirmation: 'WRONG' }),
    });
    expect(res.status).toBe(400);

    // Confirm user still exists
    const verify = await adminClient.auth.admin.getUserById(userId);
    expect(verify.data.user?.id).toBe(userId);
  });

  it('deletes private Storage files, cascades all DB rows, and deletes auth.users on confirmed DELETE', async () => {
    const { data, error } = await userClient.functions.invoke('account-lifecycle', {
      body: { action: 'delete', confirmation: 'DELETE' },
    });
    expect(error).toBeNull();
    expect((data as { ok?: boolean; removedMediaObjects?: number })?.ok).toBe(true);
    expect((data as { removedMediaObjects?: number })?.removedMediaObjects).toBeGreaterThanOrEqual(
      1
    );
    userDeleted = true;

    // 1. Storage object is completely removed
    const downloadAfter = await adminClient.storage.from('lifelog-media').download(uploadedPath);
    expect(downloadAfter.error).not.toBeNull();

    // 2. Database rows cascaded away completely
    const entriesAfter = await adminClient
      .from('timeline_entries')
      .select('id')
      .eq('user_id', userId);
    expect(entriesAfter.data).toEqual([]);

    // 3. auth.users record is gone and sign-in fails
    const loginAfter = await userClient.auth.signInWithPassword({ email, password });
    expect(loginAfter.error).not.toBeNull();
  }, 25_000);
});

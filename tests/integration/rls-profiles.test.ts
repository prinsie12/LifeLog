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

describeLive('Live two-account cross-account RLS isolation (profiles & user_settings)', () => {
  let adminClient: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let anonClient: SupabaseClient<Database>;
  let userAId = '';
  let userBId = '';

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailA = `lifelog-rls-a-${suffix}@example.com`;
  const emailB = `lifelog-rls-b-${suffix}@example.com`;
  const password = `LifeLogRlsTest!${suffix}`;

  beforeAll(async () => {
    adminClient = createClient<Database>(SUPABASE_URL!, SUPABASE_SECRET_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const createdA = await adminClient.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Account Alpha' },
    });
    if (createdA.error || !createdA.data.user) {
      throw new Error(`Failed creating test Account A: ${createdA.error?.message}`);
    }
    userAId = createdA.data.user.id;

    const createdB = await adminClient.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
      user_metadata: { display_name: 'Account Beta' },
    });
    if (createdB.error || !createdB.data.user) {
      throw new Error(`Failed creating test Account B: ${createdB.error?.message}`);
    }
    userBId = createdB.data.user.id;

    clientA = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const loginA = await clientA.auth.signInWithPassword({ email: emailA, password });
    if (loginA.error) {
      throw new Error(`Failed signing in Account A: ${loginA.error.message}`);
    }

    clientB = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const loginB = await clientB.auth.signInWithPassword({ email: emailB, password });
    if (loginB.error) {
      throw new Error(`Failed signing in Account B: ${loginB.error.message}`);
    }

    anonClient = createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }, 30_000);

  afterAll(async () => {
    if (!adminClient) return;
    if (userAId) await adminClient.auth.admin.deleteUser(userAId);
    if (userBId) await adminClient.auth.admin.deleteUser(userBId);
  }, 30_000);

  it('allows each account to read and update its own auto-provisioned profile and settings', async () => {
    const { data: profileA, error: selectErr } = await clientA
      .from('profiles')
      .select('*')
      .eq('user_id', userAId)
      .single();

    expect(selectErr).toBeNull();
    expect(profileA?.display_name).toBe('Account Alpha');

    const { error: updateErr } = await clientA
      .from('profiles')
      .update({ display_name: 'Alpha Updated', timezone: 'Asia/Kuala_Lumpur' })
      .eq('user_id', userAId);
    expect(updateErr).toBeNull();

    const { error: settingsErr } = await clientA
      .from('user_settings')
      .update({ theme: 'dark', ai_enabled: false })
      .eq('user_id', userAId);
    expect(settingsErr).toBeNull();
  });

  it('prevents Account B from reading, updating, or deleting Account A records', async () => {
    const readProfiles = await clientB.from('profiles').select('*').eq('user_id', userAId);
    expect(readProfiles.error).toBeNull();
    expect(readProfiles.data).toEqual([]);

    const readSettings = await clientB.from('user_settings').select('*').eq('user_id', userAId);
    expect(readSettings.error).toBeNull();
    expect(readSettings.data).toEqual([]);

    const hijackProfile = await clientB
      .from('profiles')
      .update({ display_name: 'Compromised' })
      .eq('user_id', userAId)
      .select('*');
    expect(hijackProfile.data ?? []).toEqual([]);

    const deleteProfile = await clientB
      .from('profiles')
      .delete()
      .eq('user_id', userAId)
      .select('*');
    expect(deleteProfile.data ?? []).toEqual([]);

    // Confirm Account A's data is completely intact
    const verifyA = await clientA.from('profiles').select('display_name').eq('user_id', userAId).single();
    expect(verifyA.data?.display_name).toBe('Alpha Updated');
  });

  it('prevents inserting rows for another user or reassigning user_id via UPDATE', async () => {
    const spoofInsert = await clientB.from('profiles').insert({
      user_id: userAId,
      display_name: 'Spoofed',
      timezone: 'UTC',
    });
    expect(spoofInsert.error).not.toBeNull();

    const reassignOwner = await clientA
      .from('profiles')
      .update({ user_id: userBId } as never)
      .eq('user_id', userAId);
    expect(reassignOwner.error).not.toBeNull();
  });

  it('completes onboarding atomically via SECURITY INVOKER RPC and blocks anon execution', async () => {
    const { error: rpcError } = await clientA.rpc('complete_user_onboarding', {
      p_display_name: 'Alpha Onboarded',
      p_timezone: 'Asia/Kuala_Lumpur',
      p_theme: 'dark',
      p_in_app_notifications_enabled: true,
      p_web_push_enabled: false,
      p_quiet_hours_start: '22:00',
      p_quiet_hours_end: '07:00',
    });
    expect(rpcError).toBeNull();

    const { data: profileA } = await clientA
      .from('profiles')
      .select('display_name, timezone, onboarding_completed_at')
      .eq('user_id', userAId)
      .single();
    expect(profileA?.display_name).toBe('Alpha Onboarded');
    expect(profileA?.timezone).toBe('Asia/Kuala_Lumpur');
    expect(profileA?.onboarding_completed_at).not.toBeNull();

    const { error: anonRpcError } = await anonClient.rpc('complete_user_onboarding', {
      p_display_name: 'Anon Attempt',
      p_timezone: 'UTC',
      p_theme: 'system',
      p_in_app_notifications_enabled: true,
      p_web_push_enabled: false,
      p_quiet_hours_start: null,
      p_quiet_hours_end: null,
    });
    expect(anonRpcError).not.toBeNull();
  });

  it('blocks unauthenticated (anon) reads on profiles and user_settings', async () => {
    const anonProfiles = await anonClient.from('profiles').select('*');
    expect(anonProfiles.error !== null || (anonProfiles.data?.length ?? 0) === 0).toBe(true);

    const anonSettings = await anonClient.from('user_settings').select('*');
    expect(anonSettings.error !== null || (anonSettings.data?.length ?? 0) === 0).toBe(true);
  });
});

import 'server-only';
import type { User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { getPublicEnv, getSupabasePublicConfig } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type UserSettingsRow = Database['public']['Tables']['user_settings']['Row'];

export interface AuthenticatedAccountContext {
  user: User;
  profile: ProfileRow;
  settings: UserSettingsRow;
}

export function getSafeAppOrigin(): string {
  const env = getPublicEnv();
  return (env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
}

function deriveFallbackDisplayName(user: User): string {
  const emailPrefix = user.email?.split('@')[0]?.trim();
  if (emailPrefix && emailPrefix.length > 0) {
    return emailPrefix.slice(0, 120);
  }
  return 'LIFELOG Member';
}

/**
 * Verifies the caller against Supabase Auth (`getUser()`).
 * Returns null if unauthenticated or if Supabase is not configured.
 */
export async function getCurrentUser(): Promise<User | null> {
  if (!getSupabasePublicConfig()) {
    return null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return null;
  }
  return data.user;
}

/**
 * Loads the authenticated user along with their RLS-protected `profiles` and
 * `user_settings` rows. Idempotently provisions baseline rows under the user's
 * own RLS session if missing.
 */
export async function getAuthenticatedAccountContext(): Promise<AuthenticatedAccountContext | null> {
  const user = await getCurrentUser();
  if (!user) {
    return null;
  }

  const supabase = await createClient();

  const [profileQuery, settingsQuery] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  let profile = profileQuery.data;
  let settings = settingsQuery.data;

  if (!profile) {
    const { data: insertedProfile, error: insertProfileError } = await supabase
      .from('profiles')
      .insert({
        user_id: user.id,
        display_name: deriveFallbackDisplayName(user),
        timezone: 'UTC',
      })
      .select('*')
      .single();

    if (insertProfileError || !insertedProfile) {
      throw new Error('Unable to initialize user profile.');
    }
    profile = insertedProfile;
  }

  if (!settings) {
    const { data: insertedSettings, error: insertSettingsError } = await supabase
      .from('user_settings')
      .insert({
        user_id: user.id,
      })
      .select('*')
      .single();

    if (insertSettingsError || !insertedSettings) {
      throw new Error('Unable to initialize user settings.');
    }
    settings = insertedSettings;
  }

  return { user, profile, settings };
}

export async function requireAuthenticatedContext(): Promise<AuthenticatedAccountContext> {
  const context = await getAuthenticatedAccountContext();
  if (!context) {
    redirect('/login');
  }
  return context;
}

export async function requireOnboardedContext(): Promise<AuthenticatedAccountContext> {
  const context = await requireAuthenticatedContext();
  if (!context.profile.onboarding_completed_at) {
    redirect('/onboarding');
  }
  return context;
}

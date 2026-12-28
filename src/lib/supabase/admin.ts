import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAdminConfig } from '@/lib/env.server';
import type { Database } from '@/types/database';

/**
 * Creates a privileged Supabase client authenticated with SUPABASE_SECRET_KEY.
 *
 * SECURITY BOUNDARY:
 * - Bypasses Row Level Security.
 * - Strictly restricted to durable background jobs (Trigger.dev), verified webhooks,
 *   and audited server-side account deletion workflows.
 * - NEVER use for standard user-facing CRUD; always derive user identity from
 *   the authenticated session via src/lib/supabase/server.ts instead.
 */
export function createAdminClient() {
  const { url, secretKey } = requireSupabaseAdminConfig();

  return createSupabaseClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

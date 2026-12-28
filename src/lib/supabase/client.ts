import { createBrowserClient } from '@supabase/ssr';
import { requireSupabasePublicConfig } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Creates (or returns the singleton) Supabase client for browser Client Components.
 * Uses only the public URL and Publishable Key, and strictly respects Row Level Security.
 */
export function createClient() {
  const { url, publishableKey } = requireSupabasePublicConfig();
  return createBrowserClient<Database>(url, publishableKey);
}

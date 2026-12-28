import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { requireSupabasePublicConfig } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Creates a per-request Supabase server client bound to the caller's session cookies.
 * Suitable for Server Components, Server Actions, and Route Handlers.
 * Always enforces Row Level Security for the authenticated user.
 */
export async function createClient() {
  const { url, publishableKey } = requireSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write cookies; session refreshes are handled in src/proxy.ts.
        }
      },
    },
  });
}

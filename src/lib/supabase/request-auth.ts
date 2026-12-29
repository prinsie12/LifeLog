import 'server-only';
import { createClient as createSupabaseClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/env';
import { createClient as createCookieClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

export interface AuthenticatedRequestContext {
  supabase: SupabaseClient<Database>;
  user: User;
  authMethod: 'bearer' | 'cookie';
}

function extractBearerToken(request: Request | NextRequest): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1]?.trim();
  return token && token.length >= 20 ? token : null;
}

/**
 * Authenticates an API request using EITHER:
 * 1. `Authorization: Bearer <supabase-jwt>` (used by Expo Mobile so Mobile & Web share one server AI layer), OR
 * 2. Next.js SSR Supabase cookies (used by Web browser clients).
 *
 * Always validates the user directly against Supabase Auth and returns an RLS-enforced client.
 * Never trusts client-supplied user IDs and never uses the privileged admin client.
 */
export async function authenticateApiRequest(
  request: Request | NextRequest
): Promise<AuthenticatedRequestContext | null> {
  const config = getSupabasePublicConfig();
  if (!config) {
    return null;
  }

  const bearerToken = extractBearerToken(request);
  if (bearerToken) {
    const supabase = createSupabaseClient<Database>(config.url, config.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      },
    });

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(bearerToken);

    if (error || !user) {
      return null;
    }

    return {
      supabase,
      user,
      authMethod: 'bearer',
    };
  }

  const supabase = await createCookieClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return {
    supabase,
    user,
    authMethod: 'cookie',
  };
}

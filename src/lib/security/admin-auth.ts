import 'server-only';
import { redirect } from 'next/navigation';
import { NextResponse, type NextRequest } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { getSupabasePublicConfig } from '@/lib/env';
import { getServerEnv } from '@/lib/env.server';
import { authenticateApiRequest } from '@/lib/supabase/request-auth';
import { createClient } from '@/lib/supabase/server';

export interface AdminIdentity {
  id: string;
  email: string;
  role: 'admin';
}

/**
 * Pure server-side check for LIFELOG admin authorization.
 *
 * SECURITY RULE:
 * - Strictly inspects server-controlled `app_metadata.role === 'admin'` (NEVER user-editable `user_metadata`).
 * - If `ADMIN_EMAIL_ALLOWLIST` is set in server environment variables, the admin's verified email
 *   must also appear in that comma-separated allowlist.
 */
export function isAdminUser(
  user: Pick<User, 'id' | 'email' | 'app_metadata' | 'user_metadata'> | null | undefined,
  envSource: Record<string, string | undefined> = process.env
): boolean {
  if (!user || !user.id) return false;
  const appMeta =
    user.app_metadata && typeof user.app_metadata === 'object'
      ? (user.app_metadata as Record<string, unknown>)
      : null;

  if (appMeta?.role !== 'admin') {
    return false;
  }

  const env = getServerEnv(envSource);
  if (env.ADMIN_EMAIL_ALLOWLIST) {
    const allowed = new Set(
      env.ADMIN_EMAIL_ALLOWLIST.split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    );
    const email = (user.email ?? '').trim().toLowerCase();
    if (!email || !allowed.has(email)) {
      return false;
    }
  }

  return true;
}

/**
 * Server Component guard for `/admin` pages.
 * Always fails closed (no local-preview bypass); validates the live session with `getUser()`.
 */
export async function requireAdminPageSession(): Promise<AdminIdentity> {
  if (!getSupabasePublicConfig()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/login?next=/admin');
  }

  if (!isAdminUser(user)) {
    redirect('/home');
  }

  return {
    id: user.id,
    email: user.email ?? 'admin@lifelog.local',
    role: 'admin',
  };
}

/**
 * API Route guard for `/api/admin/*` endpoints.
 * Returns either the verified admin identity or a ready-to-return 401/403 NextResponse.
 */
export async function requireAdminApiSession(
  request: NextRequest
): Promise<
  | { ok: true; admin: AdminIdentity }
  | { ok: false; response: NextResponse }
> {
  const auth = await authenticateApiRequest(request);
  if (!auth) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required.', code: 'UNAUTHORIZED' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  if (!isAdminUser(auth.user)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Administrator privileges are required for this endpoint.', code: 'FORBIDDEN' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }

  return {
    ok: true,
    admin: {
      id: auth.user.id,
      email: auth.user.email ?? 'admin@lifelog.local',
      role: 'admin',
    },
  };
}

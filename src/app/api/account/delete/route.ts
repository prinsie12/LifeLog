import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabasePublicConfig } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { deleteAuthenticatedAccount } from '@/services/account/account-lifecycle';

export const dynamic = 'force-dynamic';

const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
});

export async function POST(request: Request) {
  if (!getSupabasePublicConfig()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Type DELETE to confirm permanent account deletion.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Authentication required.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const result = await deleteAuthenticatedAccount(supabase, user.id);
    return NextResponse.json(
      { ok: true, removedMediaObjects: result.removedMediaObjects },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to delete your account right now. Please try again.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

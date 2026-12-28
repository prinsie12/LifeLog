import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPublicEnv, getSupabasePublicConfig } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const subscribeSchema = z.object({
  endpoint: z
    .url()
    .refine((value) => value.startsWith('https://'), 'Push endpoint must use HTTPS.'),
  expirationTime: z.number().nullable().optional(),
  deviceLabel: z.string().trim().max(120).optional(),
  keys: z.object({
    p256dh: z.string().trim().min(10).max(512),
    auth: z.string().trim().min(8).max(256),
  }),
});

const unsubscribeSchema = z
  .object({
    id: z.uuid().optional(),
    endpoint: z.url().optional(),
  })
  .refine((data) => Boolean(data.id || data.endpoint), {
    message: 'Provide either a subscription id or endpoint to revoke.',
  });

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  if (!getSupabasePublicConfig()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503, headers: NO_STORE }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const publicEnv = getPublicEnv();
  const vapidPublicKey = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;

  const { data: rows, error } = await supabase
    .from('notification_subscriptions')
    .select('id, endpoint, device_label, is_active, last_used_at, created_at')
    .eq('user_id', user.id)
    .eq('channel', 'web_push')
    .eq('is_active', true)
    .is('revoked_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Unable to load push subscriptions.' },
      { status: 500, headers: NO_STORE }
    );
  }

  return NextResponse.json(
    {
      configured: Boolean(vapidPublicKey),
      vapidPublicKey,
      subscriptions: (rows ?? []).map((row) => ({
        id: row.id,
        endpoint: row.endpoint,
        deviceLabel: row.device_label,
        isActive: row.is_active,
        lastUsedAt: row.last_used_at,
        createdAt: row.created_at,
      })),
    },
    { status: 200, headers: NO_STORE }
  );
}

export async function POST(request: Request) {
  if (!getSupabasePublicConfig()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503, headers: NO_STORE }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
  }

  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid Web Push subscription payload.' },
      { status: 400, headers: NO_STORE }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const expirationIso =
    typeof parsed.data.expirationTime === 'number' && Number.isFinite(parsed.data.expirationTime)
      ? new Date(parsed.data.expirationTime).toISOString()
      : null;

  const { data: saved, error: upsertError } = await supabase
    .from('notification_subscriptions')
    .upsert(
      {
        user_id: user.id,
        channel: 'web_push',
        endpoint: parsed.data.endpoint,
        keys: {
          p256dh: parsed.data.keys.p256dh,
          auth: parsed.data.keys.auth,
        },
        device_label: parsed.data.deviceLabel ?? 'Web Browser',
        expiration_time: expirationIso,
        is_active: true,
        revoked_at: null,
        failure_count: 0,
        last_error: null,
      },
      { onConflict: 'user_id,endpoint' }
    )
    .select('id, endpoint, device_label, is_active, created_at')
    .single();

  if (upsertError || !saved) {
    return NextResponse.json(
      { error: 'Could not save push subscription.' },
      { status: 500, headers: NO_STORE }
    );
  }

  await supabase
    .from('user_settings')
    .update({ web_push_enabled: true })
    .eq('user_id', user.id);

  return NextResponse.json(
    {
      ok: true,
      subscription: {
        id: saved.id,
        endpoint: saved.endpoint,
        deviceLabel: saved.device_label,
        isActive: saved.is_active,
        createdAt: saved.created_at,
      },
    },
    { status: 201, headers: NO_STORE }
  );
}

export async function DELETE(request: Request) {
  if (!getSupabasePublicConfig()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503, headers: NO_STORE }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400, headers: NO_STORE });
  }

  const parsed = unsubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Specify subscription id or endpoint to revoke.' },
      { status: 400, headers: NO_STORE }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const nowIso = new Date().toISOString();
  let revokeQuery = supabase
    .from('notification_subscriptions')
    .update({ is_active: false, revoked_at: nowIso })
    .eq('user_id', user.id)
    .eq('channel', 'web_push');

  if (parsed.data.id) {
    revokeQuery = revokeQuery.eq('id', parsed.data.id);
  } else if (parsed.data.endpoint) {
    revokeQuery = revokeQuery.eq('endpoint', parsed.data.endpoint);
  }

  const { error: revokeError } = await revokeQuery;
  if (revokeError) {
    return NextResponse.json(
      { error: 'Unable to revoke push subscription.' },
      { status: 500, headers: NO_STORE }
    );
  }

  const { count } = await supabase
    .from('notification_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('channel', 'web_push')
    .eq('is_active', true)
    .is('revoked_at', null);

  if ((count ?? 0) === 0) {
    await supabase
      .from('user_settings')
      .update({ web_push_enabled: false })
      .eq('user_id', user.id);
  }

  return NextResponse.json({ ok: true, remainingActive: count ?? 0 }, { status: 200, headers: NO_STORE });
}

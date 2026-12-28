import { NextResponse } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { exportUserPersonalData } from '@/services/account/account-lifecycle';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!getSupabasePublicConfig()) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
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
    const payload = await exportUserPersonalData(supabase, user);
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="lifelog-export-${dateStamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to generate your personal data export right now.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

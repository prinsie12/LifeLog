import { NextResponse, type NextRequest } from 'next/server';
import { requireAdminApiSession } from '@/lib/security/admin-auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordAdminAuditLog } from '@/services/admin/audit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const guard = await requireAdminApiSession(request);
  if (!guard.ok) return guard.response;

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('notification_subscriptions')
      .delete()
      .eq('is_active', false)
      .select('id');

    if (error) {
      throw new Error(error.message);
    }

    const removedCount = data?.length ?? 0;

    await recordAdminAuditLog({
      adminUserId: guard.admin.id,
      action: 'pulse.cleanup_push',
      metadata: { removedCount },
    });

    return NextResponse.json(
      { ok: true, removedCount },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to clean up push subscriptions.',
        code: 'PUSH_CLEANUP_ERROR',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

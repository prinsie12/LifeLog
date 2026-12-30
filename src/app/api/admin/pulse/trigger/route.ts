import { NextResponse, type NextRequest } from 'next/server';
import { requireSupabaseAdminConfig } from '@/lib/env.server';
import { requireAdminApiSession } from '@/lib/security/admin-auth';
import { recordAdminAuditLog } from '@/services/admin/audit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const guard = await requireAdminApiSession(request);
  if (!guard.ok) return guard.response;

  try {
    const { url, secretKey } = requireSupabaseAdminConfig();
    const fnUrl = `${url.replace(/\/+$/, '')}/functions/v1/lifelog-pulse`;

    const response = await fetch(fnUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secretKey}`,
      },
      body: JSON.stringify({
        triggerSource: 'admin_manual',
        batchSize: 25,
      }),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    await recordAdminAuditLog({
      adminUserId: guard.admin.id,
      action: 'pulse.manual_trigger',
      metadata: {
        httpStatus: response.status,
        claimedCount: typeof json.claimedCount === 'number' ? json.claimedCount : 0,
        processedCount: typeof json.processedCount === 'number' ? json.processedCount : 0,
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            typeof json.error === 'string'
              ? json.error
              : `lifelog-pulse worker returned HTTP ${response.status}.`,
          code: 'PULSE_WORKER_ERROR',
        },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { ok: true, result: json },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to trigger LIFE PULSE worker.',
        code: 'PULSE_TRIGGER_FAILED',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

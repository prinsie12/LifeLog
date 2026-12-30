import { NextResponse, type NextRequest } from 'next/server';
import { requireAdminApiSession } from '@/lib/security/admin-auth';
import { getAdminOverviewData } from '@/services/admin/metrics';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await requireAdminApiSession(request);
  if (!guard.ok) return guard.response;

  try {
    const data = await getAdminOverviewData();
    return NextResponse.json(data, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to load admin overview.',
        code: 'ADMIN_OVERVIEW_ERROR',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

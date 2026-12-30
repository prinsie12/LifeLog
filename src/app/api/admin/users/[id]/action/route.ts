import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { requireAdminApiSession } from '@/lib/security/admin-auth';
import { adminUserActionSchema, performAdminUserAction } from '@/services/admin/users';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiSession(request);
  if (!guard.ok) return guard.response;

  const { id: targetUserId } = await context.params;
  if (!targetUserId || targetUserId.length < 10) {
    return NextResponse.json(
      { error: 'Invalid target user identifier.', code: 'VALIDATION_ERROR' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const body = await request.json();
    const parsed = adminUserActionSchema.parse(body);
    const result = await performAdminUserAction({
      adminUserId: guard.admin.id,
      targetUserId,
      action: parsed.action,
    });
    return NextResponse.json(
      { ok: true, message: result.message },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Invalid admin user action.', code: 'VALIDATION_ERROR' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to complete admin user action.',
        code: 'ADMIN_USER_ACTION_ERROR',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

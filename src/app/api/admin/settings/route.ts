import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { requireAdminApiSession } from '@/lib/security/admin-auth';
import { recordAdminAuditLog } from '@/services/admin/audit';
import {
  getSystemSettings,
  updateSystemSettings,
  updateSystemSettingsSchema,
} from '@/services/admin/system-settings';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const guard = await requireAdminApiSession(request);
  if (!guard.ok) return guard.response;

  const settings = await getSystemSettings();
  return NextResponse.json(settings, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdminApiSession(request);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const parsed = updateSystemSettingsSchema.parse(body);
    const updated = await updateSystemSettings(guard.admin.id, parsed);

    await recordAdminAuditLog({
      adminUserId: guard.admin.id,
      action: 'system.settings_updated',
      metadata: {
        maintenanceMode: updated.maintenanceMode,
        signupsEnabled: updated.signupsEnabled,
        aiGlobalEnabled: updated.aiGlobalEnabled,
        voiceRemindersEnabled: updated.voiceRemindersEnabled,
        aiDailyLimitDefault: updated.aiDailyLimitDefault,
      },
    });

    return NextResponse.json(
      { ok: true, settings: updated },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Invalid system settings.', code: 'VALIDATION_ERROR' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unable to save system settings.',
        code: 'SYSTEM_SETTINGS_ERROR',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

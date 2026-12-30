import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/types/database';

export type AdminAuditAction =
  | 'pulse.manual_trigger'
  | 'pulse.cleanup_push'
  | 'user.suspend'
  | 'user.unsuspend'
  | 'user.resend_verification'
  | 'user.grant_admin'
  | 'user.revoke_admin'
  | 'system.settings_updated';

export interface RecordAdminAuditInput {
  adminUserId: string;
  action: AdminAuditAction;
  targetUserId?: string | null;
  metadata?: Record<string, Json | undefined>;
}

/**
 * Writes an immutable operational audit record for every mutating admin action.
 * Never store private user journal text, transcripts, or media paths in metadata.
 */
export async function recordAdminAuditLog(input: RecordAdminAuditInput): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from('admin_audit_logs').insert({
    admin_user_id: input.adminUserId,
    action: input.action,
    target_user_id: input.targetUserId ?? null,
    metadata: (input.metadata ?? {}) as NonNullable<Json>,
  });
  if (error) {
    throw new Error(`Unable to record admin audit log (${error.code ?? 'DB_ERROR'}).`);
  }
}

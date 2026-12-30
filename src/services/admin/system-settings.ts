import 'server-only';
import { z } from 'zod';
import { getServerEnv } from '@/lib/env.server';
import { createAdminClient } from '@/lib/supabase/admin';

export interface SystemSettingsState {
  maintenanceMode: boolean;
  signupsEnabled: boolean;
  aiGlobalEnabled: boolean;
  voiceRemindersEnabled: boolean;
  aiDailyLimitDefault: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsState = {
  maintenanceMode: false,
  signupsEnabled: true,
  aiGlobalEnabled: true,
  voiceRemindersEnabled: true,
  aiDailyLimitDefault: 120,
  updatedBy: null,
  updatedAt: null,
};

export const updateSystemSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  signupsEnabled: z.boolean().optional(),
  aiGlobalEnabled: z.boolean().optional(),
  voiceRemindersEnabled: z.boolean().optional(),
  aiDailyLimitDefault: z.number().int().min(5).max(2000).optional(),
});

export type UpdateSystemSettingsInput = z.infer<typeof updateSystemSettingsSchema>;

/**
 * Reads singleton platform controls safely. Degrades gracefully to safe defaults
 * if SUPABASE_SECRET_KEY is absent (e.g. unit test mocks or local frontend preview).
 */
export async function getSystemSettings(): Promise<SystemSettingsState> {
  const env = getServerEnv();
  if (!env.SUPABASE_SECRET_KEY) {
    return { ...DEFAULT_SYSTEM_SETTINGS };
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('system_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return { ...DEFAULT_SYSTEM_SETTINGS };
    }

    return {
      maintenanceMode: data.maintenance_mode,
      signupsEnabled: data.signups_enabled,
      aiGlobalEnabled: data.ai_global_enabled,
      voiceRemindersEnabled: data.voice_reminders_enabled,
      aiDailyLimitDefault: data.ai_daily_limit_default,
      updatedBy: data.updated_by,
      updatedAt: data.updated_at,
    };
  } catch {
    return { ...DEFAULT_SYSTEM_SETTINGS };
  }
}

export async function updateSystemSettings(
  adminUserId: string,
  patch: UpdateSystemSettingsInput
): Promise<SystemSettingsState> {
  const admin = createAdminClient();
  const updateRow: Record<string, unknown> = {
    updated_by: adminUserId,
    updated_at: new Date().toISOString(),
  };

  if (patch.maintenanceMode !== undefined) updateRow.maintenance_mode = patch.maintenanceMode;
  if (patch.signupsEnabled !== undefined) updateRow.signups_enabled = patch.signupsEnabled;
  if (patch.aiGlobalEnabled !== undefined) updateRow.ai_global_enabled = patch.aiGlobalEnabled;
  if (patch.voiceRemindersEnabled !== undefined) {
    updateRow.voice_reminders_enabled = patch.voiceRemindersEnabled;
  }
  if (patch.aiDailyLimitDefault !== undefined) {
    updateRow.ai_daily_limit_default = patch.aiDailyLimitDefault;
  }

  const { data, error } = await admin
    .from('system_settings')
    .upsert({ id: 'default', ...updateRow }, { onConflict: 'id' })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error('Failed to update system settings.');
  }

  return {
    maintenanceMode: data.maintenance_mode,
    signupsEnabled: data.signups_enabled,
    aiGlobalEnabled: data.ai_global_enabled,
    voiceRemindersEnabled: data.voice_reminders_enabled,
    aiDailyLimitDefault: data.ai_daily_limit_default,
    updatedBy: data.updated_by,
    updatedAt: data.updated_at,
  };
}

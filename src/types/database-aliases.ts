import type { Database } from '@/types/database';
import type { ThemePreference } from '@/types/domain';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type UserSettingsRow = Database['public']['Tables']['user_settings']['Row'];
export type { ThemePreference };

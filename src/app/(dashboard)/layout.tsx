import { AppShell } from '@/components/layout/app-shell';
import { ThemeSync } from '@/components/providers/theme-sync';
import { WorkspaceProvider } from '@/components/providers/workspace-provider';
import { requireOnboardedContext } from '@/features/auth/server';
import { getSupabasePublicConfig } from '@/lib/env';
import { isAdminUser } from '@/lib/security/admin-auth';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';
import type { ThemePreference } from '@/types/domain';

function toThemePreference(value: string): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const hasSupabase = getSupabasePublicConfig() !== null;

  if (!hasSupabase && isLocalFrontendPreviewAllowed()) {
    return (
      <WorkspaceProvider mode="local-preview">
        <AppShell>{children}</AppShell>
      </WorkspaceProvider>
    );
  }

  const { user, profile, settings } = await requireOnboardedContext();
  const safeTheme = toThemePreference(settings.theme);

  return (
    <WorkspaceProvider
      mode="supabase"
      initialProfile={{
        displayName: profile.display_name,
        email: user.email ?? '',
        timezone: profile.timezone,
      }}
      initialSettings={{
        theme: safeTheme,
        aiEnabled: settings.ai_enabled,
        audioTranscriptionConsent: settings.audio_transcription_consent,
        inAppNotificationsEnabled: settings.in_app_notifications_enabled,
        webPushEnabled: settings.web_push_enabled,
        quietHoursEnabled: Boolean(settings.quiet_hours_start && settings.quiet_hours_end),
        quietHoursStart: settings.quiet_hours_start?.slice(0, 5) ?? '22:00',
        quietHoursEnd: settings.quiet_hours_end?.slice(0, 5) ?? '07:00',
      }}
    >
      <ThemeSync persistedTheme={safeTheme} />
      <AppShell isAdmin={isAdminUser(user)}>{children}</AppShell>
    </WorkspaceProvider>
  );
}

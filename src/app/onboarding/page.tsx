import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireAuthenticatedContext } from '@/features/auth/server';
import { OnboardingWizard } from '@/features/onboarding/components/onboarding-wizard';
import {
  createDefaultOnboardingState,
  parseNotificationPermissionFromPreferences,
  parseOnboardingStateFromPreferences,
} from '@/features/onboarding/types';
import { getSupportedTimeZones } from '@/lib/dates/timezone';
import { getSupabasePublicConfig } from '@/lib/env';
import { getIntegrationReadiness } from '@/lib/env.server';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Personal Setup',
};

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const supportedTimeZones = getSupportedTimeZones();
  const hasSupabase = getSupabasePublicConfig() !== null;
  const localPreviewMode = !hasSupabase && isLocalFrontendPreviewAllowed();
  const readiness = getIntegrationReadiness();

  if (localPreviewMode) {
    return (
      <OnboardingWizard
        initialDisplayName="Personal Workspace"
        initialAvatarStoragePath={null}
        initialAvatarPreviewUrl={null}
        initialTimezone="UTC"
        initialTheme="system"
        initialInAppEnabled={true}
        initialWebPushEnabled={false}
        initialAiEnabled={true}
        initialQuietHoursStart="22:00"
        initialQuietHoursEnd="07:00"
        initialOnboardingState={createDefaultOnboardingState()}
        initialPermissionStatus="unknown"
        supportedTimeZones={supportedTimeZones}
        aiProviderConfigured={readiness.aiProvider}
        localPreviewMode
      />
    );
  }

  const { user, profile, settings } = await requireAuthenticatedContext();

  if (profile.onboarding_completed_at) {
    redirect('/home');
  }

  let avatarPreviewUrl: string | null = null;
  if (profile.avatar_storage_path) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.storage
        .from('lifelog-media')
        .createSignedUrl(profile.avatar_storage_path, 3600);
      avatarPreviewUrl = data?.signedUrl ?? null;
    } catch {
      avatarPreviewUrl = null;
    }
  }

  const initialOnboardingState = parseOnboardingStateFromPreferences(
    settings.preferences,
    profile.onboarding_completed_at
  );
  const initialPermission = parseNotificationPermissionFromPreferences(settings.preferences);

  return (
    <OnboardingWizard
      userId={user.id}
      initialDisplayName={profile.display_name}
      initialAvatarStoragePath={profile.avatar_storage_path}
      initialAvatarPreviewUrl={avatarPreviewUrl}
      initialTimezone={profile.timezone}
      initialTheme={
        settings.theme === 'light' || settings.theme === 'dark' || settings.theme === 'system'
          ? settings.theme
          : 'system'
      }
      initialInAppEnabled={settings.in_app_notifications_enabled}
      initialWebPushEnabled={settings.web_push_enabled}
      initialAiEnabled={settings.ai_enabled}
      initialQuietHoursStart={settings.quiet_hours_start}
      initialQuietHoursEnd={settings.quiet_hours_end}
      initialOnboardingState={initialOnboardingState}
      initialPermissionStatus={initialPermission.status}
      supportedTimeZones={supportedTimeZones}
      aiProviderConfigured={readiness.aiProvider}
    />
  );
}

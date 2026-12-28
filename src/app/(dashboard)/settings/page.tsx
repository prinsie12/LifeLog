import type { Metadata } from 'next';
import { LocalSettingsPanel } from '@/features/auth/components/local-settings-panel';
import { SettingsPanel } from '@/features/auth/components/settings-panel';
import { requireOnboardedContext } from '@/features/auth/server';
import { getSupportedTimeZones } from '@/lib/dates/timezone';
import { getSupabasePublicConfig } from '@/lib/env';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const metadata: Metadata = {
  title: 'Settings',
};

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const supportedTimeZones = getSupportedTimeZones();
  const hasSupabase = getSupabasePublicConfig() !== null;

  if (!hasSupabase && isLocalFrontendPreviewAllowed()) {
    return (
      <div className="space-y-8">
        <header className="space-y-1 border-b border-line pb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>
          <p className="text-sm text-ink-secondary">
            Manage your profile, timezone, theme, notification rules, AI privacy, and data export.
          </p>
        </header>
        <LocalSettingsPanel supportedTimeZones={supportedTimeZones} />
      </div>
    );
  }

  const { user, profile, settings } = await requireOnboardedContext();

  return (
    <div className="space-y-8">
      <header className="space-y-1 border-b border-line pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>
        <p className="text-sm text-ink-secondary">
          Manage your personal profile, timezone, theme, notification rules, and privacy controls.
        </p>
      </header>

      <SettingsPanel
        email={user.email}
        profile={profile}
        settings={settings}
        supportedTimeZones={supportedTimeZones}
      />
    </div>
  );
}

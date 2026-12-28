import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { OnboardingForm } from '@/features/auth/components/onboarding-form';
import { requireAuthenticatedContext } from '@/features/auth/server';
import { getSupportedTimeZones } from '@/lib/dates/timezone';
import { getSupabasePublicConfig } from '@/lib/env';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const metadata: Metadata = {
  title: 'Profile Setup',
};

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const supportedTimeZones = getSupportedTimeZones();
  const hasSupabase = getSupabasePublicConfig() !== null;
  const localPreviewMode = !hasSupabase && isLocalFrontendPreviewAllowed();

  if (localPreviewMode) {
    return (
      <div className="min-h-dvh bg-canvas text-ink">
        <header className="border-b border-line bg-canvas">
          <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface"
              >
                <span className="h-3.5 w-0.5 rounded-full bg-accent" />
              </span>
              <div>
                <p className="text-sm font-semibold tracking-tight text-ink">LIFELOG</p>
                <p className="text-xs text-ink-muted">Initial Account Setup · Local Preview</p>
              </div>
            </div>
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
          <div className="space-y-2">
            <Badge variant="accent">Workflow 1 · Profile Setup</Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Configure your personal timeline
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Set your display name, local timezone, theme, and notification preferences. You can
              update every setting at any time.
            </p>
          </div>

          <OnboardingForm
            initialDisplayName="Personal Workspace"
            initialTimezone="UTC"
            initialTheme="system"
            initialInAppEnabled={true}
            initialWebPushEnabled={false}
            initialQuietHoursStart={null}
            initialQuietHoursEnd={null}
            supportedTimeZones={supportedTimeZones}
            localPreviewMode
          />
        </main>
      </div>
    );
  }

  const { profile, settings } = await requireAuthenticatedContext();

  if (profile.onboarding_completed_at) {
    redirect('/home');
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface"
            >
              <span className="h-3.5 w-0.5 rounded-full bg-accent" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-ink">LIFELOG</p>
              <p className="text-xs text-ink-muted">Initial Account Setup</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
        <div className="space-y-2">
          <Badge variant="accent">Workflow 1 · Profile Setup</Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Configure your personal timeline
          </h1>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Set your display name, local timezone, theme, and notification preferences. You can
            update every setting at any time.
          </p>
        </div>

        <OnboardingForm
          initialDisplayName={profile.display_name}
          initialTimezone={profile.timezone}
          initialTheme={
            settings.theme === 'light' || settings.theme === 'dark' || settings.theme === 'system'
              ? settings.theme
              : 'system'
          }
          initialInAppEnabled={settings.in_app_notifications_enabled}
          initialWebPushEnabled={settings.web_push_enabled}
          initialQuietHoursStart={settings.quiet_hours_start}
          initialQuietHoursEnd={settings.quiet_hours_end}
          supportedTimeZones={supportedTimeZones}
        />
      </main>
    </div>
  );
}

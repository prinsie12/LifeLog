'use client';

import * as React from 'react';
import {
  Bell,
  Download,
  Globe,
  Layers,
  Monitor,
  Moon,
  RotateCcw,
  Shield,
  Sun,
  UserRound,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { isValidTimeZone } from '@/lib/dates/timezone';
import { cn } from '@/lib/utilities/cn';
import type { ThemePreference } from '@/types/domain';

interface LocalSettingsPanelProps {
  supportedTimeZones: string[];
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

function ProfileTimezoneForm({
  initialDisplayName,
  initialTimezone,
  supportedTimeZones,
  onSave,
}: {
  initialDisplayName: string;
  initialTimezone: string;
  supportedTimeZones: string[];
  onSave: (displayName: string, timezone: string) => void;
}) {
  const [displayName, setDisplayName] = React.useState(initialDisplayName);
  const [timezone, setTimezone] = React.useState(initialTimezone);

  const handleSaveProfile = (event: React.FormEvent) => {
    event.preventDefault();
    if (!displayName.trim() || !isValidTimeZone(timezone)) return;
    onSave(displayName.trim(), timezone);
  };

  return (
    <form onSubmit={handleSaveProfile} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="local-name" required>
            Display name
          </Label>
          <Input
            id="local-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="local-tz" required>
              Timezone
            </Label>
            <button
              type="button"
              onClick={() => {
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
                if (tz && isValidTimeZone(tz)) setTimezone(tz);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              <Globe className="size-3.5" aria-hidden="true" />
              Detect browser
            </button>
          </div>
          <Select id="local-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {supportedTimeZones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit">Save profile</Button>
      </div>
    </form>
  );
}

export function LocalSettingsPanel({ supportedTimeZones }: LocalSettingsPanelProps) {
  const { setTheme } = useTheme();
  const {
    state,
    updateProfile,
    updateSettings,
    loadOptInSampleData,
    resetLocalWorkspace,
  } = useWorkspace();

  const [confirmClear, setConfirmClear] = React.useState(false);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lifelog-export-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10">
      <Alert variant="info" title="Local Frontend Workspace">
        Changes save immediately to this browser&apos;s local storage so you can design and test the
        full frontend without backend credentials. Connect Supabase in{' '}
        <code className="font-mono text-xs">.env.local</code> whenever you are ready to enable cloud
        authentication and RLS persistence.
      </Alert>

      {/* Profile & Timezone */}
      <section className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <UserRound className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink">Profile & Timezone</h2>
        </div>

        <ProfileTimezoneForm
          key={`${state.profile.displayName}:${state.profile.timezone}`}
          initialDisplayName={state.profile.displayName}
          initialTimezone={state.profile.timezone}
          supportedTimeZones={supportedTimeZones}
          onSave={(displayName, timezone) => updateProfile({ displayName, timezone })}
        />
      </section>

      {/* Appearance */}
      <section className="space-y-4 border-b border-line pb-8">
        <div>
          <h2 className="text-base font-semibold text-ink">Appearance</h2>
          <p className="text-xs text-ink-muted">
            Switch between Light, Dark, and System themes with zero flash.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {THEME_OPTIONS.map(({ value, label, Icon }) => {
            const active = state.settings.theme === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setTheme(value);
                  updateSettings({ theme: value });
                }}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent-soft/60 text-ink'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                )}
              >
                <Icon
                  className={cn('size-4', active ? 'text-accent' : 'text-ink-muted')}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Notifications & Quiet Hours */}
      <section className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink">Notifications & Quiet Hours</h2>
        </div>

        <div className="divide-y divide-line rounded-lg border border-line bg-surface">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p id="loc-inapp" className="text-sm font-medium text-ink">
                In-app notifications
              </p>
              <p className="text-xs text-ink-muted">Show LIFE PULSE alerts in the top tray.</p>
            </div>
            <Switch
              aria-labelledby="loc-inapp"
              checked={state.settings.inAppNotificationsEnabled}
              onCheckedChange={(val) => updateSettings({ inAppNotificationsEnabled: val })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p id="loc-quiet" className="text-sm font-medium text-ink">
                Quiet hours
              </p>
              <p className="text-xs text-ink-muted">Suppress alerts during configured rest hours.</p>
            </div>
            <Switch
              aria-labelledby="loc-quiet"
              checked={state.settings.quietHoursEnabled}
              onCheckedChange={(val) => updateSettings({ quietHoursEnabled: val })}
            />
          </div>

          {state.settings.quietHoursEnabled && (
            <div className="grid gap-3 px-4 py-3.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="loc-qstart">Start</Label>
                <Input
                  id="loc-qstart"
                  type="time"
                  value={state.settings.quietHoursStart ?? '22:00'}
                  onChange={(e) => updateSettings({ quietHoursStart: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="loc-qend">End</Label>
                <Input
                  id="loc-qend"
                  type="time"
                  value={state.settings.quietHoursEnd ?? '07:00'}
                  onChange={(e) => updateSettings({ quietHoursEnd: e.target.value })}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* AI & Privacy Controls */}
      <section className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <Shield className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink">AI Assistance & Consent</h2>
        </div>

        <div className="divide-y divide-line rounded-lg border border-line bg-surface">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p id="loc-ai" className="text-sm font-medium text-ink">
                Enable AI suggestions
              </p>
              <p className="text-xs text-ink-muted">
                Disable at any time; core timeline and reminders never depend on AI.
              </p>
            </div>
            <Switch
              aria-labelledby="loc-ai"
              checked={state.settings.aiEnabled}
              onCheckedChange={(val) => updateSettings({ aiEnabled: val })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p id="loc-transcribe" className="text-sm font-medium text-ink">
                Voice transcription consent
              </p>
              <p className="text-xs text-ink-muted">
                Explicit opt-in required for optional audio transcription.
              </p>
            </div>
            <Switch
              aria-labelledby="loc-transcribe"
              checked={state.settings.audioTranscriptionConsent}
              onCheckedChange={(val) => updateSettings({ audioTranscriptionConsent: val })}
            />
          </div>
        </div>
      </section>

      {/* Data Ownership & Local Workspace Tools */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-ink">Data Export & Local Workspace</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="button" variant="outline" size="sm" onClick={handleExportJson}>
            <Download className="size-3.5" aria-hidden="true" />
            Export personal data (JSON)
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={loadOptInSampleData}>
            <Layers className="size-3.5" aria-hidden="true" />
            Load sample timeline
          </Button>
          {!confirmClear ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-status-danger hover:text-status-danger"
              onClick={() => setConfirmClear(true)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Clear local workspace
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  resetLocalWorkspace();
                  setConfirmClear(false);
                }}
              >
                Confirm clear all
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

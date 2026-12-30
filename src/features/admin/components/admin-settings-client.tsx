'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, Save } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { SystemSettingsState } from '@/services/admin/system-settings';

export function AdminSettingsClient({
  initialSettings,
}: {
  initialSettings: SystemSettingsState;
}) {
  const router = useRouter();
  const [maintenanceMode, setMaintenanceMode] = React.useState(initialSettings.maintenanceMode);
  const [signupsEnabled, setSignupsEnabled] = React.useState(initialSettings.signupsEnabled);
  const [aiGlobalEnabled, setAiGlobalEnabled] = React.useState(initialSettings.aiGlobalEnabled);
  const [voiceRemindersEnabled, setVoiceRemindersEnabled] = React.useState(
    initialSettings.voiceRemindersEnabled
  );
  const [aiDailyLimit, setAiDailyLimit] = React.useState(
    String(initialSettings.aiDailyLimitDefault)
  );
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const parsedLimit = Number.parseInt(aiDailyLimit, 10);
  const isDirty =
    maintenanceMode !== initialSettings.maintenanceMode ||
    signupsEnabled !== initialSettings.signupsEnabled ||
    aiGlobalEnabled !== initialSettings.aiGlobalEnabled ||
    voiceRemindersEnabled !== initialSettings.voiceRemindersEnabled ||
    parsedLimit !== initialSettings.aiDailyLimitDefault;

  const handleReset = () => {
    setMaintenanceMode(initialSettings.maintenanceMode);
    setSignupsEnabled(initialSettings.signupsEnabled);
    setAiGlobalEnabled(initialSettings.aiGlobalEnabled);
    setVoiceRemindersEnabled(initialSettings.voiceRemindersEnabled);
    setAiDailyLimit(String(initialSettings.aiDailyLimitDefault));
    setFeedback(null);
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    if (!Number.isInteger(parsedLimit) || parsedLimit < 5 || parsedLimit > 2000) {
      setFeedback({
        variant: 'error',
        text: 'AI daily limit must be a whole number between 5 and 2000.',
      });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          maintenanceMode,
          signupsEnabled,
          aiGlobalEnabled,
          voiceRemindersEnabled,
          aiDailyLimitDefault: parsedLimit,
        }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        error?: string;
        settings?: SystemSettingsState;
      };

      if (!response.ok) {
        setFeedback({
          variant: 'error',
          text: json.error ?? 'Failed to save platform controls.',
        });
        return;
      }

      setFeedback({
        variant: 'success',
        text: 'Platform controls saved and recorded in the immutable admin audit log.',
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: 'error',
        text: 'Network error while saving platform controls.',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleRows = [
    {
      id: 'ctrl-signups',
      label: 'Allow New Account Registrations',
      description:
        'When disabled, new sign-ups are blocked server-side while existing accounts continue signing in normally.',
      checked: signupsEnabled,
      onChange: setSignupsEnabled,
    },
    {
      id: 'ctrl-ai-global',
      label: 'Global AI Intelligence Kill-Switch',
      description:
        'Enables or pauses all server-side AI endpoints across Web and Mobile. Core LIFELOG timelines and reminders stay fully usable.',
      checked: aiGlobalEnabled,
      onChange: setAiGlobalEnabled,
    },
    {
      id: 'ctrl-voice-reminders',
      label: 'Voice-to-Reminder Transcription',
      description:
        'Allows server-side voice audio transcription in LIFE PULSE reminder creation when AI is globally enabled.',
      checked: voiceRemindersEnabled,
      onChange: setVoiceRemindersEnabled,
    },
    {
      id: 'ctrl-maintenance',
      label: 'Maintenance Mode Flag',
      description:
        'Broadcasts maintenance status in platform settings for scheduled infrastructure windows.',
      checked: maintenanceMode,
      onChange: setMaintenanceMode,
    },
  ];

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="divide-y divide-line rounded-xl border border-line bg-surface">
        {toggleRows.map((row) => (
          <div
            key={row.id}
            className="flex items-start justify-between gap-4 px-5 py-4"
          >
            <div className="space-y-0.5">
              <label htmlFor={row.id} className="text-sm font-medium text-ink cursor-pointer">
                {row.label}
              </label>
              <p className="text-xs text-ink-secondary max-w-2xl">{row.description}</p>
            </div>
            <Switch
              id={row.id}
              checked={row.checked}
              onCheckedChange={row.onChange}
              disabled={saving}
              className="mt-0.5"
            />
          </div>
        ))}

        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <label htmlFor="ctrl-ai-limit" className="text-sm font-medium text-ink">
              Default Per-User Daily AI Request Quota
            </label>
            <p className="text-xs text-ink-secondary max-w-2xl">
              Enforced server-side by the AI guard across all users (allowed range: 5–2000 requests
              per rolling 24 hours).
            </p>
          </div>
          <div className="w-full sm:w-36">
            <Input
              id="ctrl-ai-limit"
              type="number"
              min={5}
              max={2000}
              step={1}
              value={aiDailyLimit}
              onChange={(e) => setAiDailyLimit(e.target.value)}
              disabled={saving}
              className="font-mono text-right"
            />
          </div>
        </div>
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.text}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-[11px] text-ink-muted">
          {initialSettings.updatedAt
            ? `Last updated: ${initialSettings.updatedAt.replace('T', ' ').slice(0, 19)}Z`
            : 'Using default platform controls'}
        </p>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!isDirty || saving}
            onClick={handleReset}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>Reset</span>
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!isDirty || saving}>
            <Save className="size-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving…' : 'Save Platform Controls'}</span>
          </Button>
        </div>
      </div>
    </form>
  );
}

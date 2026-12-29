'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Bell,
  Download,
  Globe,
  Lock,
  Mic,
  Monitor,
  Moon,
  Shield,
  Square,
  Sun,
  Trash2,
  Upload,
  UserRound,
  Volume2,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  resetPasswordAction,
  signOutAction,
  updateAiSettingsAction,
  updateAppearanceSettingsAction,
  updateNotificationSettingsAction,
  updateProfileSettingsAction,
  type ActionResult,
} from '@/features/auth/actions';
import {
  aiSettingsSchema,
  notificationSettingsSchema,
  profileSettingsSchema,
  resetPasswordSchema,
  type AiSettingsInput,
  type NotificationSettingsInput,
  type ProfileSettingsInput,
  type ResetPasswordInput,
} from '@/features/auth/schemas';
import { isValidTimeZone } from '@/lib/dates/timezone';
import {
  getBrowserPushStatus,
  subscribeBrowserWebPush,
  unsubscribeBrowserWebPush,
  type BrowserPushState,
} from '@/lib/notifications/web-push-client';
import {
  ALERT_DURATION_OPTIONS,
  ALERT_REPEAT_OPTIONS,
  playWebPulseAlertSound,
  PULSE_ALERT_SOUNDS,
  type PulseAlertSoundId,
} from '@/lib/pulse/alert-sounds';
import { cn } from '@/lib/utilities/cn';
import type { ProfileRow, ThemePreference, UserSettingsRow } from '@/types/database-aliases';

interface SettingsPanelProps {
  email: string | undefined;
  profile: ProfileRow;
  settings: UserSettingsRow;
  supportedTimeZones: string[];
}

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
] as const;

function stripSeconds(timeValue: string | null): string | null {
  if (!timeValue) return null;
  return timeValue.slice(0, 5);
}

export function SettingsPanel({
  email,
  profile,
  settings,
  supportedTimeZones,
}: SettingsPanelProps) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const {
    state: workspaceState,
    updateProfile,
    updateSettings,
    previewPixelAlert,
    savePulsePreferences,
    uploadCustomPulseSound,
  } = useWorkspace();
  const [soundUploadBusy, setSoundUploadBusy] = React.useState(false);
  const [soundRecording, setSoundRecording] = React.useState(false);
  const [soundRecSec, setSoundRecSec] = React.useState(0);
  const [soundError, setSoundError] = React.useState<string | null>(null);
  const customSoundInputRef = React.useRef<HTMLInputElement>(null);
  const soundMediaRef = React.useRef<MediaRecorder | null>(null);
  const soundChunksRef = React.useRef<Blob[]>([]);
  const soundTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (soundTimerRef.current) window.clearInterval(soundTimerRef.current);
      if (soundMediaRef.current && soundMediaRef.current.state !== 'inactive') {
        soundMediaRef.current.stop();
      }
    };
  }, []);

  const handleToggleRecordCustomSound = async () => {
    setSoundError(null);
    if (soundRecording) {
      if (soundTimerRef.current) {
        window.clearInterval(soundTimerRef.current);
        soundTimerRef.current = null;
      }
      soundMediaRef.current?.stop();
      setSoundRecording(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setSoundError('Microphone recording is not supported in this browser. Use Upload instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      soundChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) soundChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = (recorder.mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
        const ext = type.includes('mp4') ? 'm4a' : 'webm';
        const file = new File(soundChunksRef.current, `custom-alert-${Date.now()}.${ext}`, {
          type,
        });
        if (file.size < 64) {
          setSoundError('Recorded clip was too short. Try again.');
          return;
        }
        setSoundUploadBusy(true);
        try {
          await uploadCustomPulseSound(file);
        } catch (err) {
          setSoundError(err instanceof Error ? err.message : 'Unable to save recorded alert clip.');
        } finally {
          setSoundUploadBusy(false);
        }
      };

      soundMediaRef.current = recorder;
      recorder.start();
      setSoundRecSec(0);
      setSoundRecording(true);
      soundTimerRef.current = window.setInterval(() => {
        setSoundRecSec((s) => {
          if (s + 1 >= 30) {
            if (soundTimerRef.current) window.clearInterval(soundTimerRef.current);
            recorder.stop();
            setSoundRecording(false);
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setSoundError('Microphone permission was denied.');
    }
  };

  const handleUploadCustomSound = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setSoundError(null);
    setSoundUploadBusy(true);
    try {
      await uploadCustomPulseSound(file);
    } catch (err) {
      setSoundError(err instanceof Error ? err.message : 'Unable to upload custom alert clip.');
    } finally {
      setSoundUploadBusy(false);
    }
  };

  // 1. Profile & Timezone Form
  const [profileResult, setProfileResult] = React.useState<ActionResult | null>(null);
  const [isSavingProfile, startProfileTransition] = React.useTransition();
  const profileForm = useForm<ProfileSettingsInput>({
    resolver: zodResolver(profileSettingsSchema),
    defaultValues: {
      displayName: profile.display_name,
      timezone: profile.timezone,
    },
  });

  const handleDetectTimezone = () => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && isValidTimeZone(detected)) {
      profileForm.setValue('timezone', detected, { shouldDirty: true, shouldValidate: true });
    }
  };

  const onSaveProfile = (values: ProfileSettingsInput) => {
    setProfileResult(null);
    startProfileTransition(async () => {
      const result = await updateProfileSettingsAction(values);
      setProfileResult(result);
      if (result.ok) {
        updateProfile({
          displayName: values.displayName.trim(),
          timezone: values.timezone,
        });
        router.refresh();
      }
    });
  };

  // 2. Appearance Selector
  const initialTheme: ThemePreference =
    settings.theme === 'light' || settings.theme === 'dark' || settings.theme === 'system'
      ? settings.theme
      : 'system';
  const [selectedTheme, setSelectedTheme] = React.useState<ThemePreference>(initialTheme);
  const [themeResult, setThemeResult] = React.useState<ActionResult | null>(null);
  const [isSavingTheme, startThemeTransition] = React.useTransition();

  const handleSelectTheme = (nextTheme: ThemePreference) => {
    setSelectedTheme(nextTheme);
    setTheme(nextTheme);
    setThemeResult(null);
    startThemeTransition(async () => {
      const result = await updateAppearanceSettingsAction({ theme: nextTheme });
      setThemeResult(result);
      if (result.ok) {
        updateSettings({ theme: nextTheme });
        router.refresh();
      }
    });
  };

  // 3. Notifications & Quiet Hours Form
  const initialStart = stripSeconds(settings.quiet_hours_start);
  const initialEnd = stripSeconds(settings.quiet_hours_end);
  const [notifResult, setNotifResult] = React.useState<ActionResult | null>(null);
  const [isSavingNotif, startNotifTransition] = React.useTransition();
  const notifForm = useForm<NotificationSettingsInput>({
    resolver: zodResolver(notificationSettingsSchema),
    defaultValues: {
      inAppNotificationsEnabled: settings.in_app_notifications_enabled,
      webPushEnabled: settings.web_push_enabled,
      quietHoursEnabled: Boolean(initialStart && initialEnd),
      quietHoursStart: initialStart ?? '22:00',
      quietHoursEnd: initialEnd ?? '07:00',
    },
  });
  const quietHoursEnabled = useWatch({
    control: notifForm.control,
    name: 'quietHoursEnabled',
  });

  // 3b. Browser Web Push subscription lifecycle
  const [pushState, setPushState] = React.useState<BrowserPushState>('unsubscribed');
  const [pushVapidKey, setPushVapidKey] = React.useState<string | null>(null);
  const [pushDeviceCount, setPushDeviceCount] = React.useState<number>(0);
  const [pushBusy, setPushBusy] = React.useState(false);
  const [pushNotice, setPushNotice] = React.useState<{
    variant: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    void Promise.all([
      getBrowserPushStatus(),
      fetch('/api/notifications/subscriptions', { credentials: 'same-origin', cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ]).then(([browserStatus, serverData]) => {
      if (!active) return;
      setPushState(browserStatus.state);
      if (serverData && typeof serverData === 'object') {
        const parsed = serverData as {
          vapidPublicKey?: string | null;
          subscriptions?: Array<{ id: string }>;
        };
        setPushVapidKey(parsed.vapidPublicKey ?? null);
        setPushDeviceCount(Array.isArray(parsed.subscriptions) ? parsed.subscriptions.length : 0);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleBrowserPush = async () => {
    setPushBusy(true);
    setPushNotice(null);
    try {
      if (pushState === 'subscribed') {
        const res = await unsubscribeBrowserWebPush();
        if (!res.ok) {
          setPushNotice({ variant: 'error', text: res.error ?? 'Could not disable Web Push.' });
        } else {
          setPushState('unsubscribed');
          setPushDeviceCount((c) => Math.max(0, c - 1));
          setPushNotice({ variant: 'info', text: 'Browser Web Push disabled on this device.' });
        }
      } else {
        if (!pushVapidKey) {
          setPushNotice({
            variant: 'error',
            text: 'Web Push VAPID public key is not configured on this server yet.',
          });
          return;
        }
        const res = await subscribeBrowserWebPush(pushVapidKey);
        if (!res.ok) {
          setPushNotice({ variant: 'error', text: res.error ?? 'Could not enable Web Push.' });
          const refreshed = await getBrowserPushStatus();
          setPushState(refreshed.state);
        } else {
          setPushState('subscribed');
          setPushDeviceCount((c) => Math.max(1, c + 1));
          notifForm.setValue('webPushEnabled', true);
          setPushNotice({
            variant: 'success',
            text: 'Browser Web Push enabled for this device.',
          });
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const onSaveNotifications = (values: NotificationSettingsInput) => {
    setNotifResult(null);
    startNotifTransition(async () => {
      const payload: NotificationSettingsInput = {
        ...values,
        quietHoursStart: values.quietHoursEnabled ? values.quietHoursStart : null,
        quietHoursEnd: values.quietHoursEnabled ? values.quietHoursEnd : null,
      };
      const result = await updateNotificationSettingsAction(payload);
      setNotifResult(result);
      if (result.ok) {
        updateSettings({
          inAppNotificationsEnabled: payload.inAppNotificationsEnabled,
          webPushEnabled: payload.webPushEnabled,
          quietHoursEnabled: payload.quietHoursEnabled,
          quietHoursStart: payload.quietHoursStart ?? '22:00',
          quietHoursEnd: payload.quietHoursEnd ?? '07:00',
        });
        router.refresh();
      }
    });
  };

  // 4. AI & Privacy Controls Form
  const [aiResult, setAiResult] = React.useState<ActionResult | null>(null);
  const [isSavingAi, startAiTransition] = React.useTransition();
  const aiForm = useForm<AiSettingsInput>({
    resolver: zodResolver(aiSettingsSchema),
    defaultValues: {
      aiEnabled: settings.ai_enabled,
      audioTranscriptionConsent: settings.audio_transcription_consent,
    },
  });

  const onSaveAi = (values: AiSettingsInput) => {
    setAiResult(null);
    startAiTransition(async () => {
      const result = await updateAiSettingsAction(values);
      setAiResult(result);
      if (result.ok) {
        updateSettings({
          aiEnabled: values.aiEnabled,
          audioTranscriptionConsent: values.audioTranscriptionConsent,
        });
        router.refresh();
      }
    });
  };

  // 5. Change Password Form
  const [pwResult, setPwResult] = React.useState<ActionResult | null>(null);
  const [isSavingPw, startPwTransition] = React.useTransition();
  const pwForm = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onChangePassword = (values: ResetPasswordInput) => {
    setPwResult(null);
    startPwTransition(async () => {
      const result = await resetPasswordAction(values);
      setPwResult(result);
      if (result.ok) {
        pwForm.reset();
      }
    });
  };

  // 6. Personal Data Export & Permanent Account Deletion
  const [exportingData, setExportingData] = React.useState(false);
  const [exportMessage, setExportMessage] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);
  const [deletePanelOpen, setDeletePanelOpen] = React.useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = React.useState('');
  const [deletingAccount, setDeletingAccount] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const handleExportPersonalData = async () => {
    setExportingData(true);
    setExportMessage(null);
    try {
      const res = await fetch('/api/account/export', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || 'Could not generate personal data export.');
      }
      const blob = await res.blob();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lifelog-export-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportMessage({
        variant: 'success',
        text: 'Complete personal archive exported as JSON.',
      });
    } catch (err) {
      setExportMessage({
        variant: 'error',
        text: err instanceof Error ? err.message : 'Unable to export personal data.',
      });
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (deleteConfirmation.trim() !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm permanent account deletion.');
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !body?.ok) {
        throw new Error(body?.error || 'Unable to delete account right now.');
      }
      router.replace('/login?deleted=1');
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Account deletion failed.');
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Profile & Timezone */}
      <section aria-labelledby="settings-profile-heading" className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <UserRound className="size-4 text-accent" aria-hidden="true" />
          <h2 id="settings-profile-heading" className="text-base font-semibold text-ink">
            Profile & Timezone
          </h2>
        </div>

        {profileResult?.ok && profileResult.message && (
          <Alert variant="success">{profileResult.message}</Alert>
        )}
        {profileResult?.error && <Alert variant="error">{profileResult.error}</Alert>}

        <form onSubmit={profileForm.handleSubmit(onSaveProfile)} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="settings-display-name" required>
                Display name
              </Label>
              <Input
                id="settings-display-name"
                hasError={Boolean(profileForm.formState.errors.displayName)}
                {...profileForm.register('displayName')}
              />
              {profileForm.formState.errors.displayName && (
                <p className="text-xs text-status-danger" role="alert">
                  {profileForm.formState.errors.displayName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-email">Account email</Label>
              <Input id="settings-email" value={email ?? ''} disabled readOnly />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="settings-timezone" required>
                Timezone
              </Label>
              <button
                type="button"
                onClick={handleDetectTimezone}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                <Globe className="size-3.5" aria-hidden="true" />
                Detect browser timezone
              </button>
            </div>
            <Select
              id="settings-timezone"
              hasError={Boolean(profileForm.formState.errors.timezone)}
              {...profileForm.register('timezone')}
            >
              {supportedTimeZones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
            {profileForm.formState.errors.timezone && (
              <p className="text-xs text-status-danger" role="alert">
                {profileForm.formState.errors.timezone.message}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isSavingProfile}>
              {isSavingProfile ? 'Saving...' : 'Save profile'}
            </Button>
          </div>
        </form>
      </section>

      {/* Appearance */}
      <section aria-labelledby="settings-theme-heading" className="space-y-4 border-b border-line pb-8">
        <div>
          <h2 id="settings-theme-heading" className="text-base font-semibold text-ink">
            Appearance
          </h2>
          <p className="text-xs text-ink-muted">
            Switch between Light, Dark, and System modes. Saved to your account preferences.
          </p>
        </div>

        {themeResult?.error && <Alert variant="error">{themeResult.error}</Alert>}

        <div
          role="radiogroup"
          aria-label="Account theme preference"
          className="grid gap-3 sm:grid-cols-3"
        >
          {THEME_OPTIONS.map(({ value, label, Icon }) => {
            const active = selectedTheme === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isSavingTheme}
                onClick={() => handleSelectTheme(value)}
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
          {/* Repeat Count & Max Alert Duration */}
          <div className="grid gap-4 border-t border-line pt-3 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Repeat count
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_REPEAT_OPTIONS.map((opt) => {
                  const active = (workspaceState.settings.alertRepeatCount ?? 2) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => void savePulsePreferences({ alertRepeatCount: opt.value })}
                      className={cn(
                        'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-ink bg-accent text-accent-foreground'
                          : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Max alert duration
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_DURATION_OPTIONS.map((opt) => {
                  const active = (workspaceState.settings.alertDurationSeconds ?? 15) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        void savePulsePreferences({ alertDurationSeconds: opt.value })
                      }
                      className={cn(
                        'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-ink bg-accent text-accent-foreground'
                          : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Notifications & Quiet Hours */}
      <section aria-labelledby="settings-notif-heading" className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-accent" aria-hidden="true" />
          <h2 id="settings-notif-heading" className="text-base font-semibold text-ink">
            Notifications & Quiet Hours
          </h2>
        </div>

        {notifResult?.ok && notifResult.message && (
          <Alert variant="success">{notifResult.message}</Alert>
        )}
        {notifResult?.error && <Alert variant="error">{notifResult.error}</Alert>}

        <form onSubmit={notifForm.handleSubmit(onSaveNotifications)} noValidate className="space-y-4">
          <div className="divide-y divide-line rounded-lg border border-line bg-surface">
            <div className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div>
                <p id="set-inapp-label" className="text-sm font-medium text-ink">
                  In-app notifications
                </p>
                <p className="text-xs text-ink-muted">
                  Show reminders and follow-ups in the LIFELOG notification center.
                </p>
              </div>
              <Controller
                control={notifForm.control}
                name="inAppNotificationsEnabled"
                render={({ field }) => (
                  <Switch
                    aria-labelledby="set-inapp-label"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="space-y-3 px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p id="set-push-label" className="text-sm font-medium text-ink">
                    Browser Web Push
                  </p>
                  <p className="text-xs text-ink-muted">
                    Receive privacy-safe reminder alerts even when LIFELOG is closed.{' '}
                    {pushDeviceCount > 0
                      ? `${pushDeviceCount} active browser subscription${pushDeviceCount === 1 ? '' : 's'}.`
                      : 'No browser subscribed yet.'}
                  </p>
                </div>
                <Controller
                  control={notifForm.control}
                  name="webPushEnabled"
                  render={({ field }) => (
                    <Switch
                      aria-labelledby="set-push-label"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              </div>

              {pushNotice && <Alert variant={pushNotice.variant}>{pushNotice.text}</Alert>}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  {pushState === 'unsupported'
                    ? 'Browser unsupported'
                    : pushState === 'denied'
                      ? 'Permission denied in browser'
                      : pushState === 'subscribed'
                        ? 'This browser is subscribed'
                        : 'This browser is not subscribed'}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    pushBusy ||
                    pushState === 'unsupported' ||
                    pushState === 'denied' ||
                    (!pushVapidKey && pushState !== 'subscribed')
                  }
                  onClick={() => {
                    void handleToggleBrowserPush();
                  }}
                >
                  {pushBusy
                    ? 'Updating...'
                    : pushState === 'subscribed'
                      ? 'Disable on this browser'
                      : 'Enable on this browser'}
                </Button>
              </div>
            </div>

            <div className="space-y-3 px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p id="set-quiet-label" className="text-sm font-medium text-ink">
                    Quiet hours
                  </p>
                  <p className="text-xs text-ink-muted">
                    Suppress reminder notifications between these local times.
                  </p>
                </div>
                <Controller
                  control={notifForm.control}
                  name="quietHoursEnabled"
                  render={({ field }) => (
                    <Switch
                      aria-labelledby="set-quiet-label"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              </div>

              {quietHoursEnabled && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="set-quiet-start">Start</Label>
                    <Input
                      id="set-quiet-start"
                      type="time"
                      hasError={Boolean(notifForm.formState.errors.quietHoursStart)}
                      {...notifForm.register('quietHoursStart')}
                    />
                    {notifForm.formState.errors.quietHoursStart && (
                      <p className="text-xs text-status-danger" role="alert">
                        {notifForm.formState.errors.quietHoursStart.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="set-quiet-end">End</Label>
                    <Input
                      id="set-quiet-end"
                      type="time"
                      hasError={Boolean(notifForm.formState.errors.quietHoursEnd)}
                      {...notifForm.register('quietHoursEnd')}
                    />
                    {notifForm.formState.errors.quietHoursEnd && (
                      <p className="text-xs text-status-danger" role="alert">
                        {notifForm.formState.errors.quietHoursEnd.message}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isSavingNotif}>
              {isSavingNotif ? 'Saving...' : 'Save notifications'}
            </Button>
          </div>
        </form>

        {/* Animated Pixel Alert Pop-Up & Alert Sound Preferences */}
        <div className="space-y-4 rounded-lg border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-ink">
                Animated pixel alert pop-up &amp; alert sound
              </p>
              <p className="text-xs text-ink-muted">
                Choose how LIFE PULSE notifies you in-app with dot-matrix visuals and sound.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  previewPixelAlert({
                    alertSound: workspaceState.settings.defaultAlertSound ?? 'pixel_ping',
                    alertRepeatCount: workspaceState.settings.alertRepeatCount ?? 2,
                    alertDurationSeconds: workspaceState.settings.alertDurationSeconds ?? 15,
                  })
                }
              >
                <Bell className="size-3.5" aria-hidden="true" />
                Preview alert
              </Button>
              <Switch
                aria-label="Enable animated pixel alert pop-up"
                checked={workspaceState.settings.pixelAlertsEnabled !== false}
                onCheckedChange={(checked) =>
                  void savePulsePreferences({ pixelAlertsEnabled: checked })
                }
              />
            </div>
          </div>

          {soundError && <Alert variant="error">{soundError}</Alert>}

          <input
            ref={customSoundInputRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,audio/webm,audio/ogg"
            className="hidden"
            onChange={(e) => void handleUploadCustomSound(e)}
          />

          <div className="grid gap-2 sm:grid-cols-2">
            {PULSE_ALERT_SOUNDS.map((sound) => {
              const selected =
                (workspaceState.settings.defaultAlertSound ?? 'pixel_ping') === sound.id;
              const isCustomMissing =
                sound.id === 'custom' && !workspaceState.settings.customSoundUrl;
              return (
                <div
                  key={sound.id}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors',
                    selected
                      ? 'border-ink bg-surface-muted'
                      : 'border-line bg-canvas hover:bg-surface-muted/50'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isCustomMissing) {
                        customSoundInputRef.current?.click();
                        return;
                      }
                      void savePulsePreferences({
                        defaultAlertSound: sound.id as PulseAlertSoundId,
                      });
                      void playWebPulseAlertSound(
                        sound.id,
                        workspaceState.settings.customSoundUrl
                      );
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-ink">{sound.label}</p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {sound.id === 'custom' && workspaceState.settings.customSoundUrl
                        ? 'Private custom clip active'
                        : sound.description}
                    </p>
                  </button>

                  {sound.id === 'custom' ? (
                    <div className="flex items-center gap-1.5">
                      {workspaceState.settings.customSoundUrl && !soundRecording && (
                        <button
                          type="button"
                          onClick={() =>
                            void playWebPulseAlertSound(
                              'custom',
                              workspaceState.settings.customSoundUrl
                            )
                          }
                          aria-label="Preview custom alert sound"
                          className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:text-ink cursor-pointer"
                        >
                          <Volume2 className="size-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <Button
                        type="button"
                        variant={soundRecording ? 'destructive' : 'outline'}
                        size="sm"
                        disabled={soundUploadBusy}
                        onClick={() => void handleToggleRecordCustomSound()}
                      >
                        {soundRecording ? (
                          <Square className="size-3" aria-hidden="true" />
                        ) : (
                          <Mic className="size-3.5" aria-hidden="true" />
                        )}
                        {soundRecording ? `${soundRecSec}s` : 'Record'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={soundUploadBusy || soundRecording}
                        onClick={() => customSoundInputRef.current?.click()}
                        aria-label="Upload custom audio file"
                      >
                        <Upload className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    sound.id !== 'silent' && (
                      <button
                        type="button"
                        onClick={() =>
                          void playWebPulseAlertSound(
                            sound.id,
                            workspaceState.settings.customSoundUrl
                          )
                        }
                        aria-label={`Preview ${sound.label}`}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:text-ink cursor-pointer"
                      >
                        <Volume2 className="size-3.5" aria-hidden="true" />
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
          {/* Repeat Count & Max Alert Duration */}
          <div className="grid gap-4 border-t border-line pt-3 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Repeat count
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_REPEAT_OPTIONS.map((opt) => {
                  const active = (workspaceState.settings.alertRepeatCount ?? 2) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => void savePulsePreferences({ alertRepeatCount: opt.value })}
                      className={cn(
                        'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-ink bg-accent text-accent-foreground'
                          : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Max alert duration
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_DURATION_OPTIONS.map((opt) => {
                  const active = (workspaceState.settings.alertDurationSeconds ?? 15) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        void savePulsePreferences({ alertDurationSeconds: opt.value })
                      }
                      className={cn(
                        'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-ink bg-accent text-accent-foreground'
                          : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* AI & Privacy Controls */}
      <section aria-labelledby="settings-ai-heading" className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <Shield className="size-4 text-accent" aria-hidden="true" />
          <h2 id="settings-ai-heading" className="text-base font-semibold text-ink">
            AI Assistance & Consent
          </h2>
        </div>

        {aiResult?.ok && aiResult.message && <Alert variant="success">{aiResult.message}</Alert>}
        {aiResult?.error && <Alert variant="error">{aiResult.error}</Alert>}

        <form onSubmit={aiForm.handleSubmit(onSaveAi)} noValidate className="space-y-4">
          <div className="divide-y divide-line rounded-lg border border-line bg-surface">
            <div className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div>
                <p id="set-ai-label" className="text-sm font-medium text-ink">
                  Enable AI assistance
                </p>
                <p className="text-xs text-ink-muted">
                  LIFELOG remains fully functional without AI. AI never edits memories or creates
                  reminders without your approval.
                </p>
              </div>
              <Controller
                control={aiForm.control}
                name="aiEnabled"
                render={({ field }) => (
                  <Switch
                    aria-labelledby="set-ai-label"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            <div className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div>
                <p id="set-transcribe-label" className="text-sm font-medium text-ink">
                  Voice transcription consent
                </p>
                <p className="text-xs text-ink-muted">
                  Explicit opt-in required before any voice recording is processed for optional
                  transcription. Original audio is always preserved privately.
                </p>
              </div>
              <Controller
                control={aiForm.control}
                name="audioTranscriptionConsent"
                render={({ field }) => (
                  <Switch
                    aria-labelledby="set-transcribe-label"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isSavingAi}>
              {isSavingAi ? 'Saving...' : 'Save privacy settings'}
            </Button>
          </div>
        </form>
      </section>

      {/* Security & Password */}
      <section aria-labelledby="settings-security-heading" className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2">
          <Lock className="size-4 text-accent" aria-hidden="true" />
          <h2 id="settings-security-heading" className="text-base font-semibold text-ink">
            Password & Session Security
          </h2>
        </div>

        {pwResult?.ok && pwResult.message && <Alert variant="success">{pwResult.message}</Alert>}
        {pwResult?.error && <Alert variant="error">{pwResult.error}</Alert>}

        <form onSubmit={pwForm.handleSubmit(onChangePassword)} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="settings-new-pw" required>
                New password
              </Label>
              <Input
                id="settings-new-pw"
                type="password"
                autoComplete="new-password"
                placeholder="At least 10 characters"
                hasError={Boolean(pwForm.formState.errors.password)}
                {...pwForm.register('password')}
              />
              {pwForm.formState.errors.password && (
                <p className="text-xs text-status-danger" role="alert">
                  {pwForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-confirm-pw" required>
                Confirm new password
              </Label>
              <Input
                id="settings-confirm-pw"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                hasError={Boolean(pwForm.formState.errors.confirmPassword)}
                {...pwForm.register('confirmPassword')}
              />
              {pwForm.formState.errors.confirmPassword && (
                <p className="text-xs text-status-danger" role="alert">
                  {pwForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void signOutAction();
              }}
            >
              Sign out of this device
            </Button>
            <Button type="submit" disabled={isSavingPw}>
              {isSavingPw ? 'Updating...' : 'Update password'}
            </Button>
          </div>
        </form>
      </section>

      {/* Personal Data Ownership & Account Deletion */}
      <section aria-labelledby="settings-data-heading" className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Download className="size-4 text-accent" aria-hidden="true" />
            <h2 id="settings-data-heading" className="text-base font-semibold text-ink">
              Personal Data & Account Deletion
            </h2>
          </div>
          <p className="text-xs text-ink-muted">
            Export a complete JSON archive of your timeline, reflections, reminders, goals, and
            attachment manifests, or permanently erase your account.
          </p>
        </div>

        {exportMessage && <Alert variant={exportMessage.variant}>{exportMessage.text}</Alert>}

        <div className="divide-y divide-line rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-ink">Export personal archive</p>
              <p className="text-xs text-ink-muted">
                Downloads all 14 user-owned tables verified strictly under your account session.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exportingData}
              onClick={() => {
                void handleExportPersonalData();
              }}
            >
              <Download className="size-3.5" aria-hidden="true" />
              {exportingData ? 'Preparing export...' : 'Export JSON'}
            </Button>
          </div>

          <div className="space-y-3 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-ink">Delete account permanently</p>
                <p className="text-xs text-ink-muted">
                  Removes all private photos, voice recordings, timeline records, reminders, and
                  your authentication account. This cannot be undone.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setDeletePanelOpen((open) => !open);
                  setDeleteConfirmation('');
                  setDeleteError(null);
                }}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                {deletePanelOpen ? 'Cancel' : 'Delete account'}
              </Button>
            </div>

            {deletePanelOpen && (
              <form
                onSubmit={(e) => {
                  void handleDeleteAccount(e);
                }}
                className="space-y-3 rounded-lg border border-line-strong bg-canvas p-4"
              >
                {deleteError && <Alert variant="error">{deleteError}</Alert>}
                <div className="space-y-1.5">
                  <Label htmlFor="settings-delete-confirm" required>
                    Type <span className="font-mono font-semibold">DELETE</span> to permanently
                    erase your account
                  </Label>
                  <Input
                    id="settings-delete-confirm"
                    value={deleteConfirmation}
                    onChange={(e) => setDeleteConfirmation(e.target.value)}
                    placeholder="DELETE"
                    autoComplete="off"
                    disabled={deletingAccount}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deletingAccount}
                    onClick={() => {
                      setDeletePanelOpen(false);
                      setDeleteConfirmation('');
                      setDeleteError(null);
                    }}
                  >
                    Keep account
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    size="sm"
                    disabled={deletingAccount || deleteConfirmation.trim() !== 'DELETE'}
                  >
                    {deletingAccount ? 'Deleting permanently...' : 'Permanently delete account'}
                  </Button>
                </div>
              </form>
            )}
          </div>
          {/* Repeat Count & Max Alert Duration */}
          <div className="grid gap-4 border-t border-line pt-3 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Repeat count
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_REPEAT_OPTIONS.map((opt) => {
                  const active = (workspaceState.settings.alertRepeatCount ?? 2) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => void savePulsePreferences({ alertRepeatCount: opt.value })}
                      className={cn(
                        'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-ink bg-accent text-accent-foreground'
                          : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Max alert duration
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALERT_DURATION_OPTIONS.map((opt) => {
                  const active = (workspaceState.settings.alertDurationSeconds ?? 15) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        void savePulsePreferences({ alertDurationSeconds: opt.value })
                      }
                      className={cn(
                        'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-ink bg-accent text-accent-foreground'
                          : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

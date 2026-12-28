'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, Globe, Monitor, Moon, Sun, UserRound } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { completeOnboardingAction, type ActionResult } from '@/features/auth/actions';
import { onboardingSchema, type OnboardingInput } from '@/features/auth/schemas';
import { isValidTimeZone } from '@/lib/dates/timezone';
import { cn } from '@/lib/utilities/cn';
import { saveLocalPreviewOnboarding } from '@/lib/workspace/local-auth';
import type { ThemePreference } from '@/types/domain';

interface OnboardingFormProps {
  initialDisplayName: string;
  initialTimezone: string;
  initialTheme: ThemePreference;
  initialInAppEnabled: boolean;
  initialWebPushEnabled: boolean;
  initialQuietHoursStart: string | null;
  initialQuietHoursEnd: string | null;
  supportedTimeZones: string[];
  localPreviewMode?: boolean;
}

const THEME_CHOICES = [
  { value: 'light', label: 'Light', description: 'Crisp white & soft neutral', Icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Deep navy & muted slate', Icon: Moon },
  { value: 'system', label: 'System', description: 'Match OS appearance', Icon: Monitor },
] as const;

function stripSeconds(timeValue: string | null): string | null {
  if (!timeValue) return null;
  return timeValue.slice(0, 5);
}

export function OnboardingForm({
  initialDisplayName,
  initialTimezone,
  initialTheme,
  initialInAppEnabled,
  initialWebPushEnabled,
  initialQuietHoursStart,
  initialQuietHoursEnd,
  supportedTimeZones,
  localPreviewMode = false,
}: OnboardingFormProps) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const normalizedStart = stripSeconds(initialQuietHoursStart);
  const normalizedEnd = stripSeconds(initialQuietHoursEnd);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<OnboardingInput>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      displayName: initialDisplayName,
      timezone: initialTimezone,
      theme: initialTheme,
      inAppNotificationsEnabled: initialInAppEnabled,
      webPushEnabled: initialWebPushEnabled,
      quietHoursEnabled: Boolean(normalizedStart && normalizedEnd),
      quietHoursStart: normalizedStart ?? '22:00',
      quietHoursEnd: normalizedEnd ?? '07:00',
    },
  });

  const quietHoursEnabled = useWatch({ control, name: 'quietHoursEnabled' });

  const handleDetectTimezone = () => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && isValidTimeZone(detected)) {
      setValue('timezone', detected, { shouldValidate: true, shouldDirty: true });
    }
  };

  const onSubmit = (values: OnboardingInput) => {
    setServerState(null);
    const payload: OnboardingInput = {
      ...values,
      quietHoursStart: values.quietHoursEnabled ? values.quietHoursStart : null,
      quietHoursEnd: values.quietHoursEnabled ? values.quietHoursEnd : null,
    };

    if (localPreviewMode) {
      saveLocalPreviewOnboarding(payload);
      router.push('/home');
      return;
    }

    startTransition(async () => {
      const result = await completeOnboardingAction(payload);
      if (result) {
        setServerState(result);
      }
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-8">
      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}

      {/* Step 1: Profile & Timezone */}
      <section className="space-y-4 border-b border-line pb-8">
        <div className="flex items-center gap-2 text-ink">
          <UserRound className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold">Profile & Timezone</h2>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onboarding-name" required>
            Display name
          </Label>
          <Input
            id="onboarding-name"
            type="text"
            autoComplete="name"
            hasError={Boolean(errors.displayName)}
            {...register('displayName')}
          />
          {errors.displayName && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.displayName.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="onboarding-timezone" required>
              Timezone
            </Label>
            <button
              type="button"
              onClick={handleDetectTimezone}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              <Globe className="size-3.5" aria-hidden="true" />
              Use browser timezone
            </button>
          </div>
          <Select
            id="onboarding-timezone"
            hasError={Boolean(errors.timezone)}
            {...register('timezone')}
          >
            {supportedTimeZones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
          <p className="text-xs text-ink-muted">
            All timestamps are stored in UTC and displayed in your chosen timezone for accurate
            timeline grouping and reminder scheduling.
          </p>
          {errors.timezone && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.timezone.message}
            </p>
          )}
        </div>
      </section>

      {/* Step 2: Theme Preference */}
      <section className="space-y-4 border-b border-line pb-8">
        <div>
          <h2 className="text-base font-semibold text-ink">Appearance</h2>
          <p className="text-xs text-ink-muted">
            Persists to your account so your preferred theme follows you across sessions.
          </p>
        </div>

        <Controller
          control={control}
          name="theme"
          render={({ field }) => (
            <div role="radiogroup" aria-label="Theme preference" className="grid gap-3 sm:grid-cols-3">
              {THEME_CHOICES.map(({ value, label, description, Icon }) => {
                const selected = field.value === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      field.onChange(value);
                      setTheme(value);
                    }}
                    className={cn(
                      'flex flex-col items-start gap-1.5 rounded-lg border p-3.5 text-left transition-colors cursor-pointer',
                      selected
                        ? 'border-accent bg-accent-soft/60 text-ink'
                        : 'border-line bg-surface text-ink-secondary hover:border-line-strong'
                    )}
                  >
                    <Icon
                      className={cn('size-4', selected ? 'text-accent' : 'text-ink-muted')}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium text-ink">{label}</span>
                    <span className="text-xs text-ink-muted">{description}</span>
                  </button>
                );
              })}
            </div>
          )}
        />
      </section>

      {/* Step 3: Notification Preferences */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-ink">
          <Bell className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold">Notification Preferences</h2>
        </div>

        <div className="divide-y divide-line rounded-lg border border-line bg-surface">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p id="onb-inapp-label" className="text-sm font-medium text-ink">
                In-app notifications
              </p>
              <p className="text-xs text-ink-muted">
                Surface upcoming reminders and activity follow-ups inside LIFELOG.
              </p>
            </div>
            <Controller
              control={control}
              name="inAppNotificationsEnabled"
              render={({ field }) => (
                <Switch
                  aria-labelledby="onb-inapp-label"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p id="onb-push-label" className="text-sm font-medium text-ink">
                Browser Web Push preference
              </p>
              <p className="text-xs text-ink-muted">
                Opt in for browser push notifications once LIFE PULSE delivery is activated in Phase
                4.
              </p>
            </div>
            <Controller
              control={control}
              name="webPushEnabled"
              render={({ field }) => (
                <Switch
                  aria-labelledby="onb-push-label"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>

          <div className="space-y-3 px-4 py-3.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p id="onb-quiet-label" className="text-sm font-medium text-ink">
                  Quiet hours
                </p>
                <p className="text-xs text-ink-muted">
                  Pause non-urgent notifications during rest hours in your local timezone.
                </p>
              </div>
              <Controller
                control={control}
                name="quietHoursEnabled"
                render={({ field }) => (
                  <Switch
                    aria-labelledby="onb-quiet-label"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>

            {quietHoursEnabled && (
              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="onb-quiet-start">Start</Label>
                  <Input
                    id="onb-quiet-start"
                    type="time"
                    hasError={Boolean(errors.quietHoursStart)}
                    {...register('quietHoursStart')}
                  />
                  {errors.quietHoursStart && (
                    <p className="text-xs text-status-danger" role="alert">
                      {errors.quietHoursStart.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="onb-quiet-end">End</Label>
                  <Input
                    id="onb-quiet-end"
                    type="time"
                    hasError={Boolean(errors.quietHoursEnd)}
                    {...register('quietHoursEnd')}
                  />
                  {errors.quietHoursEnd && (
                    <p className="text-xs text-status-danger" role="alert">
                      {errors.quietHoursEnd.message}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="flex justify-end pt-2">
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? 'Saving setup...' : 'Complete setup & enter LIFELOG'}
        </Button>
      </div>
    </form>
  );
}

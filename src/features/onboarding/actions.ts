'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/types/database';
import {
  aboutYouStepSchema,
  appearanceStepSchema,
  completeFullOnboardingSchema,
  notificationPermissionStepSchema,
  onboardingStepProgressSchema,
  reminderPreferencesStepSchema,
  timezoneStepSchema,
  type AboutYouStepInput,
  type AppearanceStepInput,
  type CompleteFullOnboardingInput,
  type NotificationPermissionStepInput,
  type OnboardingStepProgressInput,
  type ReminderPreferencesStepInput,
  type TimezoneStepInput,
} from '@/features/onboarding/schemas';
import {
  mergeOnboardingIntoPreferences,
  parseOnboardingStateFromPreferences,
  recordCompletedStep,
  recordSkippedStep,
  type NotificationPermissionRecord,
  type OnboardingState,
} from '@/features/onboarding/types';

type PreferencesJson = { [key: string]: Json | undefined };

export interface OnboardingActionResult {
  ok: boolean;
  error?: string;
  onboardingState?: OnboardingState;
}

async function getAuthenticatedUserAndPreferences() {
  if (!getSupabasePublicConfig()) {
    return { error: 'Supabase authentication is not configured.' as const };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: 'Session expired. Please sign in again.' as const, unauthenticated: true };
  }

  const { data: settingsRow } = await supabase
    .from('user_settings')
    .select('preferences')
    .eq('user_id', user.id)
    .maybeSingle();

  const existingPreferences = settingsRow?.preferences ?? {};
  const currentOnboarding = parseOnboardingStateFromPreferences(existingPreferences);

  return { supabase, user, existingPreferences, currentOnboarding };
}

export async function saveAboutYouStepAction(
  rawInput: AboutYouStepInput
): Promise<OnboardingActionResult> {
  const parsed = aboutYouStepSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please enter a valid display name.',
    };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const nextState = recordCompletedStep(ctx.currentOnboarding, 'about', 9);
  const nextPreferences = mergeOnboardingIntoPreferences(ctx.existingPreferences, nextState);

  const profileUpdate: { display_name: string; avatar_storage_path?: string | null } = {
    display_name: parsed.data.displayName,
  };
  if (parsed.data.avatarStoragePath !== undefined) {
    // Enforce user-scoped storage path prefix when provided
    const pathVal = parsed.data.avatarStoragePath;
    if (pathVal !== null && !pathVal.startsWith(`${ctx.user.id}/`)) {
      return { ok: false, error: 'Invalid profile photo path.' };
    }
    profileUpdate.avatar_storage_path = pathVal;
  }

  const [profileRes, settingsRes] = await Promise.all([
    ctx.supabase.from('profiles').update(profileUpdate).eq('user_id', ctx.user.id),
    ctx.supabase
      .from('user_settings')
      .update({ preferences: nextPreferences as PreferencesJson })
      .eq('user_id', ctx.user.id),
  ]);

  if (profileRes.error || settingsRes.error) {
    return { ok: false, error: 'Could not save your profile details. Please try again.' };
  }

  revalidatePath('/onboarding');
  return { ok: true, onboardingState: nextState };
}

export async function saveTimezoneStepAction(
  rawInput: TimezoneStepInput
): Promise<OnboardingActionResult> {
  const parsed = timezoneStepSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please select a valid IANA timezone.',
    };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const nextState = recordCompletedStep(ctx.currentOnboarding, 'timezone', 10);
  const nextPreferences = mergeOnboardingIntoPreferences(ctx.existingPreferences, nextState);

  const [profileRes, settingsRes] = await Promise.all([
    ctx.supabase
      .from('profiles')
      .update({ timezone: parsed.data.timezone })
      .eq('user_id', ctx.user.id),
    ctx.supabase
      .from('user_settings')
      .update({ preferences: nextPreferences as PreferencesJson })
      .eq('user_id', ctx.user.id),
  ]);

  if (profileRes.error || settingsRes.error) {
    return { ok: false, error: 'Could not save your timezone. Please try again.' };
  }

  revalidatePath('/onboarding');
  return { ok: true, onboardingState: nextState };
}

export async function saveAppearanceStepAction(
  rawInput: AppearanceStepInput
): Promise<OnboardingActionResult> {
  const parsed = appearanceStepSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Please select Light, Dark, or System appearance.' };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const nextState = recordCompletedStep(ctx.currentOnboarding, 'appearance', 11);
  const nextPreferences = mergeOnboardingIntoPreferences(ctx.existingPreferences, nextState);

  const { error } = await ctx.supabase
    .from('user_settings')
    .update({
      theme: parsed.data.theme,
      preferences: nextPreferences as PreferencesJson,
    })
    .eq('user_id', ctx.user.id);

  if (error) {
    return { ok: false, error: 'Could not save your appearance preference.' };
  }

  revalidatePath('/onboarding');
  return { ok: true, onboardingState: nextState };
}

export async function saveReminderPreferencesStepAction(
  rawInput: ReminderPreferencesStepInput
): Promise<OnboardingActionResult> {
  const parsed = reminderPreferencesStepSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please review your quiet hours settings.',
    };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const nextState = recordCompletedStep(ctx.currentOnboarding, 'reminders', 12);
  const nextPreferences = mergeOnboardingIntoPreferences(ctx.existingPreferences, nextState);

  const { error } = await ctx.supabase
    .from('user_settings')
    .update({
      in_app_notifications_enabled: parsed.data.scheduledRemindersEnabled,
      ai_enabled: parsed.data.aiContextualRemindersEnabled,
      quiet_hours_start: parsed.data.quietHoursEnabled ? parsed.data.quietHoursStart : null,
      quiet_hours_end: parsed.data.quietHoursEnabled ? parsed.data.quietHoursEnd : null,
      preferences: nextPreferences as PreferencesJson,
    })
    .eq('user_id', ctx.user.id);

  if (error) {
    return { ok: false, error: 'Could not save reminder preferences.' };
  }

  revalidatePath('/onboarding');
  return { ok: true, onboardingState: nextState };
}

export async function saveNotificationPermissionStepAction(
  rawInput: NotificationPermissionStepInput
): Promise<OnboardingActionResult> {
  const parsed = notificationPermissionStepSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid notification permission state.' };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const nowIso = new Date().toISOString();
  const nextState = parsed.data.skipped
    ? recordSkippedStep(ctx.currentOnboarding, 'permission', 13, nowIso)
    : recordCompletedStep(ctx.currentOnboarding, 'permission', 13, nowIso);

  // Store OS/browser permission status separately from user reminder preferences
  const permissionRecord: NotificationPermissionRecord = {
    status: parsed.data.permissionStatus,
    updatedAt: nowIso,
  };
  const nextPreferences = mergeOnboardingIntoPreferences(
    ctx.existingPreferences,
    nextState,
    permissionRecord
  );

  const updatePayload: {
    preferences: PreferencesJson;
    web_push_enabled?: boolean;
  } = {
    preferences: nextPreferences as PreferencesJson,
  };
  if (parsed.data.webPushSubscribed) {
    updatePayload.web_push_enabled = true;
  }

  const { error } = await ctx.supabase
    .from('user_settings')
    .update(updatePayload)
    .eq('user_id', ctx.user.id);

  if (error) {
    return { ok: false, error: 'Could not save notification permission status.' };
  }

  revalidatePath('/onboarding');
  return { ok: true, onboardingState: nextState };
}

export async function advanceOnboardingStepAction(
  rawInput: OnboardingStepProgressInput
): Promise<OnboardingActionResult> {
  const parsed = onboardingStepProgressSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid onboarding step progress payload.' };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const nextState = parsed.data.skipped
    ? recordSkippedStep(ctx.currentOnboarding, parsed.data.stepId, parsed.data.nextScreenNumber)
    : recordCompletedStep(ctx.currentOnboarding, parsed.data.stepId, parsed.data.nextScreenNumber);

  const nextPreferences = mergeOnboardingIntoPreferences(ctx.existingPreferences, nextState);

  const { error } = await ctx.supabase
    .from('user_settings')
    .update({ preferences: nextPreferences as PreferencesJson })
    .eq('user_id', ctx.user.id);

  if (error) {
    return { ok: false, error: 'Could not save onboarding progress.' };
  }

  revalidatePath('/onboarding');
  return { ok: true, onboardingState: nextState };
}

export async function completeFullOnboardingAction(
  rawInput: CompleteFullOnboardingInput
): Promise<OnboardingActionResult> {
  const parsed = completeFullOnboardingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please review your onboarding settings.',
    };
  }

  const ctx = await getAuthenticatedUserAndPreferences();
  if ('error' in ctx) {
    if ('unauthenticated' in ctx && ctx.unauthenticated) {
      redirect('/login');
    }
    return { ok: false, error: ctx.error };
  }

  // 1. Atomic SECURITY INVOKER RPC preserves all existing onboarding DB invariants
  const { error: rpcError } = await ctx.supabase.rpc('complete_user_onboarding', {
    p_display_name: parsed.data.displayName,
    p_timezone: parsed.data.timezone,
    p_theme: parsed.data.theme,
    p_in_app_notifications_enabled: parsed.data.inAppNotificationsEnabled,
    p_web_push_enabled: parsed.data.webPushEnabled,
    p_quiet_hours_start: parsed.data.quietHoursEnabled ? parsed.data.quietHoursStart : null,
    p_quiet_hours_end: parsed.data.quietHoursEnabled ? parsed.data.quietHoursEnd : null,
  });

  if (rpcError) {
    return { ok: false, error: 'Unable to complete onboarding setup. Please try again.' };
  }

  const nowIso = new Date().toISOString();
  const completedState = recordCompletedStep(ctx.currentOnboarding, 'complete', 16, nowIso);
  const nextPreferences = mergeOnboardingIntoPreferences(
    ctx.existingPreferences,
    completedState,
    parsed.data.permissionStatus
      ? { status: parsed.data.permissionStatus, updatedAt: nowIso }
      : undefined
  );

  // 2. Persist AI preference + completion metadata + optional avatar
  const updates: PromiseLike<unknown>[] = [
    ctx.supabase
      .from('user_settings')
      .update({
        ai_enabled: parsed.data.aiEnabled,
        preferences: nextPreferences as PreferencesJson,
      })
      .eq('user_id', ctx.user.id),
  ];

  if (
    parsed.data.avatarStoragePath !== undefined &&
    (parsed.data.avatarStoragePath === null ||
      parsed.data.avatarStoragePath.startsWith(`${ctx.user.id}/`))
  ) {
    updates.push(
      ctx.supabase
        .from('profiles')
        .update({ avatar_storage_path: parsed.data.avatarStoragePath })
        .eq('user_id', ctx.user.id)
    );
  }

  await Promise.all(updates);

  revalidatePath('/home');
  revalidatePath('/settings');
  revalidatePath('/onboarding');
  redirect('/home');
}

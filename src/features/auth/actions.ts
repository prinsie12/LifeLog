'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/env';
import { sanitizeNextPath } from '@/lib/security/routes';
import { createClient } from '@/lib/supabase/server';
import { getSystemSettings } from '@/services/admin/system-settings';
import {
  aiSettingsSchema,
  appearanceSettingsSchema,
  forgotPasswordSchema,
  loginSchema,
  notificationSettingsSchema,
  onboardingSchema,
  profileSettingsSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  signUpSchema,
  type AiSettingsInput,
  type AppearanceSettingsInput,
  type ForgotPasswordInput,
  type LoginInput,
  type NotificationSettingsInput,
  type OnboardingInput,
  type ProfileSettingsInput,
  type ResendVerificationInput,
  type ResetPasswordInput,
  type SignUpInput,
} from '@/features/auth/schemas';
import { getSafeAppOrigin } from '@/features/auth/server';

export interface ActionResult {
  ok: boolean;
  message?: string;
  error?: string;
  code?:
    | 'SUPABASE_NOT_CONFIGURED'
    | 'VALIDATION_ERROR'
    | 'EMAIL_NOT_CONFIRMED'
    | 'SIGNUPS_DISABLED'
    | 'AUTH_ERROR';
  fieldErrors?: Record<string, string[] | undefined>;
}

function supabaseNotConfiguredResult(): ActionResult {
  return {
    ok: false,
    code: 'SUPABASE_NOT_CONFIGURED',
    error:
      'Supabase authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local.',
  };
}

function validationErrorResult(
  fieldErrors: Record<string, string[] | undefined>,
  fallback = 'Please review the highlighted fields.'
): ActionResult {
  return {
    ok: false,
    code: 'VALIDATION_ERROR',
    error: fallback,
    fieldErrors,
  };
}

export async function signUpAction(rawInput: SignUpInput): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = signUpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const sysSettings = await getSystemSettings();
  if (!sysSettings.signupsEnabled) {
    return {
      ok: false,
      code: 'SIGNUPS_DISABLED',
      error: 'New account registrations are temporarily paused. Please try again later.',
    };
  }

  const supabase = await createClient();
  const origin = getSafeAppOrigin();

  const derivedDisplayName =
    parsed.data.displayName.trim() ||
    parsed.data.email.split('@')[0]?.slice(0, 120) ||
    'LIFELOG Member';

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
      data: {
        display_name: derivedDisplayName,
      },
    },
  });

  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('already registered') || lower.includes('already exists')) {
      return {
        ok: false,
        code: 'AUTH_ERROR',
        error: 'An account with this email already exists. Try signing in instead.',
      };
    }
    return {
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Unable to create your account right now. Please verify your details and try again.',
    };
  }

  // If the Supabase project has email confirmations disabled, session is immediately active.
  if (data.session) {
    redirect('/onboarding');
  }

  const verifyUrl = new URL('/verify-email', origin);
  verifyUrl.searchParams.set('email', parsed.data.email);
  redirect(`${verifyUrl.pathname}${verifyUrl.search}`);
}

export async function loginAction(rawInput: LoginInput): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    if (error?.code === 'email_not_confirmed') {
      return {
        ok: false,
        code: 'EMAIL_NOT_CONFIRMED',
        error: 'Please verify your email address before signing in.',
      };
    }

    return {
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Invalid email or password.',
    };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarding_completed_at')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (!profile?.onboarding_completed_at) {
    redirect('/onboarding');
  }

  redirect(sanitizeNextPath(parsed.data.next));
}

export async function resendVerificationAction(
  rawInput: ResendVerificationInput
): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = resendVerificationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const origin = getSafeAppOrigin();

  await supabase.auth.resend({
    type: 'signup',
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
    },
  });

  // Always return a non-enumerating confirmation response.
  return {
    ok: true,
    message:
      'If an unverified account exists for that email address, a fresh verification link has been sent.',
  };
}

export async function checkEmailVerificationStatusAction(): Promise<{
  verified: boolean;
  hasSession: boolean;
  onboardingCompleted: boolean;
  message: string;
}> {
  if (!getSupabasePublicConfig()) {
    return {
      verified: false,
      hasSession: false,
      onboardingCompleted: false,
      message: 'Authentication service is not configured.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      verified: false,
      hasSession: false,
      onboardingCompleted: false,
      message:
        'Not signed in yet. After clicking the verification link in your inbox, continue via the link or sign in with your password.',
    };
  }

  const isConfirmed = Boolean(user.email_confirmed_at);
  if (!isConfirmed) {
    return {
      verified: false,
      hasSession: true,
      onboardingCompleted: false,
      message: 'Your email is not verified yet. Open the link in your inbox and check again.',
    };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarding_completed_at')
    .eq('user_id', user.id)
    .maybeSingle();

  return {
    verified: true,
    hasSession: true,
    onboardingCompleted: Boolean(profile?.onboarding_completed_at),
    message: 'Email verified! Your account is ready to set up.',
  };
}

export async function forgotPasswordAction(
  rawInput: ForgotPasswordInput
): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = forgotPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const origin = getSafeAppOrigin();

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  // Non-enumerating response: never disclose whether an email address is registered.
  return {
    ok: true,
    message:
      'If an account is associated with that email address, a password recovery link has been sent.',
  };
}

export async function resetPasswordAction(rawInput: ResetPasswordInput): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Your password recovery link has expired or is invalid. Request a new link.',
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Could not update your password. Choose a strong password and try again.',
    };
  }

  return {
    ok: true,
    message: 'Your password has been updated.',
  };
}

export async function completeOnboardingAction(
  rawInput: OnboardingInput
): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = onboardingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login');
  }

  const { error: onboardingError } = await supabase.rpc('complete_user_onboarding', {
    p_display_name: parsed.data.displayName,
    p_timezone: parsed.data.timezone,
    p_theme: parsed.data.theme,
    p_in_app_notifications_enabled: parsed.data.inAppNotificationsEnabled,
    p_web_push_enabled: parsed.data.webPushEnabled,
    p_quiet_hours_start: parsed.data.quietHoursEnabled ? parsed.data.quietHoursStart : null,
    p_quiet_hours_end: parsed.data.quietHoursEnabled ? parsed.data.quietHoursEnd : null,
  });

  if (onboardingError) {
    return {
      ok: false,
      code: 'AUTH_ERROR',
      error: 'Unable to save your onboarding setup. Please try again.',
    };
  }

  revalidatePath('/home');
  revalidatePath('/settings');
  revalidatePath('/onboarding');
  redirect('/home');
}

export async function updateProfileSettingsAction(
  rawInput: ProfileSettingsInput
): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = profileSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Session expired. Please sign in again.' };
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      display_name: parsed.data.displayName,
      timezone: parsed.data.timezone,
    })
    .eq('user_id', user.id);

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Unable to update profile settings.' };
  }

  revalidatePath('/home');
  revalidatePath('/settings');
  return { ok: true, message: 'Profile and timezone updated.' };
}

export async function updateAppearanceSettingsAction(
  rawInput: AppearanceSettingsInput
): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = appearanceSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Session expired. Please sign in again.' };
  }

  const { error } = await supabase
    .from('user_settings')
    .update({ theme: parsed.data.theme })
    .eq('user_id', user.id);

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Unable to save theme preference.' };
  }

  revalidatePath('/settings');
  revalidatePath('/home');
  return { ok: true, message: 'Theme preference saved.' };
}

export async function updateNotificationSettingsAction(
  rawInput: NotificationSettingsInput
): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = notificationSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Session expired. Please sign in again.' };
  }

  const { error } = await supabase
    .from('user_settings')
    .update({
      in_app_notifications_enabled: parsed.data.inAppNotificationsEnabled,
      web_push_enabled: parsed.data.webPushEnabled,
      quiet_hours_start: parsed.data.quietHoursEnabled ? parsed.data.quietHoursStart : null,
      quiet_hours_end: parsed.data.quietHoursEnabled ? parsed.data.quietHoursEnd : null,
    })
    .eq('user_id', user.id);

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Unable to save notification preferences.' };
  }

  revalidatePath('/settings');
  return { ok: true, message: 'Notification preferences saved.' };
}

export async function updateAiSettingsAction(rawInput: AiSettingsInput): Promise<ActionResult> {
  if (!getSupabasePublicConfig()) {
    return supabaseNotConfiguredResult();
  }

  const parsed = aiSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return validationErrorResult(parsed.error.flatten().fieldErrors);
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Session expired. Please sign in again.' };
  }

  const { error } = await supabase
    .from('user_settings')
    .update({
      ai_enabled: parsed.data.aiEnabled,
      audio_transcription_consent: parsed.data.audioTranscriptionConsent,
    })
    .eq('user_id', user.id);

  if (error) {
    return { ok: false, code: 'AUTH_ERROR', error: 'Unable to save AI privacy preferences.' };
  }

  revalidatePath('/settings');
  return { ok: true, message: 'AI and privacy preferences saved.' };
}

export async function signOutAction(): Promise<void> {
  if (getSupabasePublicConfig()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }

  revalidatePath('/');
  revalidatePath('/home');
  revalidatePath('/admin');
  redirect('/');
}

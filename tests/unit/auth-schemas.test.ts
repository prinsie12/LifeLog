import { describe, expect, it } from 'vitest';
import {
  aiSettingsSchema,
  notificationSettingsSchema,
  onboardingSchema,
  profileSettingsSchema,
  resetPasswordSchema,
  signUpSchema,
} from '@/features/auth/schemas';

describe('Auth, onboarding, and settings validation schemas', () => {
  it('accepts valid signup input and normalizes email to lowercase', () => {
    const result = signUpSchema.safeParse({
      displayName: '  Alex Rivera  ',
      email: '  Alex.Rivera@Example.COM ',
      password: 'Chronicle2026Password',
      confirmPassword: 'Chronicle2026Password',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe('Alex Rivera');
      expect(result.data.email).toBe('alex.rivera@example.com');
    }
  });

  it('rejects weak passwords and mismatched password confirmations', () => {
    const tooShort = signUpSchema.safeParse({
      displayName: 'Alex',
      email: 'alex@example.com',
      password: 'short1',
      confirmPassword: 'short1',
    });
    expect(tooShort.success).toBe(false);

    const noNumber = resetPasswordSchema.safeParse({
      password: 'OnlyLettersPassword',
      confirmPassword: 'OnlyLettersPassword',
    });
    expect(noNumber.success).toBe(false);

    const mismatch = resetPasswordSchema.safeParse({
      password: 'StrongPassword2026',
      confirmPassword: 'DifferentPassword2026',
    });
    expect(mismatch.success).toBe(false);
  });

  it('rejects invalid IANA timezones in profile and onboarding forms', () => {
    const invalidProfile = profileSettingsSchema.safeParse({
      displayName: 'Alex',
      timezone: 'Not/A_Zone',
    });
    expect(invalidProfile.success).toBe(false);

    const validProfile = profileSettingsSchema.safeParse({
      displayName: 'Alex',
      timezone: 'Asia/Kuala_Lumpur',
    });
    expect(validProfile.success).toBe(true);
  });

  it('enforces valid quiet hours pairs when quiet hours are enabled', () => {
    const missingEnd = notificationSettingsSchema.safeParse({
      inAppNotificationsEnabled: true,
      webPushEnabled: false,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: null,
    });
    expect(missingEnd.success).toBe(false);

    const identicalPair = onboardingSchema.safeParse({
      displayName: 'Alex',
      timezone: 'UTC',
      theme: 'dark',
      inAppNotificationsEnabled: true,
      webPushEnabled: false,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '22:00',
    });
    expect(identicalPair.success).toBe(false);

    const validOvernight = onboardingSchema.safeParse({
      displayName: 'Alex',
      timezone: 'America/New_York',
      theme: 'system',
      inAppNotificationsEnabled: true,
      webPushEnabled: true,
      quietHoursEnabled: true,
      quietHoursStart: '22:30',
      quietHoursEnd: '07:00',
    });
    expect(validOvernight.success).toBe(true);
  });

  it('validates explicit AI and audio transcription consent flags', () => {
    const parsed = aiSettingsSchema.safeParse({
      aiEnabled: false,
      audioTranscriptionConsent: false,
    });
    expect(parsed.success).toBe(true);
  });
});

import { z } from 'zod';
import { isValidTimeZone } from '@/lib/dates/timezone';

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required.')
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.')
  .transform((value) => value.toLowerCase());

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Display name is required.')
  .max(120, 'Display name must be 120 characters or fewer.');

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .refine((val) => /[A-Za-z]/.test(val), 'Password must include at least one letter.')
  .refine((val) => /\d/.test(val), 'Password must include at least one number.');

export const timezoneSchema = z
  .string()
  .trim()
  .refine((value) => isValidTimeZone(value), 'Select a valid IANA timezone.');

export const nullableQuietTimeSchema = z
  .string()
  .trim()
  .regex(TIME_24H_REGEX, 'Use 24-hour HH:MM format.')
  .nullable();

export const signUpSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .max(120, 'Display name must be 120 characters or fewer.')
      .optional()
      .default(''),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type SignUpInput = z.input<typeof signUpSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.').max(128),
  next: z.string().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

const quietHoursRefinement = (
  data: {
    quietHoursEnabled: boolean;
    quietHoursStart: string | null;
    quietHoursEnd: string | null;
  },
  ctx: z.RefinementCtx
) => {
  if (!data.quietHoursEnabled) return;

  if (!data.quietHoursStart) {
    ctx.addIssue({
      code: 'custom',
      path: ['quietHoursStart'],
      message: 'Quiet hours start time is required.',
    });
  }

  if (!data.quietHoursEnd) {
    ctx.addIssue({
      code: 'custom',
      path: ['quietHoursEnd'],
      message: 'Quiet hours end time is required.',
    });
  }

  if (data.quietHoursStart && data.quietHoursEnd && data.quietHoursStart === data.quietHoursEnd) {
    ctx.addIssue({
      code: 'custom',
      path: ['quietHoursEnd'],
      message: 'Quiet hours start and end times must be different.',
    });
  }
};

export const onboardingSchema = z
  .object({
    displayName: displayNameSchema,
    timezone: timezoneSchema,
    theme: themePreferenceSchema,
    inAppNotificationsEnabled: z.boolean(),
    webPushEnabled: z.boolean(),
    quietHoursEnabled: z.boolean(),
    quietHoursStart: nullableQuietTimeSchema,
    quietHoursEnd: nullableQuietTimeSchema,
  })
  .superRefine(quietHoursRefinement);

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const profileSettingsSchema = z.object({
  displayName: displayNameSchema,
  timezone: timezoneSchema,
});

export type ProfileSettingsInput = z.infer<typeof profileSettingsSchema>;

export const appearanceSettingsSchema = z.object({
  theme: themePreferenceSchema,
});

export type AppearanceSettingsInput = z.infer<typeof appearanceSettingsSchema>;

export const notificationSettingsSchema = z
  .object({
    inAppNotificationsEnabled: z.boolean(),
    webPushEnabled: z.boolean(),
    quietHoursEnabled: z.boolean(),
    quietHoursStart: nullableQuietTimeSchema,
    quietHoursEnd: nullableQuietTimeSchema,
  })
  .superRefine(quietHoursRefinement);

export type NotificationSettingsInput = z.infer<typeof notificationSettingsSchema>;

export const aiSettingsSchema = z.object({
  aiEnabled: z.boolean(),
  audioTranscriptionConsent: z.boolean(),
});

export type AiSettingsInput = z.infer<typeof aiSettingsSchema>;

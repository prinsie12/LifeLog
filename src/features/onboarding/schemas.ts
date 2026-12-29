import { z } from 'zod';
import {
  displayNameSchema,
  nullableQuietTimeSchema,
  themePreferenceSchema,
  timezoneSchema,
} from '@/features/auth/schemas';

export const onboardingStepIdSchema = z.enum([
  'about',
  'timezone',
  'appearance',
  'reminders',
  'permission',
  'intro_timeline',
  'intro_capture',
  'first_memory',
  'complete',
]);

export const notificationPermissionStatusSchema = z.enum([
  'unknown',
  'granted',
  'denied',
  'unsupported',
]);

export const aboutYouStepSchema = z.object({
  displayName: displayNameSchema,
  avatarStoragePath: z.string().trim().max(512).nullable().optional(),
});

export type AboutYouStepInput = z.infer<typeof aboutYouStepSchema>;

export const timezoneStepSchema = z.object({
  timezone: timezoneSchema,
});

export type TimezoneStepInput = z.infer<typeof timezoneStepSchema>;

export const appearanceStepSchema = z.object({
  theme: themePreferenceSchema,
});

export type AppearanceStepInput = z.infer<typeof appearanceStepSchema>;

export const reminderPreferencesStepSchema = z
  .object({
    scheduledRemindersEnabled: z.boolean(),
    aiContextualRemindersEnabled: z.boolean(),
    quietHoursEnabled: z.boolean(),
    quietHoursStart: nullableQuietTimeSchema,
    quietHoursEnd: nullableQuietTimeSchema,
  })
  .superRefine((data, ctx) => {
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
    if (
      data.quietHoursStart &&
      data.quietHoursEnd &&
      data.quietHoursStart === data.quietHoursEnd
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['quietHoursEnd'],
        message: 'Start and end times must be different.',
      });
    }
  });

export type ReminderPreferencesStepInput = z.infer<typeof reminderPreferencesStepSchema>;

export const notificationPermissionStepSchema = z.object({
  permissionStatus: notificationPermissionStatusSchema,
  webPushSubscribed: z.boolean(),
  skipped: z.boolean().default(false),
});

export type NotificationPermissionStepInput = z.infer<
  typeof notificationPermissionStepSchema
>;

export const onboardingStepProgressSchema = z.object({
  stepId: onboardingStepIdSchema,
  nextScreenNumber: z.number().int().min(8).max(16),
  skipped: z.boolean().default(false),
});

export type OnboardingStepProgressInput = z.infer<typeof onboardingStepProgressSchema>;

export const completeFullOnboardingSchema = z.object({
  displayName: displayNameSchema,
  timezone: timezoneSchema,
  theme: themePreferenceSchema,
  inAppNotificationsEnabled: z.boolean(),
  webPushEnabled: z.boolean(),
  aiEnabled: z.boolean(),
  quietHoursEnabled: z.boolean(),
  quietHoursStart: nullableQuietTimeSchema,
  quietHoursEnd: nullableQuietTimeSchema,
  avatarStoragePath: z.string().trim().max(512).nullable().optional(),
  permissionStatus: notificationPermissionStatusSchema.optional(),
});

export type CompleteFullOnboardingInput = z.infer<typeof completeFullOnboardingSchema>;

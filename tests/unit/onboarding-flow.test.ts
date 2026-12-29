import { describe, expect, it } from 'vitest';
import {
  aboutYouStepSchema,
  completeFullOnboardingSchema,
  notificationPermissionStepSchema,
  reminderPreferencesStepSchema,
  timezoneStepSchema,
} from '@/features/onboarding/schemas';
import {
  clampSetupStep,
  createDefaultOnboardingState,
  FIRST_SETUP_SCREEN,
  LAST_SETUP_SCREEN,
  mergeOnboardingIntoPreferences,
  parseNotificationPermissionFromPreferences,
  parseOnboardingStateFromPreferences,
  recordCompletedStep,
  recordSkippedStep,
} from '@/features/onboarding/types';

describe('Onboarding state machine, preferences persistence & validation schemas', () => {
  it('tracks completed and skipped steps cleanly and restores mid-onboarding progress', () => {
    let state = createDefaultOnboardingState();
    expect(state.status).toBe('not_started');
    expect(state.currentStep).toBe(FIRST_SETUP_SCREEN);

    state = recordCompletedStep(state, 'about', 9, '2026-12-29T01:00:00.000Z');
    state = recordCompletedStep(state, 'timezone', 10, '2026-12-29T01:01:00.000Z');
    state = recordSkippedStep(state, 'permission', 13, '2026-12-29T01:02:00.000Z');

    expect(state.status).toBe('in_progress');
    expect(state.currentStep).toBe(13);
    expect(state.completedSteps).toEqual(['about', 'timezone']);
    expect(state.skippedSteps).toEqual(['permission']);

    const merged = mergeOnboardingIntoPreferences(
      { unrelatedPref: true },
      state,
      { status: 'denied', updatedAt: '2026-12-29T01:02:00.000Z' }
    );
    expect(merged.unrelatedPref).toBe(true);

    const restored = parseOnboardingStateFromPreferences(merged, null);
    expect(restored.currentStep).toBe(13);
    expect(restored.completedSteps).toEqual(['about', 'timezone']);
    expect(restored.skippedSteps).toEqual(['permission']);

    // OS notification permission stays distinct from reminder preferences
    const restoredPerm = parseNotificationPermissionFromPreferences(merged);
    expect(restoredPerm.status).toBe('denied');
  });

  it('marks state completed when onboarding_completed_at is present and clamps out-of-range steps', () => {
    expect(clampSetupStep(2)).toBe(FIRST_SETUP_SCREEN);
    expect(clampSetupStep(99)).toBe(LAST_SETUP_SCREEN);
    expect(clampSetupStep(Number.NaN)).toBe(FIRST_SETUP_SCREEN);

    const completed = parseOnboardingStateFromPreferences(
      { onboarding: { status: 'in_progress', currentStep: 11 } },
      '2026-12-29T02:00:00.000Z'
    );
    expect(completed.status).toBe('completed');
    expect(completed.currentStep).toBe(LAST_SETUP_SCREEN);
    expect(completed.completedAt).toBe('2026-12-29T02:00:00.000Z');
  });

  it('validates About You, Asia/Manila timezone, reminder quiet hours, and notification permission schemas', () => {
    expect(aboutYouStepSchema.safeParse({ displayName: '   ' }).success).toBe(false);
    expect(
      aboutYouStepSchema.safeParse({
        displayName: 'Prince Esteban',
        avatarStoragePath: 'user-1/avatar/pic.png',
      }).success
    ).toBe(true);

    expect(timezoneStepSchema.safeParse({ timezone: 'Asia/Manila' }).success).toBe(true);
    expect(timezoneStepSchema.safeParse({ timezone: 'Mars/Olympus' }).success).toBe(false);

    expect(
      reminderPreferencesStepSchema.safeParse({
        scheduledRemindersEnabled: true,
        aiContextualRemindersEnabled: true,
        quietHoursEnabled: true,
        quietHoursStart: '22:00',
        quietHoursEnd: '22:00',
      }).success
    ).toBe(false);

    expect(
      reminderPreferencesStepSchema.safeParse({
        scheduledRemindersEnabled: true,
        aiContextualRemindersEnabled: false,
        quietHoursEnabled: true,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
      }).success
    ).toBe(true);

    expect(
      notificationPermissionStepSchema.safeParse({
        permissionStatus: 'denied',
        webPushSubscribed: false,
        skipped: false,
      }).success
    ).toBe(true);

    expect(
      completeFullOnboardingSchema.safeParse({
        displayName: 'Prince Esteban',
        timezone: 'Asia/Manila',
        theme: 'dark',
        inAppNotificationsEnabled: true,
        webPushEnabled: false,
        aiEnabled: true,
        quietHoursEnabled: true,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        permissionStatus: 'denied',
      }).success
    ).toBe(true);
  });
});

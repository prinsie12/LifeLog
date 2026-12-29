export type OnboardingStatus = 'not_started' | 'in_progress' | 'completed';

export type OnboardingSetupStepId =
  | 'about'
  | 'timezone'
  | 'appearance'
  | 'reminders'
  | 'permission'
  | 'intro_timeline'
  | 'intro_capture'
  | 'first_memory'
  | 'complete';

export type NotificationPermissionStatus =
  | 'unknown'
  | 'granted'
  | 'denied'
  | 'unsupported';

export interface OnboardingState {
  status: OnboardingStatus;
  /** Screen number (8..16 for authenticated setup flow) */
  currentStep: number;
  completedSteps: OnboardingSetupStepId[];
  skippedSteps: OnboardingSetupStepId[];
  updatedAt: string | null;
  completedAt: string | null;
}

export interface NotificationPermissionRecord {
  status: NotificationPermissionStatus;
  updatedAt: string | null;
}

export interface OnboardingSetupStepMeta {
  screenNumber: number;
  id: OnboardingSetupStepId;
  stageNumber: 3 | 4 | 5 | 6;
  stageLabel: string;
  title: string;
  optional: boolean;
}

export const ONBOARDING_SETUP_STEPS: readonly OnboardingSetupStepMeta[] = [
  {
    screenNumber: 8,
    id: 'about',
    stageNumber: 3,
    stageLabel: 'Personal Setup',
    title: 'About you',
    optional: false,
  },
  {
    screenNumber: 9,
    id: 'timezone',
    stageNumber: 3,
    stageLabel: 'Personal Setup',
    title: 'Your timezone',
    optional: false,
  },
  {
    screenNumber: 10,
    id: 'appearance',
    stageNumber: 3,
    stageLabel: 'Personal Setup',
    title: 'Appearance',
    optional: false,
  },
  {
    screenNumber: 11,
    id: 'reminders',
    stageNumber: 4,
    stageLabel: 'Notifications',
    title: 'Reminder preferences',
    optional: false,
  },
  {
    screenNumber: 12,
    id: 'permission',
    stageNumber: 4,
    stageLabel: 'Notifications',
    title: 'Notification permission',
    optional: true,
  },
  {
    screenNumber: 13,
    id: 'intro_timeline',
    stageNumber: 5,
    stageLabel: 'Feature Introduction',
    title: 'Your timeline',
    optional: true,
  },
  {
    screenNumber: 14,
    id: 'intro_capture',
    stageNumber: 5,
    stageLabel: 'Feature Introduction',
    title: 'Quick Capture',
    optional: true,
  },
  {
    screenNumber: 15,
    id: 'first_memory',
    stageNumber: 5,
    stageLabel: 'Feature Introduction',
    title: 'First memory',
    optional: true,
  },
  {
    screenNumber: 16,
    id: 'complete',
    stageNumber: 6,
    stageLabel: 'Ready',
    title: 'Welcome to LIFELOG',
    optional: false,
  },
] as const;

export const FIRST_SETUP_SCREEN = 8;
export const LAST_SETUP_SCREEN = 16;

const VALID_STEP_IDS = new Set<string>(ONBOARDING_SETUP_STEPS.map((s) => s.id));

export function createDefaultOnboardingState(): OnboardingState {
  return {
    status: 'not_started',
    currentStep: FIRST_SETUP_SCREEN,
    completedSteps: [],
    skippedSteps: [],
    updatedAt: null,
    completedAt: null,
  };
}

export function clampSetupStep(step: number): number {
  if (!Number.isFinite(step)) return FIRST_SETUP_SCREEN;
  return Math.max(FIRST_SETUP_SCREEN, Math.min(LAST_SETUP_SCREEN, Math.round(step)));
}

export function getSetupStepMeta(screenNumber: number): OnboardingSetupStepMeta {
  const clamped = clampSetupStep(screenNumber);
  return (
    ONBOARDING_SETUP_STEPS.find((s) => s.screenNumber === clamped) ?? ONBOARDING_SETUP_STEPS[0]!
  );
}

export function parseOnboardingStateFromPreferences(
  preferences: unknown,
  onboardingCompletedAt?: string | null
): OnboardingState {
  if (onboardingCompletedAt) {
    const base = parseRawOnboardingObject(preferences);
    return {
      ...base,
      status: 'completed',
      currentStep: LAST_SETUP_SCREEN,
      completedAt: base.completedAt ?? onboardingCompletedAt,
    };
  }
  return parseRawOnboardingObject(preferences);
}

function parseRawOnboardingObject(preferences: unknown): OnboardingState {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    return createDefaultOnboardingState();
  }
  const raw = (preferences as Record<string, unknown>).onboarding;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultOnboardingState();
  }
  const rec = raw as Record<string, unknown>;
  const status: OnboardingStatus =
    rec.status === 'completed' || rec.status === 'in_progress' || rec.status === 'not_started'
      ? rec.status
      : 'not_started';
  const currentStep =
    typeof rec.currentStep === 'number' ? clampSetupStep(rec.currentStep) : FIRST_SETUP_SCREEN;
  const completedSteps = Array.isArray(rec.completedSteps)
    ? Array.from(
        new Set(
          rec.completedSteps.filter(
            (v): v is OnboardingSetupStepId => typeof v === 'string' && VALID_STEP_IDS.has(v)
          )
        )
      )
    : [];
  const skippedSteps = Array.isArray(rec.skippedSteps)
    ? Array.from(
        new Set(
          rec.skippedSteps.filter(
            (v): v is OnboardingSetupStepId => typeof v === 'string' && VALID_STEP_IDS.has(v)
          )
        )
      )
    : [];

  return {
    status,
    currentStep,
    completedSteps,
    skippedSteps,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : null,
    completedAt: typeof rec.completedAt === 'string' ? rec.completedAt : null,
  };
}

export function parseNotificationPermissionFromPreferences(
  preferences: unknown
): NotificationPermissionRecord {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    return { status: 'unknown', updatedAt: null };
  }
  const raw = (preferences as Record<string, unknown>).notificationPermission;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { status: 'unknown', updatedAt: null };
  }
  const rec = raw as Record<string, unknown>;
  const status: NotificationPermissionStatus =
    rec.status === 'granted' ||
    rec.status === 'denied' ||
    rec.status === 'unsupported' ||
    rec.status === 'unknown'
      ? rec.status
      : 'unknown';
  return {
    status,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : null,
  };
}

export function recordCompletedStep(
  prev: OnboardingState,
  stepId: OnboardingSetupStepId,
  nextScreenNumber: number,
  nowIso = new Date().toISOString()
): OnboardingState {
  const completedSteps = prev.completedSteps.includes(stepId)
    ? prev.completedSteps
    : [...prev.completedSteps, stepId];
  const skippedSteps = prev.skippedSteps.filter((id) => id !== stepId);
  const clampedNext = clampSetupStep(nextScreenNumber);
  return {
    ...prev,
    status: stepId === 'complete' ? 'completed' : 'in_progress',
    currentStep: clampedNext,
    completedSteps,
    skippedSteps,
    updatedAt: nowIso,
    completedAt: stepId === 'complete' ? nowIso : prev.completedAt,
  };
}

export function recordSkippedStep(
  prev: OnboardingState,
  stepId: OnboardingSetupStepId,
  nextScreenNumber: number,
  nowIso = new Date().toISOString()
): OnboardingState {
  const skippedSteps = prev.skippedSteps.includes(stepId)
    ? prev.skippedSteps
    : [...prev.skippedSteps, stepId];
  const completedSteps = prev.completedSteps.filter((id) => id !== stepId);
  return {
    ...prev,
    status: 'in_progress',
    currentStep: clampSetupStep(nextScreenNumber),
    completedSteps,
    skippedSteps,
    updatedAt: nowIso,
  };
}

export function mergeOnboardingIntoPreferences(
  existingPreferences: unknown,
  onboarding: OnboardingState,
  notificationPermission?: NotificationPermissionRecord
): Record<string, unknown> {
  const base: Record<string, unknown> =
    existingPreferences &&
    typeof existingPreferences === 'object' &&
    !Array.isArray(existingPreferences)
      ? { ...(existingPreferences as Record<string, unknown>) }
      : {};
  base.onboarding = onboarding;
  if (notificationPermission) {
    base.notificationPermission = notificationPermission;
  }
  return base;
}

'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Camera,
  Check,
  Clock3,
  FileText,
  Globe,
  ImagePlus,
  LogOut,
  Mic,
  Monitor,
  Moon,
  PenLine,
  Square,
  Sun,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { signOutAction } from '@/features/auth/actions';
import {
  advanceOnboardingStepAction,
  completeFullOnboardingAction,
  saveAboutYouStepAction,
  saveAppearanceStepAction,
  saveNotificationPermissionStepAction,
  saveReminderPreferencesStepAction,
  saveTimezoneStepAction,
} from '@/features/onboarding/actions';
import {
  LifeLogClockEmblem,
  StepEmblem,
} from '@/features/onboarding/components/onboarding-illustrations';
import {
  clampSetupStep,
  getSetupStepMeta,
  ONBOARDING_SETUP_STEPS,
  type NotificationPermissionStatus,
  type OnboardingState,
} from '@/features/onboarding/types';
import { validateAttachmentFile } from '@/features/timeline/schemas';
import { isValidTimeZone } from '@/lib/dates/timezone';
import {
  getBrowserPushStatus,
  subscribeBrowserWebPush,
} from '@/lib/notifications/web-push-client';
import { createClient } from '@/lib/supabase/client';
import { persistCreateEntry } from '@/lib/supabase/workspace-sync';
import { cn } from '@/lib/utilities/cn';
import { saveLocalPreviewOnboarding } from '@/lib/workspace/local-auth';
import type { EntryAttachmentItem, ThemePreference, TimelineEntryItem } from '@/types/domain';

interface OnboardingWizardProps {
  userId?: string;
  initialDisplayName: string;
  initialAvatarStoragePath: string | null;
  initialAvatarPreviewUrl: string | null;
  initialTimezone: string;
  initialTheme: ThemePreference;
  initialInAppEnabled: boolean;
  initialWebPushEnabled: boolean;
  initialAiEnabled: boolean;
  initialQuietHoursStart: string | null;
  initialQuietHoursEnd: string | null;
  initialOnboardingState: OnboardingState;
  initialPermissionStatus: NotificationPermissionStatus;
  supportedTimeZones: string[];
  aiProviderConfigured: boolean;
  localPreviewMode?: boolean;
}

const THEME_OPTIONS = [
  {
    value: 'light' as const,
    label: 'Light',
    description: 'Pure white surfaces with crisp dark ink',
    Icon: Sun,
  },
  {
    value: 'dark' as const,
    label: 'Dark',
    description: 'Deep monochrome surfaces with bright ink',
    Icon: Moon,
  },
  {
    value: 'system' as const,
    label: 'System Default',
    description: 'Automatically match your operating system',
    Icon: Monitor,
  },
];

const EXAMPLE_TIMELINE_PREVIEW = [
  {
    horizon: 'Past · Yesterday',
    time: '08:00 AM',
    type: 'Activity',
    title: 'Morning Workout',
    note: '5K tempo run along the bayfront',
  },
  {
    horizon: 'Present · Today',
    time: '10:00 AM',
    type: 'Event',
    title: 'Project Review',
    note: 'Finalize milestones and next quarter timeline',
  },
  {
    horizon: 'Future · Tomorrow',
    time: '07:00 PM',
    type: 'Memory',
    title: 'Dinner with Family',
    note: 'Remember to bring printed travel photos',
  },
];

function stripSeconds(timeValue: string | null): string | null {
  if (!timeValue) return null;
  return timeValue.slice(0, 5);
}

function formatTimeZoneWithOffset(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    const offset = parts.find((p) => p.type === 'timeZoneName')?.value;
    return offset ? `${tz} (${offset})` : tz;
  } catch {
    return tz;
  }
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(blob);
  });
}

function makeClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function emptySubscribe() {
  return () => {};
}

function getDetectedBrowserTimeZone(): string | null {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return detected && isValidTimeZone(detected) ? detected : null;
  } catch {
    return null;
  }
}

export function OnboardingWizard({
  userId,
  initialDisplayName,
  initialAvatarStoragePath,
  initialAvatarPreviewUrl,
  initialTimezone,
  initialTheme,
  initialInAppEnabled,
  initialWebPushEnabled,
  initialAiEnabled,
  initialQuietHoursStart,
  initialQuietHoursEnd,
  initialOnboardingState,
  initialPermissionStatus,
  supportedTimeZones,
  aiProviderConfigured,
  localPreviewMode = false,
}: OnboardingWizardProps) {
  const router = useRouter();
  const { setTheme } = useTheme();

  const [step, setStep] = React.useState<number>(() =>
    clampSetupStep(initialOnboardingState.currentStep)
  );
  const [onboardingState, setOnboardingState] =
    React.useState<OnboardingState>(initialOnboardingState);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  // Screen 08 — About you
  const [displayName, setDisplayName] = React.useState(initialDisplayName);
  const [avatarStoragePath, setAvatarStoragePath] = React.useState<string | null>(
    initialAvatarStoragePath
  );
  const [avatarPreviewUrl, setAvatarPreviewUrl] = React.useState<string | null>(
    initialAvatarPreviewUrl
  );
  const [avatarUploading, setAvatarUploading] = React.useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  // Screen 09 — Timezone (auto-detect browser timezone safely without hydration mismatch or effect setState)
  const detectedBrowserTz = React.useSyncExternalStore(
    emptySubscribe,
    getDetectedBrowserTimeZone,
    () => null
  );
  const [manualTimezone, setManualTimezone] = React.useState<string | null>(null);
  const timezone =
    manualTimezone ??
    (!initialOnboardingState.completedSteps.includes('timezone') &&
    initialTimezone === 'UTC' &&
    detectedBrowserTz
      ? detectedBrowserTz
      : initialTimezone);
  const [timezoneSearch, setTimezoneSearch] = React.useState('');

  // Screen 10 — Appearance
  const [theme, setSelectedTheme] = React.useState<ThemePreference>(initialTheme);

  // Screen 11 — Reminders & Quiet Hours
  const normStart = stripSeconds(initialQuietHoursStart);
  const normEnd = stripSeconds(initialQuietHoursEnd);
  const [scheduledReminders, setScheduledReminders] = React.useState(initialInAppEnabled);
  const [aiReminders, setAiReminders] = React.useState(initialAiEnabled);
  const [quietHoursEnabled, setQuietHoursEnabled] = React.useState(
    Boolean(normStart && normEnd)
  );
  const [quietHoursStart, setQuietHoursStart] = React.useState(normStart ?? '22:00');
  const [quietHoursEnd, setQuietHoursEnd] = React.useState(normEnd ?? '07:00');

  // Screen 12 — OS / Browser Notification Permission (stored separately from user preference)
  const [webPushEnabled, setWebPushEnabled] = React.useState(initialWebPushEnabled);
  const [permissionStatus, setPermissionStatus] =
    React.useState<NotificationPermissionStatus>(initialPermissionStatus);

  // Screen 15 — Optional Real First Memory Capture
  const [captureMode, setCaptureMode] = React.useState<'choose' | 'text' | 'photo' | 'voice'>(
    'choose'
  );
  const [memoryTitle, setMemoryTitle] = React.useState('');
  const [memoryContent, setMemoryContent] = React.useState('');
  const [memoryAttachments, setMemoryAttachments] = React.useState<
    Array<Omit<EntryAttachmentItem, 'entryId'>>
  >([]);
  const [savedFirstMemoryTitle, setSavedFirstMemoryTitle] = React.useState<string | null>(null);
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSeconds, setRecordingSeconds] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const recordedChunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<number | null>(null);
  const photoInputRef = React.useRef<HTMLInputElement>(null);

  const stopRecordingTracks = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.stream.getTracks().forEach((track) => track.stop());
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
  }, []);

  React.useEffect(() => {
    return () => stopRecordingTracks();
  }, [stopRecordingTracks]);

  const currentMeta = getSetupStepMeta(step);
  const stepIndex = ONBOARDING_SETUP_STEPS.findIndex((s) => s.screenNumber === step);
  const progressPct = Math.round(((stepIndex + 1) / ONBOARDING_SETUP_STEPS.length) * 100);

  const filteredTimeZones = React.useMemo(() => {
    const q = timezoneSearch.trim().toLowerCase();
    if (!q) return supportedTimeZones;
    const matches = supportedTimeZones.filter((tz) => tz.toLowerCase().includes(q));
    if (!matches.includes(timezone) && supportedTimeZones.includes(timezone)) {
      return [timezone, ...matches];
    }
    return matches;
  }, [supportedTimeZones, timezoneSearch, timezone]);

  const clearFeedback = () => {
    setErrorMessage(null);
    setStatusNotice(null);
  };

  // --- Handlers per Screen ---

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    clearFeedback();
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const check = validateAttachmentFile(file, 'image');
    if (!check.valid) {
      setErrorMessage(check.error);
      return;
    }

    setAvatarUploading(true);
    try {
      const localPreview = await readBlobAsDataUrl(file);
      if (localPreviewMode || !userId) {
        setAvatarPreviewUrl(localPreview);
        return;
      }

      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
      const storagePath = `${userId}/avatar/${Date.now()}-${safeName}`;
      const { error: uploadErr } = await supabase.storage
        .from('lifelog-media')
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: true,
        });
      if (uploadErr) {
        throw new Error('Could not upload profile photo. Check your connection and try again.');
      }
      setAvatarStoragePath(storagePath);
      setAvatarPreviewUrl(localPreview);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Profile photo upload failed.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveAboutYou = async () => {
    clearFeedback();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setErrorMessage('Please enter a display name so LIFELOG knows how to greet you.');
      return;
    }

    if (localPreviewMode) {
      setStep(9);
      return;
    }

    setBusy(true);
    try {
      const res = await saveAboutYouStepAction({
        displayName: trimmed,
        avatarStoragePath,
      });
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Could not save your display name.');
        return;
      }
      if (res.onboardingState) setOnboardingState(res.onboardingState);
      setStep(9);
    } finally {
      setBusy(false);
    }
  };

  const handleDetectTimezone = () => {
    clearFeedback();
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected && isValidTimeZone(detected)) {
        setManualTimezone(detected);
        setStatusNotice(`Detected timezone: ${formatTimeZoneWithOffset(detected)}`);
      } else {
        setErrorMessage('Could not detect a valid IANA timezone from this browser.');
      }
    } catch {
      setErrorMessage('Could not detect browser timezone.');
    }
  };

  const handleSaveTimezone = async () => {
    clearFeedback();
    if (!isValidTimeZone(timezone)) {
      setErrorMessage('Please select a valid IANA timezone.');
      return;
    }

    if (localPreviewMode) {
      setStep(10);
      return;
    }

    setBusy(true);
    try {
      const res = await saveTimezoneStepAction({ timezone });
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Could not save timezone.');
        return;
      }
      if (res.onboardingState) setOnboardingState(res.onboardingState);
      setStep(10);
    } finally {
      setBusy(false);
    }
  };

  const handleSelectTheme = (nextTheme: ThemePreference) => {
    setSelectedTheme(nextTheme);
    setTheme(nextTheme);
  };

  const handleSaveAppearance = async () => {
    clearFeedback();
    if (localPreviewMode) {
      setStep(11);
      return;
    }

    setBusy(true);
    try {
      const res = await saveAppearanceStepAction({ theme });
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Could not save appearance preference.');
        return;
      }
      if (res.onboardingState) setOnboardingState(res.onboardingState);
      setStep(11);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReminders = async () => {
    clearFeedback();
    if (quietHoursEnabled && quietHoursStart === quietHoursEnd) {
      setErrorMessage('Quiet hours start and end times must be different.');
      return;
    }

    if (localPreviewMode) {
      setStep(12);
      return;
    }

    setBusy(true);
    try {
      const res = await saveReminderPreferencesStepAction({
        scheduledRemindersEnabled: scheduledReminders,
        aiContextualRemindersEnabled: aiReminders,
        quietHoursEnabled,
        quietHoursStart: quietHoursEnabled ? quietHoursStart : null,
        quietHoursEnd: quietHoursEnabled ? quietHoursEnd : null,
      });
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Could not save reminder preferences.');
        return;
      }
      if (res.onboardingState) setOnboardingState(res.onboardingState);
      setStep(12);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestNotificationPermission = async () => {
    clearFeedback();
    setBusy(true);
    let nextStatus: NotificationPermissionStatus = 'unsupported';
    let pushSubscribed = false;

    try {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        nextStatus = 'unsupported';
        setStatusNotice(
          'Browser notifications are not supported here. Your in-app reminder preferences remain saved.'
        );
      } else {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          nextStatus = 'granted';
          // Attempt Web Push subscription when VAPID key is configured
          try {
            const browserStatus = await getBrowserPushStatus();
            if (browserStatus.state === 'subscribed') {
              pushSubscribed = true;
            } else if (!localPreviewMode) {
              const resp = await fetch('/api/notifications/subscriptions', {
                credentials: 'same-origin',
                cache: 'no-store',
              });
              if (resp.ok) {
                const payload = (await resp.json()) as { vapidPublicKey?: string | null };
                if (payload.vapidPublicKey) {
                  const subRes = await subscribeBrowserWebPush(payload.vapidPublicKey);
                  pushSubscribed = subRes.ok;
                }
              }
            }
          } catch {
            // Permission granted even if push service registration isn't available locally
          }
        } else if (perm === 'denied') {
          nextStatus = 'denied';
          setStatusNotice(
            'Notifications were denied in your browser. Your reminder preferences stay active in-app, and you can enable browser notifications later in Settings.'
          );
        } else {
          nextStatus = 'unknown';
        }
      }

      setPermissionStatus(nextStatus);
      if (pushSubscribed) setWebPushEnabled(true);

      if (!localPreviewMode) {
        const res = await saveNotificationPermissionStepAction({
          permissionStatus: nextStatus,
          webPushSubscribed: pushSubscribed,
          skipped: false,
        });
        if (!res.ok) {
          setErrorMessage(res.error ?? 'Could not save notification permission status.');
          return;
        }
        if (res.onboardingState) setOnboardingState(res.onboardingState);
      }

      setStep(13);
    } finally {
      setBusy(false);
    }
  };

  const handleSkipNotificationPermission = async () => {
    clearFeedback();
    if (localPreviewMode) {
      setStep(13);
      return;
    }

    setBusy(true);
    try {
      const res = await saveNotificationPermissionStepAction({
        permissionStatus,
        webPushSubscribed: false,
        skipped: true,
      });
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Could not update onboarding progress.');
        return;
      }
      if (res.onboardingState) setOnboardingState(res.onboardingState);
      setStep(13);
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceIntro = async (
    stepId: 'intro_timeline' | 'intro_capture' | 'first_memory',
    nextScreen: number,
    skipped = false
  ) => {
    clearFeedback();
    if (localPreviewMode) {
      setStep(nextScreen);
      return;
    }

    setBusy(true);
    try {
      const res = await advanceOnboardingStepAction({
        stepId,
        nextScreenNumber: nextScreen,
        skipped,
      });
      if (!res.ok) {
        setErrorMessage(res.error ?? 'Could not save progress.');
        return;
      }
      if (res.onboardingState) setOnboardingState(res.onboardingState);
      setStep(nextScreen);
    } finally {
      setBusy(false);
    }
  };

  // --- Screen 15 Real First Memory Capture Handlers ---

  const handleFirstMemoryPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    clearFeedback();
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const check = validateAttachmentFile(file, 'image');
    if (!check.valid) {
      setErrorMessage(check.error);
      return;
    }
    try {
      const dataUrl = await readBlobAsDataUrl(file);
      setMemoryAttachments([
        {
          id: makeClientUuid(),
          kind: 'image',
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          previewUrl: dataUrl,
          durationMs: null,
          createdAt: new Date().toISOString(),
        },
      ]);
      setCaptureMode('photo');
    } catch {
      setErrorMessage('Could not read selected image.');
    }
  };

  const handleStartFirstMemoryVoice = async () => {
    clearFeedback();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      const startedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const durationMs = Date.now() - startedAt;
        const fileName = `first-memory-${Date.now()}.webm`;
        const check = validateAttachmentFile(
          { name: fileName, type: mimeType, size: blob.size },
          'audio'
        );
        if (!check.valid) {
          setErrorMessage(check.error);
          return;
        }
        const dataUrl = await readBlobAsDataUrl(blob);
        setMemoryAttachments([
          {
            id: makeClientUuid(),
            kind: 'audio',
            fileName,
            mimeType: mimeType.split(';')[0] ?? 'audio/webm',
            sizeBytes: blob.size,
            previewUrl: dataUrl,
            durationMs,
            createdAt: new Date().toISOString(),
          },
        ]);
      };

      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      setCaptureMode('voice');
      recorder.start();
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMessage('Microphone access was denied or unavailable. You can still write or skip.');
      stopRecordingTracks();
    }
  };

  const handleStopFirstMemoryVoice = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    stopRecordingTracks();
  };

  const handleSaveFirstMemory = async () => {
    clearFeedback();
    const derivedTitle =
      memoryTitle.trim() ||
      memoryContent.trim().split('\n')[0]?.slice(0, 120) ||
      (memoryAttachments[0]?.fileName ?? '');

    if (!derivedTitle) {
      setErrorMessage('Write a note, choose a photo, or record a voice note — or skip for now.');
      return;
    }

    setBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const entryId = makeClientUuid();

      if (!localPreviewMode) {
        const realEntry: TimelineEntryItem = {
          id: entryId,
          type: 'memory',
          title: derivedTitle,
          content: memoryContent.trim(),
          status: 'completed',
          startAt: nowIso,
          endAt: null,
          timezone,
          isAllDay: false,
          isDraft: false,
          hiddenFromOnThisDay: false,
          collection: 'First Memories',
          tags: ['first-memory'],
          attachments: memoryAttachments.map((att) => ({
            ...att,
            entryId,
          })),
          archivedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await persistCreateEntry(realEntry, null);

        const res = await advanceOnboardingStepAction({
          stepId: 'first_memory',
          nextScreenNumber: 16,
          skipped: false,
        });
        if (res.onboardingState) setOnboardingState(res.onboardingState);
      }

      setSavedFirstMemoryTitle(derivedTitle);
      setStep(16);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not save your first memory. Your input is preserved — try again or skip.'
      );
    } finally {
      setBusy(false);
    }
  };

  // --- Screen 16 Final Completion ---

  const handleCompleteOnboarding = async () => {
    clearFeedback();
    const trimmedName = displayName.trim() || 'LIFELOG Member';

    if (localPreviewMode) {
      saveLocalPreviewOnboarding({
        displayName: trimmedName,
        timezone,
        theme,
        inAppNotificationsEnabled: scheduledReminders,
        webPushEnabled,
        quietHoursEnabled,
        quietHoursStart: quietHoursEnabled ? quietHoursStart : null,
        quietHoursEnd: quietHoursEnabled ? quietHoursEnd : null,
      });
      router.push('/home');
      return;
    }

    setBusy(true);
    try {
      const result = await completeFullOnboardingAction({
        displayName: trimmedName,
        timezone,
        theme,
        inAppNotificationsEnabled: scheduledReminders,
        webPushEnabled,
        aiEnabled: aiReminders,
        quietHoursEnabled,
        quietHoursStart: quietHoursEnabled ? quietHoursStart : null,
        quietHoursEnd: quietHoursEnabled ? quietHoursEnd : null,
        avatarStoragePath,
        permissionStatus,
      });
      if (result && !result.ok) {
        setErrorMessage(result.error ?? 'Unable to finalize setup.');
        setBusy(false);
      }
    } catch {
      // Next.js redirect() throws internally on success — ignore redirect sentinel
    }
  };

  return (
    <div className="min-h-dvh bg-surface text-ink flex flex-col">
      {/* Sticky Minimal Top Header */}
      <header className="border-b border-line bg-canvas px-5 py-3.5 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <LifeLogClockEmblem className="size-7" />
            <div>
              <p className="text-sm font-bold tracking-tight text-ink">LIFELOG</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                {currentMeta.stageLabel} · Step {stepIndex + 1} of {ONBOARDING_SETUP_STEPS.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {!localPreviewMode && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void signOutAction()}
                aria-label="Sign out"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            )}
          </div>
        </div>
        {/* Slim Monochrome Progress Hairline */}
        <div className="mx-auto mt-3 max-w-5xl">
          <div
            role="progressbar"
            aria-label="Onboarding setup progress"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1 w-full overflow-hidden rounded-full bg-surface-muted"
          >
            <div
              className="h-full rounded-full bg-accent transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Responsive Split Layout (Desktop Stepper + Centered Card) */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 gap-8 px-5 py-8 sm:px-8 lg:py-10">
        {/* Desktop Step Rail */}
        <aside
          aria-label="Setup steps"
          className="hidden lg:block w-60 shrink-0 space-y-1.5 pt-1"
        >
          <p className="px-2 pb-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            Setup Checklist
          </p>
          {ONBOARDING_SETUP_STEPS.map((item) => {
            const isCurrent = item.screenNumber === step;
            const isDone = onboardingState.completedSteps.includes(item.id);
            const isSkipped = onboardingState.skippedSteps.includes(item.id);
            const canJump = item.screenNumber < step || isDone || isSkipped;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!canJump && !isCurrent}
                onClick={() => {
                  if (canJump) {
                    clearFeedback();
                    setStep(item.screenNumber);
                  }
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors',
                  isCurrent
                    ? 'border border-line-strong bg-canvas font-semibold text-ink'
                    : canJump
                      ? 'text-ink-secondary hover:bg-canvas/70 hover:text-ink cursor-pointer'
                      : 'text-ink-muted opacity-65 cursor-default'
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px]',
                      isCurrent
                        ? 'bg-accent text-accent-foreground'
                        : isDone
                          ? 'border border-ink bg-canvas text-ink'
                          : 'border border-line bg-surface text-ink-muted'
                    )}
                  >
                    {isDone ? <Check className="size-3" aria-hidden="true" /> : item.screenNumber - 7}
                  </span>
                  <span className="truncate">{item.title}</span>
                </span>
                {isSkipped && !isCurrent && (
                  <span className="font-mono text-[9px] uppercase text-ink-muted">Skip</span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Active Step Container */}
        <section className="flex flex-1 items-start justify-center">
          <div className="w-full max-w-lg rounded-2xl border border-line bg-canvas p-6 sm:p-9 space-y-6">
            {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
            {statusNotice && <Alert variant="info">{statusNotice}</Alert>}

            {/* ==================== SCREEN 08: ABOUT YOU ==================== */}
            {step === 8 && (
              <div className="space-y-6">
                <div className="space-y-2 text-center">
                  <div className="relative mx-auto size-20">
                    {avatarPreviewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarPreviewUrl}
                        alt="Profile preview"
                        className="size-20 rounded-full border border-line-strong object-cover"
                      />
                    ) : (
                      <div className="flex size-20 items-center justify-center rounded-full border border-line-strong bg-surface-muted text-ink">
                        <UserRound className="size-8 stroke-[1.75]" aria-hidden="true" />
                      </div>
                    )}
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={avatarUploading}
                      onClick={() => avatarInputRef.current?.click()}
                      aria-label="Upload optional profile photo"
                      className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border border-line-strong bg-canvas text-ink hover:bg-surface-muted cursor-pointer"
                    >
                      <Camera className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <h1 className="text-2xl font-bold tracking-tight text-ink">About you.</h1>
                  <p className="text-sm text-ink-secondary">
                    Let&apos;s personalize your experience.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="onboarding-name" required>
                      Display Name
                    </Label>
                    <Input
                      id="onboarding-name"
                      type="text"
                      autoComplete="name"
                      placeholder="How LIFELOG should greet you"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      autoFocus
                    />
                    <p className="text-xs text-ink-muted">
                      Optional photo is stored privately in your LIFELOG vault. You can update both
                      anytime in Settings.
                    </p>
                  </div>

                  {avatarPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarStoragePath(null);
                        setAvatarPreviewUrl(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Remove photo
                    </button>
                  )}
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="h-11 w-full rounded-lg font-medium"
                  disabled={busy || avatarUploading}
                  onClick={() => void handleSaveAboutYou()}
                >
                  <span>{busy ? 'Saving...' : 'Continue'}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            )}

            {/* ==================== SCREEN 09: TIMEZONE ==================== */}
            {step === 9 && (
              <div className="space-y-6">
                <div className="space-y-2 text-center">
                  <StepEmblem kind="timezone" />
                  <h1 className="text-2xl font-bold tracking-tight text-ink">Your timezone.</h1>
                  <p className="text-sm text-ink-secondary">
                    For accurate reminders and timeline entries.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        Selected timezone
                      </p>
                      <p className="truncate text-sm font-medium text-ink">
                        {formatTimeZoneWithOffset(timezone)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDetectTimezone}
                    >
                      <Globe className="size-3.5" aria-hidden="true" />
                      Detect
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="onboarding-tz-search">Filter timezones</Label>
                    <Input
                      id="onboarding-tz-search"
                      placeholder="Search e.g. Asia/Manila, New_York, Tokyo..."
                      value={timezoneSearch}
                      onChange={(e) => setTimezoneSearch(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="onboarding-timezone" required>
                      Timezone
                    </Label>
                    <Select
                      id="onboarding-timezone"
                      value={timezone}
                      onChange={(e) => setManualTimezone(e.target.value)}
                    >
                      {filteredTimeZones.map((tz) => (
                        <option key={tz} value={tz}>
                          {formatTimeZoneWithOffset(tz)}
                        </option>
                      ))}
                    </Select>
                    <p className="text-xs text-ink-muted">
                      All timestamps are stored in UTC and displayed in your chosen IANA timezone.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 rounded-lg"
                    onClick={() => {
                      clearFeedback();
                      setStep(8);
                    }}
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 flex-1 rounded-lg font-medium"
                    disabled={busy}
                    onClick={() => void handleSaveTimezone()}
                  >
                    <span>{busy ? 'Saving...' : 'Continue'}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 10: APPEARANCE ==================== */}
            {step === 10 && (
              <div className="space-y-6">
                <div className="space-y-2 text-center">
                  <StepEmblem kind="appearance" />
                  <h1 className="text-2xl font-bold tracking-tight text-ink">
                    Choose your appearance.
                  </h1>
                  <p className="text-sm text-ink-secondary">Pick a theme that suits you.</p>
                </div>

                <div role="radiogroup" aria-label="Theme preference" className="space-y-2.5">
                  {THEME_OPTIONS.map(({ value, label, description, Icon }) => {
                    const selected = theme === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => handleSelectTheme(value)}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors cursor-pointer',
                          selected
                            ? 'border-accent bg-surface-muted text-ink'
                            : 'border-line bg-canvas text-ink-secondary hover:border-line-strong'
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <Icon
                            className={cn('size-4', selected ? 'text-ink' : 'text-ink-muted')}
                            aria-hidden="true"
                          />
                          <div>
                            <p className="text-sm font-medium text-ink">{label}</p>
                            <p className="text-xs text-ink-muted">{description}</p>
                          </div>
                        </div>
                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex size-5 items-center justify-center rounded-full border',
                            selected
                              ? 'border-accent bg-accent text-accent-foreground'
                              : 'border-line-strong bg-canvas'
                          )}
                        >
                          {selected && <Check className="size-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 rounded-lg"
                    onClick={() => {
                      clearFeedback();
                      setStep(9);
                    }}
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 flex-1 rounded-lg font-medium"
                    disabled={busy}
                    onClick={() => void handleSaveAppearance()}
                  >
                    <span>{busy ? 'Saving...' : 'Continue'}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 11: REMINDER PREFERENCES ==================== */}
            {step === 11 && (
              <div className="space-y-6">
                <div className="space-y-2 text-center">
                  <StepEmblem kind="reminders" />
                  <h1 className="text-2xl font-bold tracking-tight text-ink">
                    Set up your reminders.
                  </h1>
                  <p className="text-sm text-ink-secondary">Never miss what matters.</p>
                </div>

                <div className="divide-y divide-line rounded-xl border border-line bg-surface">
                  <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div>
                      <p id="onb-sched-rem" className="text-sm font-medium text-ink">
                        Scheduled Reminders
                      </p>
                      <p className="text-xs text-ink-muted">
                        Events, tasks, and recurring LIFE PULSE reminders
                      </p>
                    </div>
                    <Switch
                      aria-labelledby="onb-sched-rem"
                      checked={scheduledReminders}
                      onCheckedChange={setScheduledReminders}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div>
                      <p id="onb-ai-rem" className="text-sm font-medium text-ink">
                        AI Contextual Reminders
                      </p>
                      <p className="text-xs text-ink-muted">
                        Approval-gated suggestions from your records
                        {!aiProviderConfigured
                          ? ' (optional — activates once an AI provider key is connected)'
                          : ''}
                      </p>
                    </div>
                    <Switch
                      aria-labelledby="onb-ai-rem"
                      checked={aiReminders}
                      onCheckedChange={setAiReminders}
                    />
                  </div>

                  <div className="space-y-3 px-4 py-3.5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p id="onb-quiet-rem" className="text-sm font-medium text-ink">
                          Quiet Hours
                        </p>
                        <p className="text-xs text-ink-muted">
                          Defer non-urgent alerts overnight in {timezone}
                        </p>
                      </div>
                      <Switch
                        aria-labelledby="onb-quiet-rem"
                        checked={quietHoursEnabled}
                        onCheckedChange={setQuietHoursEnabled}
                      />
                    </div>

                    {quietHoursEnabled && (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <Label htmlFor="onb-quiet-start">Start</Label>
                          <Input
                            id="onb-quiet-start"
                            type="time"
                            value={quietHoursStart}
                            onChange={(e) => setQuietHoursStart(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="onb-quiet-end">End</Label>
                          <Input
                            id="onb-quiet-end"
                            type="time"
                            value={quietHoursEnd}
                            onChange={(e) => setQuietHoursEnd(e.target.value)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 rounded-lg"
                    onClick={() => {
                      clearFeedback();
                      setStep(10);
                    }}
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 flex-1 rounded-lg font-medium"
                    disabled={busy}
                    onClick={() => void handleSaveReminders()}
                  >
                    <span>{busy ? 'Saving...' : 'Continue'}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 12: NOTIFICATION PERMISSION ==================== */}
            {step === 12 && (
              <div className="space-y-6">
                <div className="space-y-2 text-center">
                  <StepEmblem kind="permission" />
                  <h1 className="text-2xl font-bold tracking-tight text-ink">
                    Allow Notifications?
                  </h1>
                  <p className="text-sm text-ink-secondary">
                    Get timely reminders and important updates even when LIFELOG is closed.
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-surface p-4 text-xs leading-relaxed text-ink-secondary space-y-1.5">
                  <p className="font-medium text-ink">Your preferences stay under your control</p>
                  <p>
                    Browser permission is stored separately from your reminder settings. Even if you
                    skip or decline browser notifications, your scheduled reminders remain active
                    inside LIFELOG.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 w-full rounded-lg font-medium"
                    disabled={busy}
                    onClick={() => void handleRequestNotificationPermission()}
                  >
                    <Bell className="size-4" aria-hidden="true" />
                    <span>{busy ? 'Requesting permission...' : 'Allow'}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="lg"
                    className="h-10 w-full rounded-lg text-ink-secondary"
                    disabled={busy}
                    onClick={() => void handleSkipNotificationPermission()}
                  >
                    Skip for now
                  </Button>
                </div>

                <div className="flex justify-start">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      clearFeedback();
                      setStep(11);
                    }}
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Back to reminder settings
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 13: YOUR TIMELINE INTRO ==================== */}
            {step === 13 && (
              <div className="space-y-6">
                <div className="space-y-1.5 text-center">
                  <Badge variant="neutral">Example preview · Not saved to your timeline</Badge>
                  <h1 className="text-2xl font-bold tracking-tight text-ink pt-1">
                    Your timeline.
                  </h1>
                  <p className="text-sm text-ink-secondary">
                    See your past, present, and future in one place.
                  </p>
                </div>

                {/* Non-persistent Chronological Example Preview */}
                <div className="rounded-xl border border-line bg-surface p-4">
                  <div className="relative ml-2 space-y-3 border-l border-timeline-rail pl-4">
                    {EXAMPLE_TIMELINE_PREVIEW.map((item) => (
                      <div
                        key={item.title}
                        className="relative rounded-lg border border-line bg-canvas p-3"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute -left-[21px] top-4 size-2.5 rounded-full bg-ink ring-4 ring-surface"
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                          <span className="font-mono">{item.horizon}</span>
                          <span className="font-mono">{item.time}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-ink">{item.title}</p>
                        <p className="text-xs text-ink-secondary">{item.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 rounded-lg"
                    onClick={() => {
                      clearFeedback();
                      setStep(12);
                    }}
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleAdvanceIntro('intro_timeline', 15, true)}
                  >
                    Skip tour
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 flex-1 rounded-lg font-medium"
                    disabled={busy}
                    onClick={() => void handleAdvanceIntro('intro_timeline', 14, false)}
                  >
                    <span>Continue</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 14: QUICK CAPTURE INTRO ==================== */}
            {step === 14 && (
              <div className="space-y-6">
                <div className="space-y-1.5 text-center">
                  <h1 className="text-2xl font-bold tracking-tight text-ink">Quick Capture.</h1>
                  <p className="text-sm text-ink-secondary">
                    Save anything, anytime with one tap.
                  </p>
                </div>

                <div className="space-y-2.5 rounded-xl border border-line bg-surface p-4">
                  {[
                    {
                      Icon: FileText,
                      title: 'Text',
                      desc: 'Jot thoughts, daily plans, reflections, or drafts with tags.',
                    },
                    {
                      Icon: ImagePlus,
                      title: 'Photo',
                      desc: 'Attach photographs stored privately with expiring signed URLs.',
                    },
                    {
                      Icon: Mic,
                      title: 'Voice',
                      desc: 'Record original voice notes preserved privately in your Memory Vault.',
                    },
                  ].map(({ Icon, title, desc }) => (
                    <div
                      key={title}
                      className="flex items-start gap-3 rounded-lg border border-line bg-canvas p-3.5"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink">
                        <Icon className="size-4" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-ink">{title}</p>
                        <p className="text-xs leading-relaxed text-ink-secondary">{desc}</p>
                      </div>
                    </div>
                  ))}
                  <p className="pt-1 text-center font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Every capture anchors to its date on your Living Timeline &amp; Memory Vault
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 rounded-lg"
                    onClick={() => {
                      clearFeedback();
                      setStep(13);
                    }}
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 flex-1 rounded-lg font-medium"
                    disabled={busy}
                    onClick={() => void handleAdvanceIntro('intro_capture', 15, false)}
                  >
                    <span>Continue</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 15: FIRST MEMORY (REAL OPTIONAL CAPTURE) ==================== */}
            {step === 15 && (
              <div className="space-y-6">
                <div className="space-y-1.5 text-center">
                  <h1 className="text-2xl font-bold tracking-tight text-ink">
                    What would you like LIFELOG to remember?
                  </h1>
                  <p className="text-sm text-ink-secondary">
                    Add your first memory (optional) — saved directly to your real timeline.
                  </p>
                </div>

                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleFirstMemoryPhoto}
                  className="hidden"
                />

                {captureMode === 'choose' ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setCaptureMode('text');
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left hover:border-line-strong hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      <PenLine className="size-4 text-ink shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-medium text-ink">Write something</p>
                        <p className="text-xs text-ink-muted">
                          Record a thought, moment, or intention
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left hover:border-line-strong hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      <ImagePlus className="size-4 text-ink shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-medium text-ink">Add a photo</p>
                        <p className="text-xs text-ink-muted">
                          Upload privately to your Memory Vault
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleStartFirstMemoryVoice()}
                      className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 text-left hover:border-line-strong hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      <Mic className="size-4 text-ink shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-medium text-ink">Record a voice note</p>
                        <p className="text-xs text-ink-muted">
                          Save original audio directly to your timeline
                        </p>
                      </div>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        First Memory · {captureMode}
                      </span>
                      <button
                        type="button"
                        disabled={isRecording || busy}
                        onClick={() => {
                          setCaptureMode('choose');
                          setMemoryAttachments([]);
                        }}
                        className="text-xs text-ink-muted hover:text-ink cursor-pointer"
                      >
                        Change method
                      </button>
                    </div>

                    {isRecording && (
                      <div className="flex items-center justify-between rounded-lg border border-line-strong bg-canvas px-3 py-2.5">
                        <span className="font-mono text-xs text-ink">
                          Recording · {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                          {String(recordingSeconds % 60).padStart(2, '0')}
                        </span>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={handleStopFirstMemoryVoice}
                        >
                          <Square className="size-3" aria-hidden="true" />
                          Stop
                        </Button>
                      </div>
                    )}

                    {memoryAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center gap-3 rounded-lg border border-line bg-canvas p-2.5"
                      >
                        {att.kind === 'image' ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={att.previewUrl}
                            alt={att.fileName}
                            className="size-12 rounded object-cover border border-line"
                          />
                        ) : (
                          <audio controls src={att.previewUrl} className="h-8 max-w-[210px]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-ink">{att.fileName}</p>
                          <p className="font-mono text-[10px] text-ink-muted">
                            {(att.sizeBytes / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${att.fileName}`}
                          onClick={() => setMemoryAttachments([])}
                          className="p-1 text-ink-muted hover:text-ink cursor-pointer"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}

                    <div className="space-y-1.5">
                      <Label htmlFor="first-memory-title">Title</Label>
                      <Input
                        id="first-memory-title"
                        placeholder="e.g. Starting my personal timeline"
                        value={memoryTitle}
                        onChange={(e) => setMemoryTitle(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="first-memory-note">Note (optional)</Label>
                      <textarea
                        id="first-memory-note"
                        rows={3}
                        placeholder="Write anything worth remembering..."
                        value={memoryContent}
                        onChange={(e) => setMemoryContent(e.target.value)}
                        className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted hover:border-line-strong"
                      />
                    </div>

                    <Button
                      type="button"
                      size="lg"
                      className="h-10 w-full rounded-lg font-medium"
                      disabled={busy || isRecording}
                      onClick={() => void handleSaveFirstMemory()}
                    >
                      {busy
                        ? memoryAttachments.length > 0
                          ? 'Uploading & saving...'
                          : 'Saving memory...'
                        : 'Save first memory & continue'}
                    </Button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isRecording || busy}
                    onClick={() => {
                      clearFeedback();
                      setStep(14);
                    }}
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isRecording || busy}
                    onClick={() => void handleAdvanceIntro('first_memory', 16, true)}
                  >
                    Skip for now
                  </Button>
                </div>
              </div>
            )}

            {/* ==================== SCREEN 16: ONBOARDING COMPLETE ==================== */}
            {step === 16 && (
              <div className="space-y-6 text-center">
                <div className="space-y-3">
                  <StepEmblem kind="complete" />
                  <h1 className="text-2xl font-bold tracking-tight text-ink">
                    Welcome to LIFELOG!
                  </h1>
                  <p className="text-sm text-ink-secondary">Your personal space is ready.</p>
                </div>

                <div className="divide-y divide-line rounded-xl border border-line bg-surface text-left text-xs">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-muted">Profile</span>
                    <span className="font-medium text-ink">{displayName || 'LIFELOG Member'}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-muted">Timezone</span>
                    <span className="font-mono text-ink">{timezone}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-muted">Appearance</span>
                    <span className="capitalize font-medium text-ink">{theme}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-ink-muted">Reminders</span>
                    <span className="font-medium text-ink">
                      {scheduledReminders ? 'Enabled' : 'Paused'}
                      {quietHoursEnabled ? ` · Quiet ${quietHoursStart}–${quietHoursEnd}` : ''}
                    </span>
                  </div>
                  {savedFirstMemoryTitle && (
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="text-ink-muted">First memory</span>
                      <span className="truncate font-medium text-ink flex items-center gap-1">
                        <Clock3 className="size-3 shrink-0" aria-hidden="true" />
                        {savedFirstMemoryTitle}
                      </span>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="h-11 w-full rounded-lg font-medium"
                  disabled={busy}
                  onClick={() => void handleCompleteOnboarding()}
                >
                  <span>{busy ? 'Opening LIFELOG...' : 'Enter LIFELOG'}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

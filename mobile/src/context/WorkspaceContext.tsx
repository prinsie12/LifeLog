import React from 'react';
import { AppState, Linking, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  cloudCompleteOnboarding,
  cloudCreateEntry,
  cloudCreateGoal,
  cloudCreateMilestone,
  cloudCreateReminder,
  cloudDeleteAccount,
  cloudDeleteAttachment,
  cloudDeleteEntry,
  cloudDeleteGoal,
  cloudDeleteMilestone,
  cloudDeleteReminder,
  cloudMarkNotificationsRead,
  cloudSaveDailyReflection,
  cloudSaveOnboardingProgress,
  cloudUpdateEntry,
  cloudUpdateGoal,
  cloudUpdateMilestone,
  cloudUpdateProfile,
  cloudUpdateReminder,
  cloudUpdateSettings,
  cloudUpdateSuggestion,
  cloudUploadAvatar,
  cloudUploadCustomAlertSound,
  ensureUuid,
  fetchMobileCloudWorkspace,
  makeUuid,
  subscribeMobileWorkspaceRealtime,
} from '../lib/cloud-sync';
import {
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
  stopMobilePulseAlertSound,
  type PulseAlertSoundId,
} from '../lib/alert-sounds';
import {
  adjustForQuietHours,
  buildRecurrenceRule,
  calculateNextOccurrence,
  getDateKey,
} from '../lib/dates';
import { triggerLightHaptic } from '../lib/haptics';
import {
  cancelDeviceReminder,
  configureLocalNotifications,
  scheduleDeviceReminder,
} from '../lib/notifications';
import {
  buildSampleMobileWorkspace,
  createInitialMobileState,
  MOBILE_STORAGE_KEY,
} from '../lib/sample-data';
import { isMobileSupabaseConfigured, mobileSupabase } from '../lib/supabase';
import { DARK_PALETTE, LIGHT_PALETTE, type LifelogPalette } from '../theme/tokens';
import type {
  ActivePixelAlert,
  DailyReflectionItem,
  EntryAttachmentItem,
  MilestoneItem,
  MobileWorkspaceState,
  NotificationItem,
  RecurrenceFrequency,
  ReminderDeliveryLogItem,
  ReminderItem,
  ThemePreference,
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
} from '../types/domain';

export type MainTabKey = 'home' | 'timeline' | 'pulse' | 'vault' | 'calendar' | 'insights' | 'settings';

interface CreateEntryInput {
  type: TimelineEntryType;
  title: string;
  content: string;
  startAt: string;
  isDraft?: boolean;
  collection?: string | null;
  tags?: string[];
  attachments?: Omit<EntryAttachmentItem, 'entryId'>[];
  linkedReminderAt?: string | null;
}

interface WorkspaceContextValue {
  ready: boolean;
  cloudEnabled: boolean;
  syncing: boolean;
  state: MobileWorkspaceState;
  palette: LifelogPalette;
  activeTab: MainTabKey;
  setActiveTab: (tab: MainTabKey) => void;
  timelineJumpDateKey: string | null;
  jumpToTimelineDate: (dateKey: string) => void;
  clearTimelineJumpDate: () => void;
  quickCaptureOpen: boolean;
  quickCaptureDefaultType: TimelineEntryType;
  quickCaptureDefaultDateIso: string | null;
  openQuickCapture: (opts?: { type?: TimelineEntryType; dateIso?: string }) => void;
  closeQuickCapture: () => void;
  reflectionOpen: boolean;
  openReflection: () => void;
  closeReflection: () => void;
  selectedEntryId: string | null;
  openEntryDetail: (id: string) => void;
  closeEntryDetail: () => void;
  toastText: string | null;
  showToast: (text: string) => void;
  authSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  authSignUp: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ ok: boolean; needsVerification?: boolean; error?: string }>;
  authVerifyEmailOtp: (
    email: string,
    code: string
  ) => Promise<{ ok: boolean; error?: string }>;
  authCheckVerification: () => Promise<{
    verified: boolean;
    error?: string;
  }>;
  authResendVerification: (email: string) => Promise<{ ok: boolean; error?: string }>;
  authRequestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  authUpdatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  refreshCloudWorkspace: () => Promise<void>;
  deleteCloudAccount: (confirmation: string) => Promise<{ ok: boolean; error?: string }>;
  signInLocal: (email: string, displayName?: string, skipOnboarding?: boolean) => void;
  uploadOnboardingAvatar: (
    uri: string,
    mimeType?: string,
    fileName?: string
  ) => Promise<{ storagePath: string | null; previewUrl: string }>;
  saveOnboardingProgress: (input: {
    stepId: string;
    nextStep: number;
    skipped?: boolean;
    displayName?: string;
    avatarStoragePath?: string | null;
    avatarPreviewUrl?: string | null;
    timezone?: string;
    theme?: ThemePreference;
    inAppNotificationsEnabled?: boolean;
    aiEnabled?: boolean;
    quietHoursEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    notificationPermissionStatus?: MobileWorkspaceState['notificationPermissionStatus'];
  }) => Promise<void>;
  completeOnboarding: (input: {
    displayName: string;
    timezone: string;
    theme: ThemePreference;
    inAppNotificationsEnabled: boolean;
    aiEnabled?: boolean;
    quietHoursEnabled: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    avatarStoragePath?: string | null;
    notificationPermissionStatus?: MobileWorkspaceState['notificationPermissionStatus'];
  }) => void;
  signOutLocal: () => void;
  createEntry: (input: CreateEntryInput) => void;
  updateEntry: (
    id: string,
    patch: Partial<
      Pick<
        TimelineEntryItem,
        'title' | 'content' | 'type' | 'status' | 'startAt' | 'collection' | 'tags' | 'isDraft'
      >
    >
  ) => void;
  publishDraftEntry: (id: string) => void;
  removeAttachmentFromEntry: (entryId: string, attachmentId: string) => void;
  toggleEntryComplete: (id: string) => void;
  rescheduleEntry: (id: string, newStartAt: string) => void;
  archiveEntry: (id: string) => void;
  restoreEntry: (id: string) => void;
  deleteEntry: (id: string) => void;
  hideFromOnThisDay: (id: string) => void;
  unhideFromOnThisDay: (id: string) => void;
  saveDailyReflection: (input: {
    highlight: string;
    gratitude: string;
    tomorrowFocus: string;
    moodScore: number | null;
  }) => void;
  createReminder: (input: {
    title: string;
    description: string;
    scheduledAt: string;
    recurrence: RecurrenceFrequency;
    customIntervalDays?: number;
    entryId?: string | null;
    alertSound?: PulseAlertSoundId;
    alertRepeatCount?: number;
    alertDurationSeconds?: number;
  }) => void;
  updateReminder: (
    id: string,
    patch: {
      title?: string;
      description?: string;
      scheduledAt?: string;
      recurrence?: RecurrenceFrequency;
      customIntervalDays?: number;
      entryId?: string | null;
      alertSound?: PulseAlertSoundId;
      alertRepeatCount?: number;
      alertDurationSeconds?: number;
    }
  ) => void;
  activePixelAlert: ActivePixelAlert | null;
  previewPixelAlert: (opts?: {
    title?: string;
    body?: string;
    alertSound?: PulseAlertSoundId;
    alertRepeatCount?: number;
    alertDurationSeconds?: number;
  }) => void;
  dismissPixelAlert: () => void;
  uploadCustomAlertSound: (
    uri: string,
    mimeType?: string,
    fileName?: string
  ) => Promise<{ storagePath: string; signedUrl: string }>;
  snoozeReminder: (id: string, minutes: number) => void;
  completeReminder: (id: string, alsoCompleteActivity?: boolean) => void;
  dismissReminder: (id: string) => void;
  deleteReminder: (id: string) => void;
  approveSuggestion: (id: string) => void;
  dismissSuggestion: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  createGoal: (title: string, description: string, targetDate: string | null) => void;
  updateGoal: (
    id: string,
    patch: Partial<Pick<MobileWorkspaceState['goals'][number], 'title' | 'description' | 'targetDate'>>
  ) => void;
  updateGoalProgress: (id: string, progress: number) => void;
  deleteGoal: (id: string) => void;
  createMilestone: (input: {
    title: string;
    goalId: string | null;
    targetDate: string | null;
  }) => void;
  updateMilestone: (
    id: string,
    patch: Partial<Pick<MilestoneItem, 'title' | 'goalId' | 'targetDate' | 'status'>>
  ) => void;
  toggleMilestoneAchieved: (id: string) => void;
  deleteMilestone: (id: string) => void;
  updateProfile: (patch: Partial<MobileWorkspaceState['profile']>) => void;
  updateSettings: (patch: Partial<MobileWorkspaceState['settings']>) => void;
  loadSampleData: () => void;
  clearWorkspace: () => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [ready, setReady] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [state, setState] = React.useState<MobileWorkspaceState>(createInitialMobileState);
  const [activeTab, setActiveTab] = React.useState<MainTabKey>('home');
  const [timelineJumpDateKey, setTimelineJumpDateKey] = React.useState<string | null>(null);
  const [quickCaptureOpen, setQuickCaptureOpen] = React.useState(false);
  const [quickCaptureDefaultType, setQuickCaptureDefaultType] =
    React.useState<TimelineEntryType>('memory');
  const [quickCaptureDefaultDateIso, setQuickCaptureDefaultDateIso] = React.useState<string | null>(
    null
  );
  const [reflectionOpen, setReflectionOpen] = React.useState(false);
  const [selectedEntryId, setSelectedEntryId] = React.useState<string | null>(null);
  const [activePixelAlert, setActivePixelAlert] = React.useState<ActivePixelAlert | null>(null);
  const seenAlertKeysRef = React.useRef<Set<string>>(new Set());
  const mountedAtRef = React.useRef<number>(Date.now());
  const [toastText, setToastText] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const stateRef = React.useRef(state);
  stateRef.current = state;

  const cloudEnabled = isMobileSupabaseConfigured && Boolean(mobileSupabase);

  const showToast = React.useCallback((text: string) => {
    setToastText(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastText(null), 3200);
  }, []);

  React.useEffect(() => {
    configureLocalNotifications();
  }, []);

  const dismissPixelAlert = React.useCallback(() => {
    stopMobilePulseAlertSound();
    setActivePixelAlert(null);
  }, []);

  const previewPixelAlert = React.useCallback(
    (opts?: {
      title?: string;
      body?: string;
      alertSound?: PulseAlertSoundId;
      alertRepeatCount?: number;
      alertDurationSeconds?: number;
    }) => {
      const settings = stateRef.current.settings;
      const chosenSound = normalizePulseAlertSound(
        opts?.alertSound ?? settings.defaultAlertSound
      );
      setActivePixelAlert({
        id: `preview-${Date.now()}`,
        reminderId: null,
        notificationId: null,
        title: opts?.title ?? 'Review evening priorities',
        body:
          opts?.body ??
          'This is how your LIFE PULSE pixel alert looks and sounds when a reminder is due.',
        scheduledAt: new Date().toISOString(),
        alertSound: chosenSound,
        customSoundUrl: settings.customSoundUrl,
        alertRepeatCount: normalizeAlertRepeatCount(
          opts?.alertRepeatCount ?? settings.alertRepeatCount
        ),
        alertDurationSeconds: normalizeAlertDurationSeconds(
          opts?.alertDurationSeconds ?? settings.alertDurationSeconds
        ),
        isPreview: true,
      });
    },
    []
  );

  const uploadCustomAlertSound = React.useCallback(
    async (uri: string, mimeType = 'audio/mp4', fileName = 'custom-alert.m4a') => {
      if (cloudEnabled && stateRef.current.signedIn) {
        const uploaded = await cloudUploadCustomAlertSound(uri, mimeType, fileName);
        const merged = {
          ...stateRef.current.settings,
          defaultAlertSound: 'custom' as PulseAlertSoundId,
          customSoundPath: uploaded.storagePath,
          customSoundUrl: uploaded.signedUrl,
        };
        setState((prev) => ({ ...prev, settings: merged }));
        await cloudUpdateSettings(merged);
        showToast('Custom alert sound saved.');
        return uploaded;
      }
      const merged = {
        ...stateRef.current.settings,
        defaultAlertSound: 'custom' as PulseAlertSoundId,
        customSoundPath: uri,
        customSoundUrl: uri,
      };
      setState((prev) => ({ ...prev, settings: merged }));
      showToast('Custom alert sound saved locally.');
      return { storagePath: uri, signedUrl: uri };
    },
    [cloudEnabled, showToast]
  );

  // Foreground Realtime + Due-Reminder Watcher for Animated Pixel-Matrix Alert Pop-Up
  React.useEffect(() => {
    if (!state.signedIn || !state.onboardingCompleted) return;
    if (!state.settings.inAppNotificationsEnabled || !state.settings.pixelAlertsEnabled) return;

    const checkAndTriggerAlerts = () => {
      const current = stateRef.current;
      const now = new Date();
      const { deferred } = adjustForQuietHours(
        now,
        current.settings.quietHoursEnabled,
        current.settings.quietHoursStart,
        current.settings.quietHoursEnd
      );
      if (deferred) return;

      // 1. Check newly arrived unread reminder notifications from Supabase Realtime / cloud worker
      for (const notif of current.notifications) {
        if (notif.readAt || notif.dismissedAt || !notif.reminderId) continue;
        if (notif.title.startsWith('Scheduled:')) continue;
        const createdMs = new Date(notif.createdAt).getTime();
        if (Number.isNaN(createdMs) || createdMs < mountedAtRef.current - 5_000) continue;

        const key = `notif:${notif.id}`;
        if (seenAlertKeysRef.current.has(key)) continue;
        seenAlertKeysRef.current.add(key);

        const rem = current.reminders.find((r) => r.id === notif.reminderId);
        const soundId = normalizePulseAlertSound(
          rem?.alertSound ?? current.settings.defaultAlertSound
        );
        setActivePixelAlert({
          id: key,
          reminderId: notif.reminderId,
          notificationId: notif.id,
          title: rem?.title ?? notif.title,
          body: notif.body || rem?.description || 'LIFE PULSE reminder is due now.',
          scheduledAt: notif.createdAt,
          alertSound: soundId,
          customSoundUrl: current.settings.customSoundUrl,
          alertRepeatCount: normalizeAlertRepeatCount(
            rem?.alertRepeatCount ?? current.settings.alertRepeatCount
          ),
          alertDurationSeconds: normalizeAlertDurationSeconds(
            rem?.alertDurationSeconds ?? current.settings.alertDurationSeconds
          ),
        });
        return;
      }

      // 2. Check active scheduled/snoozed reminders crossing due time while app is foregrounded
      const nowMs = now.getTime();
      for (const rem of current.reminders) {
        if (rem.status !== 'scheduled' && rem.status !== 'snoozed') continue;
        const dueIso = rem.nextExecutionAt ?? rem.scheduledAt;
        const dueMs = new Date(dueIso).getTime();
        if (Number.isNaN(dueMs)) continue;
        // Fire only for reminders that just came due within the last 2 minutes
        if (dueMs <= nowMs && dueMs >= Math.max(mountedAtRef.current - 5_000, nowMs - 120_000)) {
          const key = `due:${rem.id}:${dueIso}`;
          if (seenAlertKeysRef.current.has(key)) continue;
          seenAlertKeysRef.current.add(key);

          const soundId = normalizePulseAlertSound(
            rem.alertSound ?? current.settings.defaultAlertSound
          );
          setActivePixelAlert({
            id: key,
            reminderId: rem.id,
            notificationId: null,
            title: rem.title,
            body: rem.description || 'Scheduled LIFE PULSE reminder.',
            scheduledAt: dueIso,
            alertSound: soundId,
            customSoundUrl: current.settings.customSoundUrl,
            alertRepeatCount: normalizeAlertRepeatCount(
              rem.alertRepeatCount ?? current.settings.alertRepeatCount
            ),
            alertDurationSeconds: normalizeAlertDurationSeconds(
              rem.alertDurationSeconds ?? current.settings.alertDurationSeconds
            ),
          });
          return;
        }
      }
    };

    checkAndTriggerAlerts();
    const interval = setInterval(checkAndTriggerAlerts, 5_000);
    return () => clearInterval(interval);
  }, [
    state.signedIn,
    state.onboardingCompleted,
    state.notifications,
    state.reminders,
    state.settings.inAppNotificationsEnabled,
    state.settings.pixelAlertsEnabled,
    state.settings.quietHoursEnabled,
    state.settings.quietHoursStart,
    state.settings.quietHoursEnd,
  ]);

  const hydrateFromCloud = React.useCallback(async () => {
    if (!mobileSupabase) return;
    setSyncing(true);
    try {
      const cloudWorkspace = await fetchMobileCloudWorkspace();
      setState(cloudWorkspace);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to sync with Supabase.');
    } finally {
      setSyncing(false);
    }
  }, [showToast]);

  // Initialize from live Supabase session when configured, or AsyncStorage in local preview
  React.useEffect(() => {
    let active = true;

    if (cloudEnabled && mobileSupabase) {
      mobileSupabase.auth
        .getSession()
        .then(async ({ data }) => {
          if (!active) return;
          if (data.session) {
            try {
              const cloudData = await fetchMobileCloudWorkspace();
              if (active) setState(cloudData);
            } catch {
              if (active) setState(createInitialMobileState());
            }
          } else {
            setState(createInitialMobileState());
          }
        })
        .finally(() => {
          if (active) setReady(true);
        });

      const { data: authListener } = mobileSupabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === 'SIGNED_OUT' || !session) {
          setState(createInitialMobileState());
          setSelectedEntryId(null);
        } else if (event === 'SIGNED_IN') {
          void hydrateFromCloud();
        }
      });

      const handleAuthDeepLink = async (rawUrl: string | null) => {
        if (!rawUrl || !mobileSupabase) return;
        const hashPart = rawUrl.includes('#') ? rawUrl.split('#')[1] ?? '' : '';
        const queryPart = rawUrl.includes('?')
          ? (rawUrl.split('?')[1] ?? '').split('#')[0] ?? ''
          : '';
        const hashParams = new URLSearchParams(hashPart);
        const queryParams = new URLSearchParams(queryPart);

        const accessToken = hashParams.get('access_token') ?? queryParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token') ?? queryParams.get('refresh_token');
        const code = queryParams.get('code');

        if (accessToken && refreshToken) {
          const { error } = await mobileSupabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (!error && active) {
            await hydrateFromCloud();
            showToast('Email verified — signed in.');
          }
        } else if (code) {
          const { error } = await mobileSupabase.auth.exchangeCodeForSession(code);
          if (!error && active) {
            await hydrateFromCloud();
            showToast('Email verified — signed in.');
          }
        }
      };

      void Linking.getInitialURL().then((url) => {
        void handleAuthDeepLink(url);
      });
      const linkingSub = Linking.addEventListener('url', ({ url }) => {
        void handleAuthDeepLink(url);
      });

      return () => {
        active = false;
        linkingSub.remove();
        authListener.subscription.unsubscribe();
      };
    }

    AsyncStorage.getItem(MOBILE_STORAGE_KEY)
      .then((raw) => {
        if (!active) return;
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<MobileWorkspaceState>;
          if (parsed && parsed.version === 1 && Array.isArray(parsed.entries)) {
            setState((prev) => ({
              ...prev,
              ...parsed,
              profile: { ...prev.profile, ...parsed.profile },
              settings: { ...prev.settings, ...parsed.settings },
            }));
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [cloudEnabled, hydrateFromCloud]);

  // Persist to AsyncStorage ONLY in offline local preview mode
  React.useEffect(() => {
    if (!ready || cloudEnabled) return;
    AsyncStorage.setItem(MOBILE_STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [ready, cloudEnabled, state]);

  // Live Phone <-> Web sync via Supabase Realtime + foreground resume catch-up
  React.useEffect(() => {
    if (!cloudEnabled || !state.signedIn) return;
    let active = true;
    let inFlight = false;
    let pendingRefresh = false;
    let cleanupRealtime: (() => void) | null = null;

    const silentRefresh = async () => {
      if (inFlight) {
        pendingRefresh = true;
        return;
      }
      inFlight = true;
      try {
        const previousReminders = stateRef.current.reminders;
        const latest = await fetchMobileCloudWorkspace();
        if (!active) return;

        // Reconcile stale local Expo notifications when reminders are completed,
        // dismissed, cancelled, or deleted remotely (e.g. by lifelog-pulse or Web).
        const latestById = new Map(latest.reminders.map((r) => [r.id, r]));
        for (const prev of previousReminders) {
          if (!prev.deviceNotificationId) continue;
          const updated = latestById.get(prev.id);
          const remotelyClosed =
            !updated ||
            updated.status === 'completed' ||
            updated.status === 'dismissed' ||
            updated.status === 'cancelled';
          const remotelyRescheduled =
            updated && updated.nextExecutionAt !== prev.nextExecutionAt;
          if (remotelyClosed || remotelyRescheduled) {
            void cancelDeviceReminder(prev.deviceNotificationId);
          }
        }

        setState(latest);
      } catch {
        // Silent background sync retry happens on next event or foreground resume
      } finally {
        inFlight = false;
        if (active && pendingRefresh) {
          pendingRefresh = false;
          void silentRefresh();
        }
      }
    };

    void subscribeMobileWorkspaceRealtime(() => {
      if (active) void silentRefresh();
    })
      .then((cleanup) => {
        if (!active) {
          cleanup();
          return;
        }
        cleanupRealtime = cleanup;
      })
      .catch(() => {});

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && active) {
        void silentRefresh();
      }
    });

    return () => {
      active = false;
      appStateSub.remove();
      if (cleanupRealtime) cleanupRealtime();
    };
  }, [cloudEnabled, state.signedIn]);

  const mutateWithRollback = React.useCallback(
    (
      updater: (prev: MobileWorkspaceState) => MobileWorkspaceState,
      cloudOp?: () => Promise<void>
    ) => {
      const previous = stateRef.current;
      setState(updater);
      if (cloudEnabled && previous.signedIn && cloudOp) {
        void cloudOp().catch((err) => {
          setState(previous);
          showToast(err instanceof Error ? err.message : 'Sync failed — change reverted.');
        });
      }
    },
    [cloudEnabled, showToast]
  );

  const resolvedTheme: 'light' | 'dark' =
    state.settings.theme === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : state.settings.theme;

  const palette = resolvedTheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

  const authSignIn = React.useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!mobileSupabase) {
        return { ok: false, error: 'Supabase is not configured on this build.' };
      }
      const { error } = await mobileSupabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      await hydrateFromCloud();
      return { ok: true };
    },
    [hydrateFromCloud]
  );

  const authSignUp = React.useCallback(
    async (
      email: string,
      password: string,
      displayName?: string
    ): Promise<{ ok: boolean; needsVerification?: boolean; error?: string }> => {
      if (!mobileSupabase) {
        return { ok: false, error: 'Supabase is not configured on this build.' };
      }
      const cleanedEmail = email.trim().toLowerCase();
      const emailRedirectTo = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL?.trim() || undefined;
      const { data, error } = await mobileSupabase.auth.signUp({
        email: cleanedEmail,
        password,
        options: {
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
          data: {
            display_name: displayName?.trim() || cleanedEmail.split('@')[0] || 'LIFELOG Member',
          },
        },
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      if (!data.session) {
        return { ok: true, needsVerification: true };
      }
      await hydrateFromCloud();
      return { ok: true, needsVerification: false };
    },
    [hydrateFromCloud]
  );

  const authVerifyEmailOtp = React.useCallback(
    async (email: string, code: string): Promise<{ ok: boolean; error?: string }> => {
      if (!mobileSupabase) {
        return { ok: false, error: 'Supabase is not configured on this build.' };
      }
      const { error } = await mobileSupabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: 'signup',
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      await hydrateFromCloud();
      showToast('Email verified — welcome to LIFELOG.');
      return { ok: true };
    },
    [hydrateFromCloud, showToast]
  );

  const authCheckVerification = React.useCallback(async (): Promise<{
    verified: boolean;
    error?: string;
  }> => {
    if (!mobileSupabase) {
      return { verified: false, error: 'Supabase is not configured on this build.' };
    }
    const { data, error } = await mobileSupabase.auth.getUser();
    if (error || !data.user) {
      return {
        verified: false,
        error:
          'Not signed in yet. Open the verification link in your inbox (or enter your 6-digit code), then sign in.',
      };
    }
    if (!data.user.email_confirmed_at) {
      return {
        verified: false,
        error: 'Email is not verified yet. Open the link in your inbox and check again.',
      };
    }
    await hydrateFromCloud();
    return { verified: true };
  }, [hydrateFromCloud]);

  const authResendVerification = React.useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!mobileSupabase) {
        return { ok: false, error: 'Supabase is not configured on this build.' };
      }
      const emailRedirectTo = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL?.trim() || undefined;
      const { error } = await mobileSupabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: emailRedirectTo ? { emailRedirectTo } : undefined,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      showToast('Fresh verification email sent.');
      return { ok: true };
    },
    [showToast]
  );

  const authRequestPasswordReset = React.useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!mobileSupabase) {
        return { ok: false, error: 'Supabase is not configured on this build.' };
      }
      const cleaned = email.trim().toLowerCase();
      if (!cleaned || !cleaned.includes('@')) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      const apiBase = process.env.EXPO_PUBLIC_API_URL?.trim();
      const redirectTo = apiBase ? `${apiBase.replace(/\/+$/, '')}/reset-password` : undefined;
      const { error } = await mobileSupabase.auth.resetPasswordForEmail(
        cleaned,
        redirectTo ? { redirectTo } : undefined
      );
      if (error) return { ok: false, error: error.message };
      showToast('Password recovery email sent.');
      return { ok: true };
    },
    [showToast]
  );

  const authUpdatePassword = React.useCallback(
    async (newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (!mobileSupabase) {
        return { ok: false, error: 'Supabase is not configured on this build.' };
      }
      if (newPassword.length < 10) {
        return { ok: false, error: 'New password must be at least 10 characters.' };
      }
      const { error } = await mobileSupabase.auth.updateUser({ password: newPassword });
      if (error) return { ok: false, error: error.message };
      showToast('Password updated.');
      return { ok: true };
    },
    [showToast]
  );

  const refreshCloudWorkspace = React.useCallback(async () => {
    if (!cloudEnabled) return;
    await hydrateFromCloud();
    showToast('Synced with Supabase.');
  }, [cloudEnabled, hydrateFromCloud, showToast]);

  const deleteCloudAccount = React.useCallback(
    async (confirmation: string): Promise<{ ok: boolean; error?: string }> => {
      if (!cloudEnabled || !mobileSupabase) {
        return { ok: false, error: 'Cloud account deletion requires Supabase connection.' };
      }
      if (confirmation.trim() !== 'DELETE') {
        return { ok: false, error: 'Type DELETE to confirm permanent account deletion.' };
      }
      try {
        await cloudDeleteAccount('DELETE');
        await mobileSupabase.auth.signOut().catch(() => {});
        setState(createInitialMobileState());
        setSelectedEntryId(null);
        showToast('Account permanently deleted.');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to delete account right now.',
        };
      }
    },
    [cloudEnabled, showToast]
  );

  const signInLocal = React.useCallback(
    (email: string, displayName?: string, skipOnboarding = false) => {
      const cleanedEmail = email.trim().toLowerCase();
      const derivedName =
        displayName?.trim() || cleanedEmail.split('@')[0]?.trim() || 'LIFELOG Member';
      setState((prev) => ({
        ...prev,
        signedIn: true,
        onboardingCompleted: skipOnboarding ? true : prev.onboardingCompleted,
        profile: {
          ...prev.profile,
          email: cleanedEmail || prev.profile.email || 'local@lifelog.app',
          displayName: derivedName.slice(0, 120),
        },
      }));
    },
    []
  );

  const uploadOnboardingAvatar = React.useCallback(
    async (
      uri: string,
      mimeType = 'image/jpeg',
      fileName = 'avatar.jpg'
    ): Promise<{ storagePath: string | null; previewUrl: string }> => {
      if (!cloudEnabled) {
        setState((prev) => ({
          ...prev,
          profile: { ...prev.profile, avatarPreviewUrl: uri },
        }));
        return { storagePath: null, previewUrl: uri };
      }
      const res = await cloudUploadAvatar(uri, mimeType, fileName);
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          avatarStoragePath: res.storagePath,
          avatarPreviewUrl: res.signedUrl,
        },
      }));
      return { storagePath: res.storagePath, previewUrl: res.signedUrl };
    },
    [cloudEnabled]
  );

  const saveOnboardingProgress = React.useCallback(
    async (input: {
      stepId: string;
      nextStep: number;
      skipped?: boolean;
      displayName?: string;
      avatarStoragePath?: string | null;
      avatarPreviewUrl?: string | null;
      timezone?: string;
      theme?: ThemePreference;
      inAppNotificationsEnabled?: boolean;
      aiEnabled?: boolean;
      quietHoursEnabled?: boolean;
      quietHoursStart?: string;
      quietHoursEnd?: string;
      notificationPermissionStatus?: MobileWorkspaceState['notificationPermissionStatus'];
    }) => {
      const nowIso = new Date().toISOString();
      const prevOnb = stateRef.current.onboardingState ?? {
        status: 'not_started' as const,
        currentStep: 8,
        completedSteps: [] as string[],
        skippedSteps: [] as string[],
        updatedAt: null,
        completedAt: null,
      };
      const completedSteps = input.skipped
        ? prevOnb.completedSteps.filter((id) => id !== input.stepId)
        : Array.from(new Set([...prevOnb.completedSteps, input.stepId]));
      const skippedSteps = input.skipped
        ? Array.from(new Set([...prevOnb.skippedSteps, input.stepId]))
        : prevOnb.skippedSteps.filter((id) => id !== input.stepId);

      const nextOnb = {
        status: 'in_progress' as const,
        currentStep: Math.max(8, Math.min(16, input.nextStep)),
        completedSteps,
        skippedSteps,
        updatedAt: nowIso,
        completedAt: prevOnb.completedAt,
      };

      setState((prev) => ({
        ...prev,
        onboardingState: nextOnb,
        notificationPermissionStatus:
          input.notificationPermissionStatus ?? prev.notificationPermissionStatus,
        profile: {
          ...prev.profile,
          displayName:
            input.displayName !== undefined
              ? input.displayName.trim() || prev.profile.displayName
              : prev.profile.displayName,
          timezone: input.timezone ?? prev.profile.timezone,
          avatarStoragePath:
            input.avatarStoragePath !== undefined
              ? input.avatarStoragePath
              : prev.profile.avatarStoragePath,
          avatarPreviewUrl:
            input.avatarPreviewUrl !== undefined
              ? input.avatarPreviewUrl
              : prev.profile.avatarPreviewUrl,
        },
        settings: {
          ...prev.settings,
          theme: input.theme ?? prev.settings.theme,
          inAppNotificationsEnabled:
            input.inAppNotificationsEnabled ?? prev.settings.inAppNotificationsEnabled,
          aiEnabled: input.aiEnabled ?? prev.settings.aiEnabled,
          quietHoursEnabled: input.quietHoursEnabled ?? prev.settings.quietHoursEnabled,
          quietHoursStart: input.quietHoursStart ?? prev.settings.quietHoursStart,
          quietHoursEnd: input.quietHoursEnd ?? prev.settings.quietHoursEnd,
        },
      }));

      if (cloudEnabled && stateRef.current.signedIn) {
        await cloudSaveOnboardingProgress({
          onboardingState: nextOnb,
          notificationPermissionStatus: input.notificationPermissionStatus,
          displayName: input.displayName,
          avatarStoragePath: input.avatarStoragePath,
          timezone: input.timezone,
          theme: input.theme,
          inAppNotificationsEnabled: input.inAppNotificationsEnabled,
          aiEnabled: input.aiEnabled,
          quietHoursEnabled: input.quietHoursEnabled,
          quietHoursStart: input.quietHoursStart,
          quietHoursEnd: input.quietHoursEnd,
        });
      }
    },
    [cloudEnabled]
  );

  const completeOnboarding = React.useCallback(
    (input: {
      displayName: string;
      timezone: string;
      theme: ThemePreference;
      inAppNotificationsEnabled: boolean;
      aiEnabled?: boolean;
      quietHoursEnabled: boolean;
      quietHoursStart?: string;
      quietHoursEnd?: string;
      avatarStoragePath?: string | null;
      notificationPermissionStatus?: MobileWorkspaceState['notificationPermissionStatus'];
    }) => {
      const currentSettings = stateRef.current.settings;
      const start = input.quietHoursStart ?? currentSettings.quietHoursStart;
      const end = input.quietHoursEnd ?? currentSettings.quietHoursEnd;
      const aiEnabled = input.aiEnabled ?? currentSettings.aiEnabled;
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          signedIn: true,
          onboardingCompleted: true,
          onboardingState: {
            ...(prev.onboardingState ?? {
              completedSteps: [],
              skippedSteps: [],
            }),
            status: 'completed',
            currentStep: 16,
            updatedAt: nowIso,
            completedAt: nowIso,
          },
          notificationPermissionStatus:
            input.notificationPermissionStatus ?? prev.notificationPermissionStatus,
          profile: {
            ...prev.profile,
            displayName: input.displayName.trim() || prev.profile.displayName,
            timezone: input.timezone,
            avatarStoragePath:
              input.avatarStoragePath !== undefined
                ? input.avatarStoragePath
                : prev.profile.avatarStoragePath,
          },
          settings: {
            ...prev.settings,
            theme: input.theme,
            aiEnabled,
            inAppNotificationsEnabled: input.inAppNotificationsEnabled,
            quietHoursEnabled: input.quietHoursEnabled,
            quietHoursStart: start,
            quietHoursEnd: end,
          },
        }),
        () =>
          cloudCompleteOnboarding({
            displayName: input.displayName.trim() || stateRef.current.profile.displayName,
            timezone: input.timezone,
            theme: input.theme,
            inAppNotificationsEnabled: input.inAppNotificationsEnabled,
            aiEnabled,
            quietHoursEnabled: input.quietHoursEnabled,
            quietHoursStart: start,
            quietHoursEnd: end,
            avatarStoragePath: input.avatarStoragePath,
            onboardingState: stateRef.current.onboardingState,
            notificationPermissionStatus: input.notificationPermissionStatus,
          })
      );
      showToast('Welcome to LIFELOG.');
    },
    [mutateWithRollback, showToast]
  );

  const signOutLocal = React.useCallback(() => {
    if (cloudEnabled && mobileSupabase) {
      void mobileSupabase.auth.signOut().then(() => {
        setState(createInitialMobileState());
        setSelectedEntryId(null);
        showToast('Signed out.');
      });
      return;
    }
    setState((prev) => ({ ...prev, signedIn: false }));
  }, [cloudEnabled, showToast]);

  const createEntry = React.useCallback(
    (input: CreateEntryInput) => {
      const nowIso = new Date().toISOString();
      const id = makeUuid();
      const attachments: EntryAttachmentItem[] = (input.attachments ?? []).map((att) => ({
        ...att,
        id: ensureUuid(att.id),
        entryId: id,
      }));
      const newEntry: TimelineEntryItem = {
        id,
        type: input.type,
        title: input.title.trim(),
        content: input.content.trim(),
        status: input.type === 'memory' || input.type === 'reflection' ? 'completed' : 'planned',
        startAt: input.startAt,
        endAt: null,
        timezone: stateRef.current.profile.timezone,
        isAllDay: false,
        isDraft: input.isDraft ?? false,
        hiddenFromOnThisDay: false,
        collection: input.collection?.trim() || null,
        tags: Array.from(
          new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean))
        ),
        attachments,
        archivedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const linkedReminder: ReminderItem | null = input.linkedReminderAt
        ? {
            id: makeUuid(),
            entryId: id,
            title: newEntry.title,
            description: newEntry.content.slice(0, 180),
            scheduledAt: input.linkedReminderAt,
            timezone: stateRef.current.profile.timezone,
            recurrenceRule: null,
            status: 'scheduled',
            source: 'user',
            snoozedUntil: null,
            nextExecutionAt: input.linkedReminderAt,
            deviceNotificationId: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          }
        : null;

      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: [newEntry, ...prev.entries],
          reminders: linkedReminder ? [linkedReminder, ...prev.reminders] : prev.reminders,
        }),
        async () => {
          const signedMap = await cloudCreateEntry(newEntry, linkedReminder);
          if (signedMap.size > 0) {
            setState((prev) => ({
              ...prev,
              entries: prev.entries.map((e) =>
                e.id === id
                  ? {
                      ...e,
                      attachments: e.attachments.map((a) => ({
                        ...a,
                        uri: signedMap.get(a.id) ?? a.uri,
                      })),
                    }
                  : e
              ),
            }));
          }
        }
      );

      if (linkedReminder) {
        const settings = stateRef.current.settings;
        void scheduleDeviceReminder({
          title: newEntry.title,
          body: newEntry.content.slice(0, 140),
          scheduledAtIso: linkedReminder.scheduledAt,
          enabled: settings.inAppNotificationsEnabled,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
        }).then((res) => {
          if (!res.notificationId) return;
          setState((prev) => ({
            ...prev,
            reminders: prev.reminders.map((r) =>
              r.id === linkedReminder.id ? { ...r, deviceNotificationId: res.notificationId } : r
            ),
          }));
        });
      }

      showToast(newEntry.isDraft ? 'Saved draft.' : 'Added to your timeline.');
    },
    [mutateWithRollback, showToast]
  );

  const updateEntry = React.useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          TimelineEntryItem,
          'title' | 'content' | 'type' | 'status' | 'startAt' | 'collection' | 'tags' | 'isDraft'
        >
      >
    ) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, ...patch, updatedAt: nowIso } : e
          ),
        }),
        () => cloudUpdateEntry(id, patch)
      );
      showToast('Entry updated.');
    },
    [mutateWithRollback, showToast]
  );

  const toggleEntryComplete = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      const target = stateRef.current.entries.find((e) => e.id === id);
      if (!target) return;
      const nextStatus: TimelineEntryStatus =
        target.status === 'completed' ? 'planned' : 'completed';
      triggerLightHaptic();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, status: nextStatus, updatedAt: nowIso } : e
          ),
        }),
        () => cloudUpdateEntry(id, { status: nextStatus })
      );
    },
    [mutateWithRollback]
  );

  const rescheduleEntry = React.useCallback(
    (id: string, newStartAt: string) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, startAt: newStartAt, updatedAt: nowIso } : e
          ),
        }),
        () => cloudUpdateEntry(id, { startAt: newStartAt })
      );
      showToast('Activity explicitly rescheduled.');
    },
    [mutateWithRollback, showToast]
  );

  const archiveEntry = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, status: 'archived', archivedAt: nowIso, updatedAt: nowIso } : e
          ),
        }),
        () => cloudUpdateEntry(id, { status: 'archived', archivedAt: nowIso })
      );
      showToast('Entry archived.');
    },
    [mutateWithRollback, showToast]
  );

  const restoreEntry = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      const existing = stateRef.current.entries.find((e) => e.id === id);
      const nextStatus: TimelineEntryStatus =
        existing && (existing.type === 'memory' || existing.type === 'reflection')
          ? 'completed'
          : 'planned';
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, status: nextStatus, archivedAt: null, updatedAt: nowIso } : e
          ),
        }),
        () => cloudUpdateEntry(id, { status: nextStatus, archivedAt: null })
      );
      showToast('Entry restored.');
    },
    [mutateWithRollback, showToast]
  );

  const deleteEntry = React.useCallback(
    (id: string) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.filter((e) => e.id !== id),
        }),
        () => cloudDeleteEntry(id)
      );
      setSelectedEntryId((curr) => (curr === id ? null : curr));
      showToast('Entry deleted.');
    },
    [mutateWithRollback, showToast]
  );

  const publishDraftEntry = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, isDraft: false, updatedAt: nowIso } : e
          ),
        }),
        () => cloudUpdateEntry(id, { isDraft: false })
      );
      showToast('Draft published.');
    },
    [mutateWithRollback, showToast]
  );

  const removeAttachmentFromEntry = React.useCallback(
    (entryId: string, attachmentId: string) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === entryId
              ? {
                  ...e,
                  attachments: e.attachments.filter((a) => a.id !== attachmentId),
                  updatedAt: nowIso,
                }
              : e
          ),
        }),
        () => cloudDeleteAttachment(attachmentId)
      );
      showToast('Attachment removed.');
    },
    [mutateWithRollback, showToast]
  );

  const hideFromOnThisDay = React.useCallback(
    (id: string) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, hiddenFromOnThisDay: true } : e
          ),
        }),
        () => cloudUpdateEntry(id, { hiddenFromOnThisDay: true })
      );
      showToast('Hidden from On This Day.');
    },
    [mutateWithRollback, showToast]
  );

  const unhideFromOnThisDay = React.useCallback(
    (id: string) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) =>
            e.id === id ? { ...e, hiddenFromOnThisDay: false } : e
          ),
        }),
        () => cloudUpdateEntry(id, { hiddenFromOnThisDay: false })
      );
      showToast('Restored to On This Day.');
    },
    [mutateWithRollback, showToast]
  );

  const saveDailyReflection = React.useCallback(
    (input: {
      highlight: string;
      gratitude: string;
      tomorrowFocus: string;
      moodScore: number | null;
    }) => {
      const structuredResponses: Array<{ prompt: string; answer: string }> = [
        { prompt: 'What stood out today?', answer: input.highlight.trim() },
        { prompt: 'Worth appreciating', answer: input.gratitude.trim() },
        { prompt: "Tomorrow's focus", answer: input.tomorrowFocus.trim() },
      ];

      const parts = structuredResponses
        .filter((r) => r.answer.length > 0)
        .map((r) => `${r.prompt}\n${r.answer}`);
      if (input.moodScore) parts.push(`Energy / Mood: ${input.moodScore}/5`);

      const now = new Date();
      const nowIso = now.toISOString();
      const tz = stateRef.current.profile.timezone || 'UTC';
      const reflectionDate = getDateKey(now, tz);
      const title = `Daily Reflection · ${reflectionDate}`;
      const content = parts.join('\n\n');

      const existingRef = (stateRef.current.dailyReflections ?? []).find(
        (r) => r.reflectionDate === reflectionDate
      );
      const existingEntry = existingRef?.entryId
        ? stateRef.current.entries.find((e) => e.id === existingRef.entryId)
        : undefined;

      const entryId = existingEntry?.id ?? makeUuid();
      const reflectionId = existingRef?.id ?? makeUuid();
      const newEntry: TimelineEntryItem = {
        id: entryId,
        type: 'reflection',
        title,
        content,
        status: 'completed',
        startAt: existingEntry?.startAt ?? nowIso,
        endAt: null,
        timezone: tz,
        isAllDay: false,
        isDraft: false,
        hiddenFromOnThisDay: false,
        collection: 'Reflections',
        tags: ['reflection', 'daily'],
        attachments: existingEntry?.attachments ?? [],
        archivedAt: null,
        createdAt: existingEntry?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      const reflectionItem: DailyReflectionItem = {
        id: reflectionId,
        entryId,
        reflectionDate,
        responses: structuredResponses,
        moodScore: input.moodScore,
        createdAt: existingRef?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      mutateWithRollback(
        (prev) => ({
          ...prev,
          entries: [newEntry, ...prev.entries.filter((e) => e.id !== entryId)],
          dailyReflections: [
            reflectionItem,
            ...(prev.dailyReflections ?? []).filter((r) => r.reflectionDate !== reflectionDate),
          ],
        }),
        cloudEnabled && stateRef.current.signedIn
          ? () =>
              cloudSaveDailyReflection({
                entryId,
                reflectionId,
                title,
                content,
                startAt: newEntry.startAt,
                timezone: tz,
                reflectionDate,
                responses: structuredResponses,
                moodScore: input.moodScore,
                tags: ['reflection', 'daily'],
              })
          : undefined
      );
      showToast(existingRef ? 'Daily reflection updated.' : 'Daily reflection saved.');
    },
    [cloudEnabled, mutateWithRollback, showToast]
  );

  const updateReminder = React.useCallback(
    (
      id: string,
      patch: {
        title?: string;
        description?: string;
        scheduledAt?: string;
        recurrence?: RecurrenceFrequency;
        customIntervalDays?: number;
        entryId?: string | null;
        alertSound?: PulseAlertSoundId;
        alertRepeatCount?: number;
        alertDurationSeconds?: number;
      }
    ) => {
      const target = stateRef.current.reminders.find((r) => r.id === id);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const settings = stateRef.current.settings;
      if (target.deviceNotificationId) {
        void cancelDeviceReminder(target.deviceNotificationId);
      }

      const nextScheduledAt = patch.scheduledAt ?? target.scheduledAt;
      const nextRule =
        patch.recurrence !== undefined
          ? buildRecurrenceRule(patch.recurrence, patch.customIntervalDays)
          : target.recurrenceRule;

      const { scheduledDate } = adjustForQuietHours(
        new Date(nextScheduledAt),
        settings.quietHoursEnabled,
        settings.quietHoursStart,
        settings.quietHoursEnd
      );
      const effectiveIso = scheduledDate.toISOString();

      mutateWithRollback(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === id
              ? {
                  ...r,
                  title: patch.title !== undefined ? patch.title.trim() : r.title,
                  description:
                    patch.description !== undefined ? patch.description.trim() : r.description,
                  scheduledAt: nextScheduledAt,
                  nextExecutionAt: patch.scheduledAt ? effectiveIso : r.nextExecutionAt,
                  status: patch.scheduledAt ? 'scheduled' : r.status,
                  snoozedUntil: patch.scheduledAt ? null : r.snoozedUntil,
                  recurrenceRule: nextRule,
                  entryId: patch.entryId !== undefined ? patch.entryId : r.entryId,
                  alertSound: patch.alertSound ?? r.alertSound,
                  alertRepeatCount:
                    patch.alertRepeatCount !== undefined
                      ? normalizeAlertRepeatCount(patch.alertRepeatCount)
                      : r.alertRepeatCount,
                  alertDurationSeconds:
                    patch.alertDurationSeconds !== undefined
                      ? normalizeAlertDurationSeconds(patch.alertDurationSeconds)
                      : r.alertDurationSeconds,
                  deviceNotificationId: null,
                  updatedAt: nowIso,
                }
              : r
          ),
        }),
        () =>
          cloudUpdateReminder(id, {
            title: patch.title !== undefined ? patch.title.trim() : undefined,
            description:
              patch.description !== undefined ? patch.description.trim() : undefined,
            scheduled_at: patch.scheduledAt,
            next_execution_at: patch.scheduledAt ? effectiveIso : undefined,
            status: patch.scheduledAt ? 'scheduled' : undefined,
            snoozed_until: patch.scheduledAt ? null : undefined,
            recurrence_rule: patch.recurrence !== undefined ? nextRule : undefined,
            entry_id: patch.entryId,
            alert_sound: patch.alertSound,
            alert_repeat_count:
              patch.alertRepeatCount !== undefined
                ? normalizeAlertRepeatCount(patch.alertRepeatCount)
                : undefined,
            alert_duration_seconds:
              patch.alertDurationSeconds !== undefined
                ? normalizeAlertDurationSeconds(patch.alertDurationSeconds)
                : undefined,
            device_notification_id: null,
          })
      );

      void scheduleDeviceReminder({
        title: patch.title !== undefined ? patch.title.trim() : target.title,
        body: patch.description !== undefined ? patch.description.trim() : target.description,
        scheduledAtIso: nextScheduledAt,
        enabled: settings.inAppNotificationsEnabled,
        quietHoursEnabled: settings.quietHoursEnabled,
        quietHoursStart: settings.quietHoursStart,
        quietHoursEnd: settings.quietHoursEnd,
        alertSound: patch.alertSound ?? target.alertSound ?? settings.defaultAlertSound,
      }).then((res) => {
        if (!res.notificationId) return;
        setState((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === id ? { ...r, deviceNotificationId: res.notificationId } : r
          ),
        }));
      });

      showToast('Reminder updated.');
    },
    [mutateWithRollback, showToast]
  );

  const createReminder = React.useCallback(
    (input: {
      title: string;
      description: string;
      scheduledAt: string;
      recurrence: RecurrenceFrequency;
      customIntervalDays?: number;
      entryId?: string | null;
      alertSound?: PulseAlertSoundId;
      alertRepeatCount?: number;
      alertDurationSeconds?: number;
    }) => {
      const nowIso = new Date().toISOString();
      const id = makeUuid();
      const settings = stateRef.current.settings;
      const chosenSound = normalizePulseAlertSound(
        input.alertSound ?? settings.defaultAlertSound
      );
      const chosenRepeat = normalizeAlertRepeatCount(
        input.alertRepeatCount ?? settings.alertRepeatCount
      );
      const chosenDuration = normalizeAlertDurationSeconds(
        input.alertDurationSeconds ?? settings.alertDurationSeconds
      );
      const { scheduledDate, deferred } = adjustForQuietHours(
        new Date(input.scheduledAt),
        settings.quietHoursEnabled,
        settings.quietHoursStart,
        settings.quietHoursEnd
      );
      const effectiveIso = scheduledDate.toISOString();

      const newRem: ReminderItem = {
        id,
        entryId: input.entryId ?? null,
        title: input.title.trim(),
        description: input.description.trim(),
        scheduledAt: input.scheduledAt,
        timezone: stateRef.current.profile.timezone,
        recurrenceRule: buildRecurrenceRule(input.recurrence, input.customIntervalDays),
        status: 'scheduled',
        source: 'user',
        snoozedUntil: null,
        nextExecutionAt: effectiveIso,
        deviceNotificationId: null,
        alertSound: chosenSound,
        customSoundPath: chosenSound === 'custom' ? settings.customSoundPath : null,
        alertRepeatCount: chosenRepeat,
        alertDurationSeconds: chosenDuration,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const newNotif: NotificationItem = {
        id: makeUuid(),
        reminderId: id,
        entryId: input.entryId ?? null,
        title: `Scheduled: ${input.title.trim()}`,
        body: deferred
          ? `Deferred until quiet hours end (${settings.quietHoursEnd}).`
          : input.description.trim() || 'Tracked in LIFE PULSE.',
        readAt: null,
        dismissedAt: null,
        createdAt: nowIso,
      };
      const deferredLog: ReminderDeliveryLogItem | null = deferred
        ? {
            id: makeUuid(),
            reminderId: id,
            scheduledFor: effectiveIso,
            channel: 'device_local',
            deliveryStatus: 'deferred',
            deliveredAt: nowIso,
          }
        : null;

      mutateWithRollback(
        (prev) => ({
          ...prev,
          reminders: [newRem, ...prev.reminders],
          reminderLogs: deferredLog ? [deferredLog, ...prev.reminderLogs] : prev.reminderLogs,
          notifications: [newNotif, ...prev.notifications],
        }),
        () => cloudCreateReminder(newRem, newNotif, deferredLog)
      );

      void scheduleDeviceReminder({
        title: newRem.title,
        body: newRem.description,
        scheduledAtIso: input.scheduledAt,
        enabled: settings.inAppNotificationsEnabled,
        quietHoursEnabled: settings.quietHoursEnabled,
        quietHoursStart: settings.quietHoursStart,
        quietHoursEnd: settings.quietHoursEnd,
        alertSound: chosenSound,
      }).then((res) => {
        if (!res.notificationId) return;
        setState((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === id ? { ...r, deviceNotificationId: res.notificationId } : r
          ),
        }));
      });

      showToast(deferred ? 'Scheduled after quiet hours.' : 'Reminder scheduled.');
    },
    [mutateWithRollback, showToast]
  );

  const snoozeReminder = React.useCallback(
    (id: string, minutes: number) => {
      const nextIso = new Date(Date.now() + minutes * 60_000).toISOString();
      const target = stateRef.current.reminders.find((r) => r.id === id);
      const settings = stateRef.current.settings;
      if (target?.deviceNotificationId) {
        void cancelDeviceReminder(target.deviceNotificationId);
      }

      mutateWithRollback(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'snoozed',
                  snoozedUntil: nextIso,
                  nextExecutionAt: nextIso,
                  deviceNotificationId: null,
                  updatedAt: new Date().toISOString(),
                }
              : r
          ),
        }),
        () =>
          cloudUpdateReminder(id, {
            status: 'snoozed',
            snoozed_until: nextIso,
            next_execution_at: nextIso,
            device_notification_id: null,
          })
      );

      if (target) {
        void scheduleDeviceReminder({
          title: target.title,
          body: target.description,
          scheduledAtIso: nextIso,
          enabled: settings.inAppNotificationsEnabled,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
          alertSound: target.alertSound ?? settings.defaultAlertSound,
        }).then((res) => {
          if (!res.notificationId) return;
          setState((prev) => ({
            ...prev,
            reminders: prev.reminders.map((r) =>
              r.id === id ? { ...r, deviceNotificationId: res.notificationId } : r
            ),
          }));
        });
      }
      showToast(`Snoozed ${minutes >= 60 ? `${minutes / 60}h` : `${minutes}m`}.`);
    },
    [mutateWithRollback, showToast]
  );

  const completeReminder = React.useCallback(
    (id: string, alsoCompleteActivity = false) => {
      const nowIso = new Date().toISOString();
      const target = stateRef.current.reminders.find((r) => r.id === id);
      if (!target) return;
      const settings = stateRef.current.settings;
      if (target.deviceNotificationId) {
        void cancelDeviceReminder(target.deviceNotificationId);
      }

      const nextOcc = calculateNextOccurrence(
        target.nextExecutionAt ?? target.scheduledAt,
        target.recurrenceRule
      );
      const deliveryLog: ReminderDeliveryLogItem = {
        id: makeUuid(),
        reminderId: target.id,
        scheduledFor: target.nextExecutionAt ?? target.scheduledAt,
        channel: target.deviceNotificationId ? 'device_local' : 'in_app',
        deliveryStatus: 'delivered',
        deliveredAt: nowIso,
      };

      triggerLightHaptic();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) => {
            if (r.id !== id) return r;
            if (nextOcc) {
              return {
                ...r,
                status: 'scheduled',
                snoozedUntil: null,
                nextExecutionAt: nextOcc,
                deviceNotificationId: null,
                updatedAt: nowIso,
              };
            }
            return {
              ...r,
              status: 'completed',
              snoozedUntil: null,
              nextExecutionAt: null,
              deviceNotificationId: null,
              updatedAt: nowIso,
            };
          }),
          entries:
            alsoCompleteActivity && target.entryId
              ? prev.entries.map((e) =>
                  e.id === target.entryId ? { ...e, status: 'completed', updatedAt: nowIso } : e
                )
              : prev.entries,
          reminderLogs: [deliveryLog, ...prev.reminderLogs],
        }),
        async () => {
          await cloudUpdateReminder(
            id,
            nextOcc
              ? {
                  status: 'scheduled',
                  snoozed_until: null,
                  next_execution_at: nextOcc,
                  device_notification_id: null,
                }
              : {
                  status: 'completed',
                  snoozed_until: null,
                  next_execution_at: null,
                  device_notification_id: null,
                },
            deliveryLog
          );
          if (alsoCompleteActivity && target.entryId) {
            await cloudUpdateEntry(target.entryId, { status: 'completed' });
          }
        }
      );

      if (nextOcc) {
        void scheduleDeviceReminder({
          title: target.title,
          body: target.description,
          scheduledAtIso: nextOcc,
          enabled: settings.inAppNotificationsEnabled,
          quietHoursEnabled: settings.quietHoursEnabled,
          quietHoursStart: settings.quietHoursStart,
          quietHoursEnd: settings.quietHoursEnd,
        }).then((res) => {
          if (!res.notificationId) return;
          setState((prev) => ({
            ...prev,
            reminders: prev.reminders.map((r) =>
              r.id === id ? { ...r, deviceNotificationId: res.notificationId } : r
            ),
          }));
        });
      }

      showToast(nextOcc ? 'Completed — next occurrence scheduled.' : 'Reminder completed.');
    },
    [mutateWithRollback, showToast]
  );

  const dismissReminder = React.useCallback(
    (id: string) => {
      const target = stateRef.current.reminders.find((r) => r.id === id);
      if (target?.deviceNotificationId) {
        void cancelDeviceReminder(target.deviceNotificationId);
      }
      mutateWithRollback(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: 'dismissed',
                  nextExecutionAt: null,
                  deviceNotificationId: null,
                  updatedAt: new Date().toISOString(),
                }
              : r
          ),
        }),
        () =>
          cloudUpdateReminder(id, {
            status: 'dismissed',
            next_execution_at: null,
            device_notification_id: null,
          })
      );
      showToast('Reminder dismissed.');
    },
    [mutateWithRollback, showToast]
  );

  const deleteReminder = React.useCallback(
    (id: string) => {
      const target = stateRef.current.reminders.find((r) => r.id === id);
      if (target?.deviceNotificationId) {
        void cancelDeviceReminder(target.deviceNotificationId);
      }
      mutateWithRollback(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.filter((r) => r.id !== id),
        }),
        () => cloudDeleteReminder(id)
      );
      showToast('Reminder deleted.');
    },
    [mutateWithRollback, showToast]
  );

  const approveSuggestion = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      const sug = stateRef.current.suggestions.find((s) => s.id === id);
      if (!sug) return;

      // Fix BUG-007: In cloud mode, delegate directly to atomic allowlisted server route
      if (cloudEnabled && stateRef.current.signedIn) {
        mutateWithRollback(
          (prev) => ({
            ...prev,
            suggestions: prev.suggestions.map((s) =>
              s.id === id ? { ...s, status: 'approved', executionStatus: 'applied' } : s
            ),
          }),
          async () => {
            await cloudUpdateSuggestion(id, 'approved');
            await hydrateFromCloud();
          }
        );
        showToast('AI suggestion approved and applied.');
        return;
      }

      const settings = stateRef.current.settings;
      const newRem: ReminderItem = {
        id: makeUuid(),
        entryId: sug.sourceEntryIds[0] ?? null,
        title: sug.title,
        description: sug.rationale,
        scheduledAt: sug.suggestedAt,
        timezone: stateRef.current.profile.timezone,
        recurrenceRule: null,
        status: 'scheduled',
        source: 'ai_approved',
        snoozedUntil: null,
        nextExecutionAt: sug.suggestedAt,
        deviceNotificationId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      mutateWithRollback(
        (prev) => ({
          ...prev,
          suggestions: prev.suggestions.map((s) =>
            s.id === id ? { ...s, status: 'approved' } : s
          ),
          reminders: [newRem, ...prev.reminders],
        }),
        () => cloudUpdateSuggestion(id, 'approved', newRem)
      );

      void scheduleDeviceReminder({
        title: newRem.title,
        body: newRem.description,
        scheduledAtIso: newRem.scheduledAt,
        enabled: settings.inAppNotificationsEnabled,
        quietHoursEnabled: settings.quietHoursEnabled,
        quietHoursStart: settings.quietHoursStart,
        quietHoursEnd: settings.quietHoursEnd,
      }).then((res) => {
        if (!res.notificationId) return;
        setState((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === newRem.id ? { ...r, deviceNotificationId: res.notificationId } : r
          ),
        }));
      });

      showToast('Approved and scheduled in Life Pulse.');
    },
    [cloudEnabled, hydrateFromCloud, mutateWithRollback, showToast]
  );

  const dismissSuggestion = React.useCallback(
    (id: string) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          suggestions: prev.suggestions.map((s) =>
            s.id === id ? { ...s, status: 'dismissed' } : s
          ),
        }),
        () => cloudUpdateSuggestion(id, 'dismissed')
      );
      showToast('Suggestion dismissed.');
    },
    [mutateWithRollback, showToast]
  );

  const markNotificationRead = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id && !n.readAt ? { ...n, readAt: nowIso } : n
          ),
        }),
        () => cloudMarkNotificationsRead(id)
      );
    },
    [mutateWithRollback]
  );

  const markAllNotificationsRead = React.useCallback(() => {
    const nowIso = new Date().toISOString();
    mutateWithRollback(
      (prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })),
      }),
      () => cloudMarkNotificationsRead('all')
    );
  }, [mutateWithRollback]);

  const createGoal = React.useCallback(
    (title: string, description: string, targetDate: string | null) => {
      const nowIso = new Date().toISOString();
      const newGoal = {
        id: makeUuid(),
        title: title.trim(),
        description: description.trim(),
        status: 'active' as const,
        targetDate,
        progressPercent: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWithRollback(
        (prev) => ({ ...prev, goals: [newGoal, ...prev.goals] }),
        () => cloudCreateGoal(newGoal)
      );
      showToast('Goal added.');
    },
    [mutateWithRollback, showToast]
  );

  const updateGoal = React.useCallback(
    (
      id: string,
      patch: Partial<
        Pick<MobileWorkspaceState['goals'][number], 'title' | 'description' | 'targetDate'>
      >
    ) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === id ? { ...g, ...patch, updatedAt: new Date().toISOString() } : g
          ),
        }),
        () =>
          cloudUpdateGoal(id, {
            title: patch.title,
            description: patch.description,
            target_date: patch.targetDate,
          })
      );
      showToast('Goal updated.');
    },
    [mutateWithRollback, showToast]
  );

  const updateGoalProgress = React.useCallback(
    (id: string, progress: number) => {
      const clamped = Math.max(0, Math.min(100, progress));
      const nextStatus = clamped === 100 ? 'completed' : 'active';
      triggerLightHaptic();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === id
              ? { ...g, progressPercent: clamped, status: nextStatus, updatedAt: new Date().toISOString() }
              : g
          ),
        }),
        () => cloudUpdateGoal(id, { progress_percent: clamped, status: nextStatus })
      );
    },
    [mutateWithRollback]
  );

  const deleteGoal = React.useCallback(
    (id: string) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          goals: prev.goals.filter((g) => g.id !== id),
          milestones: (prev.milestones ?? []).map((m) =>
            m.goalId === id ? { ...m, goalId: null } : m
          ),
        }),
        () => cloudDeleteGoal(id)
      );
      showToast('Goal deleted.');
    },
    [mutateWithRollback, showToast]
  );

  const createMilestone = React.useCallback(
    (input: { title: string; goalId: string | null; targetDate: string | null }) => {
      const nowIso = new Date().toISOString();
      const milestone: MilestoneItem = {
        id: makeUuid(),
        goalId: input.goalId || null,
        entryId: null,
        title: input.title.trim(),
        status: 'planned',
        targetDate: input.targetDate || null,
        achievedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateWithRollback(
        (prev) => ({ ...prev, milestones: [milestone, ...(prev.milestones ?? [])] }),
        () => cloudCreateMilestone(milestone)
      );
      showToast('Milestone added.');
    },
    [mutateWithRollback, showToast]
  );

  const updateMilestone = React.useCallback(
    (
      id: string,
      patch: Partial<Pick<MilestoneItem, 'title' | 'goalId' | 'targetDate' | 'status'>>
    ) => {
      const nowIso = new Date().toISOString();
      mutateWithRollback(
        (prev) => ({
          ...prev,
          milestones: (prev.milestones ?? []).map((m) =>
            m.id === id
              ? {
                  ...m,
                  title: patch.title !== undefined ? patch.title.trim() : m.title,
                  goalId: patch.goalId !== undefined ? patch.goalId : m.goalId,
                  targetDate: patch.targetDate !== undefined ? patch.targetDate : m.targetDate,
                  status: patch.status ?? m.status,
                  achievedAt:
                    patch.status === 'achieved'
                      ? (m.achievedAt ?? nowIso)
                      : patch.status
                        ? null
                        : m.achievedAt,
                  updatedAt: nowIso,
                }
              : m
          ),
        }),
        () =>
          cloudUpdateMilestone(id, {
            title: patch.title !== undefined ? patch.title.trim() : undefined,
            goal_id: patch.goalId,
            target_date: patch.targetDate,
            status: patch.status,
            achieved_at:
              patch.status === 'achieved' ? nowIso : patch.status ? null : undefined,
          })
      );
      showToast('Milestone updated.');
    },
    [mutateWithRollback, showToast]
  );

  const toggleMilestoneAchieved = React.useCallback(
    (id: string) => {
      const existing = (stateRef.current.milestones ?? []).find((m) => m.id === id);
      if (!existing) return;
      triggerLightHaptic();
      updateMilestone(id, {
        status: existing.status === 'achieved' ? 'planned' : 'achieved',
      });
    },
    [updateMilestone]
  );

  const deleteMilestone = React.useCallback(
    (id: string) => {
      mutateWithRollback(
        (prev) => ({
          ...prev,
          milestones: (prev.milestones ?? []).filter((m) => m.id !== id),
        }),
        () => cloudDeleteMilestone(id)
      );
      showToast('Milestone deleted.');
    },
    [mutateWithRollback, showToast]
  );

  const updateProfile = React.useCallback(
    (patch: Partial<MobileWorkspaceState['profile']>) => {
      mutateWithRollback(
        (prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }),
        () => cloudUpdateProfile({ displayName: patch.displayName, timezone: patch.timezone })
      );
      showToast('Profile saved.');
    },
    [mutateWithRollback, showToast]
  );

  const updateSettings = React.useCallback(
    (patch: Partial<MobileWorkspaceState['settings']>) => {
      const merged = { ...stateRef.current.settings, ...patch };
      mutateWithRollback(
        (prev) => ({ ...prev, settings: merged }),
        () => cloudUpdateSettings(merged)
      );
      showToast('Settings updated.');
    },
    [mutateWithRollback, showToast]
  );

  const loadSampleData = React.useCallback(() => {
    if (cloudEnabled) return;
    setState((prev) => buildSampleMobileWorkspace(prev));
    showToast('Sample timeline loaded.');
  }, [cloudEnabled, showToast]);

  const clearWorkspace = React.useCallback(() => {
    if (cloudEnabled) return;
    setState((prev) => ({
      ...createInitialMobileState(),
      signedIn: prev.signedIn,
      onboardingCompleted: prev.onboardingCompleted,
      profile: prev.profile,
      settings: prev.settings,
    }));
    setSelectedEntryId(null);
    showToast('Workspace cleared.');
  }, [cloudEnabled, showToast]);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      ready,
      cloudEnabled,
      syncing,
      state,
      palette,
      activeTab,
      setActiveTab,
      timelineJumpDateKey,
      jumpToTimelineDate: (dateKey: string) => {
        setTimelineJumpDateKey(dateKey);
        setActiveTab('timeline');
      },
      clearTimelineJumpDate: () => setTimelineJumpDateKey(null),
      quickCaptureOpen,
      quickCaptureDefaultType,
      quickCaptureDefaultDateIso,
      openQuickCapture: (opts) => {
        setQuickCaptureDefaultType(opts?.type ?? 'memory');
        setQuickCaptureDefaultDateIso(opts?.dateIso ?? null);
        setQuickCaptureOpen(true);
      },
      closeQuickCapture: () => {
        setQuickCaptureOpen(false);
        setQuickCaptureDefaultDateIso(null);
      },
      reflectionOpen,
      openReflection: () => setReflectionOpen(true),
      closeReflection: () => setReflectionOpen(false),
      selectedEntryId,
      openEntryDetail: (id) => setSelectedEntryId(id),
      closeEntryDetail: () => setSelectedEntryId(null),
      toastText,
      showToast,
      authSignIn,
      authSignUp,
      authVerifyEmailOtp,
      authCheckVerification,
      authResendVerification,
      authRequestPasswordReset,
      authUpdatePassword,
      refreshCloudWorkspace,
      deleteCloudAccount,
      signInLocal,
      uploadOnboardingAvatar,
      saveOnboardingProgress,
      completeOnboarding,
      signOutLocal,
      createEntry,
      updateEntry,
      publishDraftEntry,
      removeAttachmentFromEntry,
      toggleEntryComplete,
      rescheduleEntry,
      archiveEntry,
      restoreEntry,
      deleteEntry,
      hideFromOnThisDay,
      unhideFromOnThisDay,
      saveDailyReflection,
      createReminder,
      updateReminder,
      activePixelAlert,
      previewPixelAlert,
      dismissPixelAlert,
      uploadCustomAlertSound,
      snoozeReminder,
      completeReminder,
      dismissReminder,
      deleteReminder,
      approveSuggestion,
      dismissSuggestion,
      markNotificationRead,
      markAllNotificationsRead,
      createGoal,
      updateGoal,
      updateGoalProgress,
      deleteGoal,
      createMilestone,
      updateMilestone,
      toggleMilestoneAchieved,
      deleteMilestone,
      updateProfile,
      updateSettings,
      loadSampleData,
      clearWorkspace,
    }),
    [
      ready,
      cloudEnabled,
      syncing,
      state,
      palette,
      activeTab,
      timelineJumpDateKey,
      quickCaptureOpen,
      quickCaptureDefaultType,
      quickCaptureDefaultDateIso,
      reflectionOpen,
      selectedEntryId,
      toastText,
      showToast,
      authSignIn,
      authSignUp,
      authVerifyEmailOtp,
      authCheckVerification,
      authResendVerification,
      authRequestPasswordReset,
      authUpdatePassword,
      refreshCloudWorkspace,
      deleteCloudAccount,
      signInLocal,
      uploadOnboardingAvatar,
      saveOnboardingProgress,
      completeOnboarding,
      signOutLocal,
      createEntry,
      updateEntry,
      publishDraftEntry,
      removeAttachmentFromEntry,
      toggleEntryComplete,
      rescheduleEntry,
      archiveEntry,
      restoreEntry,
      deleteEntry,
      hideFromOnThisDay,
      unhideFromOnThisDay,
      saveDailyReflection,
      createReminder,
      updateReminder,
      activePixelAlert,
      previewPixelAlert,
      dismissPixelAlert,
      uploadCustomAlertSound,
      snoozeReminder,
      completeReminder,
      dismissReminder,
      deleteReminder,
      approveSuggestion,
      dismissSuggestion,
      markNotificationRead,
      markAllNotificationsRead,
      createGoal,
      updateGoal,
      updateGoalProgress,
      deleteGoal,
      createMilestone,
      updateMilestone,
      toggleMilestoneAchieved,
      deleteMilestone,
      updateProfile,
      updateSettings,
      loadSampleData,
      clearWorkspace,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider.');
  return ctx;
}

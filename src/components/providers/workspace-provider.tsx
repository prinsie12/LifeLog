'use client';

import * as React from 'react';
import {
  buildRecurrenceRule,
  calculateNextRecurrence,
  getDateKeyInTimeZone,
  getNextCompletionToggleStatus,
} from '@/lib/dates/timeline-dates';
import { isValidTimeZone } from '@/lib/dates/timezone';
import {
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
  stopWebPulseAlertSound,
  type PulseAlertSoundId,
} from '@/lib/pulse/alert-sounds';
import { evaluateQuietHoursInTimeZone } from '@/lib/pulse/engine';
import {
  fetchSupabaseWorkspaceData,
  persistAtomicDailyReflection,
  persistCreateEntry,
  persistCreateGoal,
  persistCreateMilestone,
  persistCreateReminder,
  persistDeleteAttachment,
  persistDeleteEntry,
  persistDeleteGoal,
  persistDeleteMilestone,
  persistDeleteReminder,
  persistNotificationUpdate,
  persistPulsePreferences,
  persistSuggestionDecision,
  persistUpdateEntry,
  persistUpdateGoal,
  persistUpdateMilestone,
  persistUpdateReminder,
  subscribeSupabaseWorkspaceRealtime,
  uploadAndRecordAttachment,
  uploadCustomPulseSoundFile,
} from '@/lib/supabase/workspace-sync';
import { WORKSPACE_SYNC_EVENT } from '@/lib/workspace/local-auth';
import {
  createEmptyWorkspaceState,
  createOptInSampleWorkspace,
  WORKSPACE_STORAGE_KEY,
} from '@/lib/workspace/storage';
import type {
  ActivePixelAlert,
  DailyReflectionItem,
  EntryAttachmentItem,
  GoalItem,
  MilestoneItem,
  MilestoneStatus,
  NotificationItem,
  RecurrenceFrequency,
  ReflectionPromptResponse,
  ReminderDeliveryLogItem,
  ReminderItem,
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
  WorkspaceProfile,
  WorkspaceSettings,
  WorkspaceState,
} from '@/types/domain';

interface CreateEntryPayload {
  type: TimelineEntryType;
  title: string;
  content: string;
  status?: TimelineEntryStatus;
  startAt: string;
  endAt?: string | null;
  isAllDay?: boolean;
  isDraft?: boolean;
  collection?: string | null;
  tags?: string[];
  attachments?: Omit<EntryAttachmentItem, 'entryId'>[];
  createLinkedReminderAt?: string | null;
}

interface UpdateEntryPayload {
  type?: TimelineEntryType;
  title?: string;
  content?: string;
  status?: TimelineEntryStatus;
  startAt?: string;
  endAt?: string | null;
  isAllDay?: boolean;
  isDraft?: boolean;
  collection?: string | null;
  tags?: string[];
  hiddenFromOnThisDay?: boolean;
}

interface CreateReminderPayload {
  title: string;
  description?: string;
  scheduledAt: string;
  recurrence: RecurrenceFrequency;
  customIntervalDays?: number;
  entryId?: string | null;
  source?: 'user' | 'ai_approved';
  alertSound?: PulseAlertSoundId;
  alertRepeatCount?: number;
  alertDurationSeconds?: number;
}

interface ToastMessage {
  id: string;
  text: string;
  variant: 'success' | 'info' | 'error';
}

interface UpdateReminderPayload {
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

interface WorkspaceContextValue {
  mode: 'local-preview' | 'supabase';
  hydrated: boolean;
  state: WorkspaceState;
  quickCaptureOpen: boolean;
  quickCaptureDefaultDateIso: string | null;
  quickCaptureDefaultType: TimelineEntryType;
  reflectionModalOpen: boolean;
  selectedEntryId: string | null;
  toasts: ToastMessage[];
  openQuickCapture: (options?: { defaultDateIso?: string; defaultType?: TimelineEntryType }) => void;
  closeQuickCapture: () => void;
  openReflectionModal: () => void;
  closeReflectionModal: () => void;
  openEntryDetail: (entryId: string) => void;
  closeEntryDetail: () => void;
  dismissToast: (id: string) => void;
  pushToast: (text: string, variant?: ToastMessage['variant']) => void;
  refreshCloudWorkspace: () => Promise<void>;
  createEntry: (payload: CreateEntryPayload) => TimelineEntryItem;
  createEntryAsync: (payload: CreateEntryPayload) => Promise<TimelineEntryItem>;
  updateEntry: (id: string, patch: UpdateEntryPayload) => void;
  publishDraftEntry: (id: string) => void;
  toggleEntryComplete: (id: string) => void;
  rescheduleEntry: (id: string, newStartAt: string, newEndAt?: string | null) => void;
  archiveEntry: (id: string) => void;
  restoreEntry: (id: string) => void;
  deleteEntry: (id: string) => void;
  hideEntryFromOnThisDay: (id: string) => void;
  unhideEntryFromOnThisDay: (id: string) => void;
  addAttachmentToEntry: (entryId: string, attachment: Omit<EntryAttachmentItem, 'entryId'>) => void;
  removeAttachmentFromEntry: (entryId: string, attachmentId: string) => void;
  saveDailyReflection: (input: {
    responses: ReflectionPromptResponse[];
    moodScore: number | null;
    summaryTitle?: string;
  }) => TimelineEntryItem;
  createReminder: (payload: CreateReminderPayload) => ReminderItem;
  updateReminder: (id: string, patch: UpdateReminderPayload) => void;
  activePixelAlert: ActivePixelAlert | null;
  previewPixelAlert: (opts?: {
    title?: string;
    body?: string;
    alertSound?: PulseAlertSoundId;
    alertRepeatCount?: number;
    alertDurationSeconds?: number;
  }) => void;
  dismissPixelAlert: () => void;
  savePulsePreferences: (patch: {
    defaultAlertSound?: PulseAlertSoundId;
    customSoundPath?: string | null;
    customSoundUrl?: string | null;
    alertRepeatCount?: number;
    alertDurationSeconds?: number;
    pixelAlertsEnabled?: boolean;
    voiceTranslateDefault?: boolean;
  }) => Promise<void>;
  uploadCustomPulseSound: (file: File) => Promise<{ storagePath: string; signedUrl: string }>;
  snoozeReminder: (id: string, minutes: number) => void;
  rescheduleReminder: (id: string, newScheduledAt: string) => void;
  completeReminder: (id: string, alsoCompleteLinkedActivity?: boolean) => void;
  dismissReminder: (id: string) => void;
  deleteReminder: (id: string) => void;
  approveSuggestion: (id: string, override?: { title?: string; scheduledAt?: string }) => void;
  dismissSuggestion: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;
  createGoal: (input: { title: string; description: string; targetDate: string | null }) => GoalItem;
  updateGoal: (
    id: string,
    patch: Partial<Pick<GoalItem, 'title' | 'description' | 'targetDate'>>
  ) => void;
  updateGoalProgress: (id: string, progressPercent: number) => void;
  deleteGoal: (id: string) => void;
  createMilestone: (input: {
    title: string;
    goalId: string | null;
    targetDate: string | null;
    entryId?: string | null;
  }) => MilestoneItem;
  updateMilestone: (
    id: string,
    patch: Partial<Pick<MilestoneItem, 'title' | 'goalId' | 'targetDate' | 'status'>>
  ) => void;
  toggleMilestoneAchieved: (id: string) => void;
  deleteMilestone: (id: string) => void;
  updateProfile: (patch: Partial<WorkspaceProfile>) => void;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  loadOptInSampleData: () => void;
  resetLocalWorkspace: () => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

const emptySubscribe = () => () => {};
const SERVER_FALLBACK_STATE = createEmptyWorkspaceState('UTC');

const storeListeners = new Set<() => void>();
let cachedClientState: WorkspaceState | null = null;

function readClientWorkspaceSnapshot(): WorkspaceState {
  if (cachedClientState) return cachedClientState;
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.entries)) {
        cachedClientState = {
          ...createEmptyWorkspaceState('UTC'),
          ...parsed,
        };
        return cachedClientState;
      }
    }
  } catch {
    // Ignore malformed localStorage
  }

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  cachedClientState = createEmptyWorkspaceState(
    detectedTz && isValidTimeZone(detectedTz) ? detectedTz : 'UTC'
  );
  return cachedClientState;
}

function writeClientWorkspaceState(updater: (prev: WorkspaceState) => WorkspaceState): void {
  const prev = readClientWorkspaceSnapshot();
  const next = updater(prev);
  cachedClientState = next;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
  storeListeners.forEach((listener) => listener());
}

function subscribeWorkspaceStore(listener: () => void): () => void {
  storeListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === WORKSPACE_STORAGE_KEY) {
      cachedClientState = null;
      listener();
    }
  };
  const handleLocalSync = () => {
    cachedClientState = null;
    listener();
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(WORKSPACE_SYNC_EVENT, handleLocalSync);
  return () => {
    storeListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(WORKSPACE_SYNC_EVENT, handleLocalSync);
  };
}

/**
 * Generates RFC 4122 UUIDs compatible with PostgreSQL `uuid` primary keys.
 */
function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function ensureUuid(candidate: string): string {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate)
    ? candidate
    : makeUuid();
}

interface WorkspaceProviderProps {
  mode: 'local-preview' | 'supabase';
  initialProfile?: WorkspaceProfile;
  initialSettings?: WorkspaceSettings;
  children: React.ReactNode;
}

export function WorkspaceProvider({
  mode,
  initialProfile,
  initialSettings,
  children,
}: WorkspaceProviderProps) {
  const localRawState = React.useSyncExternalStore(
    subscribeWorkspaceStore,
    readClientWorkspaceSnapshot,
    () => SERVER_FALLBACK_STATE
  );

  const clientMounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [cloudState, setCloudState] = React.useState<WorkspaceState>(() => ({
    ...createEmptyWorkspaceState(initialProfile?.timezone ?? 'UTC'),
    profile: initialProfile ?? SERVER_FALLBACK_STATE.profile,
    settings: initialSettings ?? SERVER_FALLBACK_STATE.settings,
  }));
  const [cloudHydrated, setCloudHydrated] = React.useState(mode !== 'supabase');

  const [quickCaptureOpen, setQuickCaptureOpen] = React.useState(false);
  const [quickCaptureDefaultDateIso, setQuickCaptureDefaultDateIso] = React.useState<string | null>(
    null
  );
  const [quickCaptureDefaultType, setQuickCaptureDefaultType] =
    React.useState<TimelineEntryType>('memory');
  const [reflectionModalOpen, setReflectionModalOpen] = React.useState(false);
  const [selectedEntryId, setSelectedEntryId] = React.useState<string | null>(null);
  const [activePixelAlert, setActivePixelAlert] = React.useState<ActivePixelAlert | null>(null);
  const seenAlertKeysRef = React.useRef<Set<string>>(new Set());
  const mountedAtRef = React.useRef<number>(0);
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = React.useCallback(
    (text: string, variant: ToastMessage['variant'] = 'success') => {
      const id = makeUuid();
      setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    []
  );

  const refreshCloudWorkspaceRef = React.useRef<() => Promise<void>>(async () => {});

  // Hydrate authenticated cloud workspace strictly from Supabase RLS tables
  // and keep it live-synchronized across devices via Supabase Realtime.
  React.useEffect(() => {
    if (mode !== 'supabase') return;
    let active = true;
    let inFlight = false;
    let pendingRefresh = false;
    let lastHydratedAt = 0;
    let unsubscribeRealtime: (() => void) | null = null;

    const baseProfile = initialProfile ?? SERVER_FALLBACK_STATE.profile;
    const baseSettings = initialSettings ?? SERVER_FALLBACK_STATE.settings;

    const refreshWorkspace = async (showErrorToast: boolean) => {
      if (inFlight) {
        pendingRefresh = true;
        return;
      }
      inFlight = true;
      try {
        const loaded = await fetchSupabaseWorkspaceData(baseProfile, baseSettings);
        if (!active) return;
        lastHydratedAt = Date.now();
        setCloudState(loaded);
        setCloudHydrated(true);
      } catch (err) {
        if (!active) return;
        setCloudHydrated(true);
        if (showErrorToast) {
          pushToast(
            err instanceof Error ? err.message : 'Unable to load workspace from Supabase.',
            'error'
          );
        }
      } finally {
        inFlight = false;
        if (active && pendingRefresh) {
          pendingRefresh = false;
          void refreshWorkspace(false);
        }
      }
    };

    refreshCloudWorkspaceRef.current = () => refreshWorkspace(false);
    void refreshWorkspace(true);

    void subscribeSupabaseWorkspaceRealtime(() => {
      if (!active) return;
      void refreshWorkspace(false);
    })
      .then((cleanup) => {
        if (!active) {
          cleanup();
          return;
        }
        unsubscribeRealtime = cleanup;
      })
      .catch(() => {
        // Realtime channel failure degrades cleanly without blocking core functionality
      });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        // Also guarantees private signed Storage URLs refresh if tab was idle >40m
        void refreshWorkspace(false);
      }
    };
    const signedUrlInterval = window.setInterval(() => {
      if (active && Date.now() - lastHydratedAt > 45 * 60 * 1000) {
        void refreshWorkspace(false);
      }
    }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      window.clearInterval(signedUrlInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (unsubscribeRealtime) unsubscribeRealtime();
    };
  }, [mode, initialProfile, initialSettings, pushToast]);

  const refreshCloudWorkspace = React.useCallback(async () => {
    if (mode !== 'supabase') return;
    await refreshCloudWorkspaceRef.current();
  }, [mode]);

  const state = React.useMemo<WorkspaceState>(() => {
    if (mode === 'supabase') {
      // Fix BUG-002: Once hydrated from Supabase, live cloudState profile/settings
      // take precedence over initial SSR props so Realtime & Settings changes reflect immediately.
      return cloudHydrated
        ? cloudState
        : {
            ...cloudState,
            profile: initialProfile ?? cloudState.profile,
            settings: initialSettings ?? cloudState.settings,
          };
    }
    return {
      ...localRawState,
      profile: initialProfile ?? localRawState.profile,
      settings: initialSettings ?? localRawState.settings,
    };
  }, [mode, cloudHydrated, cloudState, localRawState, initialProfile, initialSettings]);

  const stateRef = React.useRef(state);
  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const hydrated = mode === 'supabase' ? cloudHydrated : clientMounted;

  /**
   * Optimistically applies a state mutation in either Local Preview or Supabase mode.
   * In Supabase mode, executes `remoteSync` and rolls back state + shows an error toast on failure.
   */
  const mutateState = React.useCallback(
    (
      updater: (prev: WorkspaceState) => WorkspaceState,
      remoteSync?: () => Promise<void>,
      errorFallback = 'Could not save changes to Supabase. Reverted.'
    ) => {
      if (mode !== 'supabase') {
        writeClientWorkspaceState(updater);
        return;
      }

      const previousSnapshot = stateRef.current;
      setCloudState((prev) => updater(prev));

      if (remoteSync) {
        void remoteSync().catch((err) => {
          setCloudState(previousSnapshot);
          pushToast(err instanceof Error ? err.message : errorFallback, 'error');
        });
      }
    },
    [mode, pushToast]
  );

  // Global keyboard shortcut: Cmd/Ctrl + K opens Quick Capture
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuickCaptureOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openQuickCapture = React.useCallback(
    (options?: { defaultDateIso?: string; defaultType?: TimelineEntryType }) => {
      setQuickCaptureDefaultDateIso(options?.defaultDateIso ?? null);
      setQuickCaptureDefaultType(options?.defaultType ?? 'memory');
      setQuickCaptureOpen(true);
    },
    []
  );

  const closeQuickCapture = React.useCallback(() => {
    setQuickCaptureOpen(false);
    setQuickCaptureDefaultDateIso(null);
  }, []);

  const createEntry = React.useCallback(
    (payload: CreateEntryPayload): TimelineEntryItem => {
      const nowIso = new Date().toISOString();
      const id = makeUuid();
      const attachments: EntryAttachmentItem[] = (payload.attachments ?? []).map((att) => ({
        ...att,
        id: ensureUuid(att.id),
        entryId: id,
      }));

      const newEntry: TimelineEntryItem = {
        id,
        type: payload.type,
        title: payload.title.trim(),
        content: payload.content.trim(),
        status:
          payload.status ??
          (payload.type === 'memory' || payload.type === 'reflection' ? 'completed' : 'planned'),
        startAt: payload.startAt,
        endAt: payload.endAt ?? null,
        timezone: stateRef.current.profile.timezone,
        isAllDay: payload.isAllDay ?? false,
        isDraft: payload.isDraft ?? false,
        hiddenFromOnThisDay: false,
        collection: payload.collection?.trim() ? payload.collection.trim() : null,
        tags: Array.from(
          new Set(
            (payload.tags ?? [])
              .map((tag) => tag.trim().toLowerCase())
              .filter((tag) => tag.length > 0)
          )
        ),
        attachments,
        archivedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const linkedReminder: ReminderItem | null = payload.createLinkedReminderAt
        ? {
            id: makeUuid(),
            entryId: id,
            title: newEntry.title,
            description: newEntry.content.slice(0, 240),
            scheduledAt: payload.createLinkedReminderAt,
            timezone: stateRef.current.profile.timezone,
            recurrenceRule: null,
            status: 'scheduled',
            source: 'user',
            snoozedUntil: null,
            nextExecutionAt: payload.createLinkedReminderAt,
            createdAt: nowIso,
            updatedAt: nowIso,
          }
        : null;

      mutateState(
        (prev) => ({
          ...prev,
          entries: [newEntry, ...prev.entries],
          reminders: linkedReminder ? [linkedReminder, ...prev.reminders] : prev.reminders,
        }),
        async () => {
          const signedMap = await persistCreateEntry(newEntry, linkedReminder);
          if (signedMap.size > 0) {
            setCloudState((prev) => ({
              ...prev,
              entries: prev.entries.map((entry) =>
                entry.id === id
                  ? {
                      ...entry,
                      attachments: entry.attachments.map((att) => ({
                        ...att,
                        previewUrl: signedMap.get(att.id) ?? att.previewUrl,
                      })),
                    }
                  : entry
              ),
            }));
          }
        }
      );

      pushToast(
        newEntry.isDraft
          ? `Saved draft "${newEntry.title}".`
          : `Added "${newEntry.title}" to your timeline.`
      );
      return newEntry;
    },
    [mutateState, pushToast]
  );

  const createEntryAsync = React.useCallback(
    async (payload: CreateEntryPayload): Promise<TimelineEntryItem> => {
      if (mode !== 'supabase') {
        return createEntry(payload);
      }

      const nowIso = new Date().toISOString();
      const id = makeUuid();
      const attachments: EntryAttachmentItem[] = (payload.attachments ?? []).map((att) => ({
        ...att,
        id: ensureUuid(att.id),
        entryId: id,
      }));

      const newEntry: TimelineEntryItem = {
        id,
        type: payload.type,
        title: payload.title.trim(),
        content: payload.content.trim(),
        status:
          payload.status ??
          (payload.type === 'memory' || payload.type === 'reflection' ? 'completed' : 'planned'),
        startAt: payload.startAt,
        endAt: payload.endAt ?? null,
        timezone: stateRef.current.profile.timezone,
        isAllDay: payload.isAllDay ?? false,
        isDraft: payload.isDraft ?? false,
        hiddenFromOnThisDay: false,
        collection: payload.collection?.trim() ? payload.collection.trim() : null,
        tags: Array.from(
          new Set(
            (payload.tags ?? [])
              .map((tag) => tag.trim().toLowerCase())
              .filter((tag) => tag.length > 0)
          )
        ),
        attachments,
        archivedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const linkedReminder: ReminderItem | null = payload.createLinkedReminderAt
        ? {
            id: makeUuid(),
            entryId: id,
            title: newEntry.title,
            description: newEntry.content.slice(0, 240),
            scheduledAt: payload.createLinkedReminderAt,
            timezone: stateRef.current.profile.timezone,
            recurrenceRule: null,
            status: 'scheduled',
            source: 'user',
            snoozedUntil: null,
            nextExecutionAt: payload.createLinkedReminderAt,
            createdAt: nowIso,
            updatedAt: nowIso,
          }
        : null;

      const signedMap = await persistCreateEntry(newEntry, linkedReminder);
      const persistedEntry: TimelineEntryItem = {
        ...newEntry,
        attachments: newEntry.attachments.map((att) => ({
          ...att,
          previewUrl: signedMap.get(att.id) ?? att.previewUrl,
        })),
      };

      setCloudState((prev) => ({
        ...prev,
        entries: [persistedEntry, ...prev.entries.filter((e) => e.id !== persistedEntry.id)],
        reminders: linkedReminder
          ? [linkedReminder, ...prev.reminders.filter((r) => r.id !== linkedReminder.id)]
          : prev.reminders,
      }));

      pushToast(
        persistedEntry.isDraft
          ? `Saved draft "${persistedEntry.title}".`
          : `Added "${persistedEntry.title}" to your timeline.`
      );
      return persistedEntry;
    },
    [createEntry, mode, pushToast]
  );

  const publishDraftEntry = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id ? { ...entry, isDraft: false, updatedAt: nowIso } : entry
          ),
        }),
        () => persistUpdateEntry(id, { isDraft: false })
      );
      pushToast('Draft published to your timeline.');
    },
    [mutateState, pushToast]
  );

  const updateEntry = React.useCallback(
    (id: string, patch: UpdateEntryPayload) => {
      const nowIso = new Date().toISOString();
      const cleanedTags = patch.tags
        ? Array.from(
            new Set(patch.tags.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0))
          )
        : undefined;

      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id
              ? {
                  ...entry,
                  ...patch,
                  tags: cleanedTags ?? entry.tags,
                  updatedAt: nowIso,
                }
              : entry
          ),
        }),
        () => persistUpdateEntry(id, { ...patch, tags: cleanedTags })
      );
      pushToast('Timeline entry updated.');
    },
    [mutateState, pushToast]
  );

  const toggleEntryComplete = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      const existing = stateRef.current.entries.find((e) => e.id === id);
      if (!existing) return;
      const nextStatus = getNextCompletionToggleStatus(existing.status);

      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id ? { ...entry, status: nextStatus, updatedAt: nowIso } : entry
          ),
        }),
        () => persistUpdateEntry(id, { status: nextStatus })
      );
    },
    [mutateState]
  );

  const rescheduleEntry = React.useCallback(
    (id: string, newStartAt: string, newEndAt?: string | null) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id
              ? {
                  ...entry,
                  startAt: newStartAt,
                  endAt: newEndAt !== undefined ? newEndAt : entry.endAt,
                  updatedAt: nowIso,
                }
              : entry
          ),
        }),
        () => persistUpdateEntry(id, { startAt: newStartAt, endAt: newEndAt })
      );
      pushToast('Activity explicitly rescheduled.');
    },
    [mutateState, pushToast]
  );

  const archiveEntry = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id
              ? { ...entry, status: 'archived', archivedAt: nowIso, updatedAt: nowIso }
              : entry
          ),
        }),
        () => persistUpdateEntry(id, { status: 'archived', archivedAt: nowIso })
      );
      pushToast('Entry archived.', 'info');
    },
    [mutateState, pushToast]
  );

  const restoreEntry = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      const existing = stateRef.current.entries.find((e) => e.id === id);
      const nextStatus: TimelineEntryStatus =
        existing && (existing.type === 'memory' || existing.type === 'reflection')
          ? 'completed'
          : 'planned';

      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id
              ? { ...entry, status: nextStatus, archivedAt: null, updatedAt: nowIso }
              : entry
          ),
        }),
        () => persistUpdateEntry(id, { status: nextStatus, archivedAt: null })
      );
      pushToast('Entry restored to timeline.');
    },
    [mutateState, pushToast]
  );

  const deleteEntry = React.useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.filter((entry) => entry.id !== id),
          reminders: prev.reminders.map((rem) =>
            rem.entryId === id ? { ...rem, entryId: null } : rem
          ),
        }),
        () => persistDeleteEntry(id)
      );
      setSelectedEntryId((current) => (current === id ? null : current));
      pushToast('Entry permanently deleted.', 'info');
    },
    [mutateState, pushToast]
  );

  const hideEntryFromOnThisDay = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id ? { ...entry, hiddenFromOnThisDay: true, updatedAt: nowIso } : entry
          ),
        }),
        () => persistUpdateEntry(id, { hiddenFromOnThisDay: true })
      );
      pushToast('Memory hidden from On This Day.', 'info');
    },
    [mutateState, pushToast]
  );

  const unhideEntryFromOnThisDay = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === id ? { ...entry, hiddenFromOnThisDay: false, updatedAt: nowIso } : entry
          ),
        }),
        () => persistUpdateEntry(id, { hiddenFromOnThisDay: false })
      );
      pushToast('Memory restored to On This Day.');
    },
    [mutateState, pushToast]
  );

  const removeAttachmentFromEntry = React.useCallback(
    (entryId: string, attachmentId: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === entryId
              ? {
                  ...entry,
                  attachments: entry.attachments.filter((a) => a.id !== attachmentId),
                  updatedAt: nowIso,
                }
              : entry
          ),
        }),
        () => persistDeleteAttachment(attachmentId)
      );
      pushToast('Attachment removed.', 'info');
    },
    [mutateState, pushToast]
  );

  const addAttachmentToEntry = React.useCallback(
    (entryId: string, attachment: Omit<EntryAttachmentItem, 'entryId'>) => {
      const nowIso = new Date().toISOString();
      const fullAttachment: EntryAttachmentItem = {
        ...attachment,
        id: ensureUuid(attachment.id),
        entryId,
      };
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === entryId
              ? {
                  ...entry,
                  attachments: [...entry.attachments, fullAttachment],
                  updatedAt: nowIso,
                }
              : entry
          ),
        }),
        async () => {
          const signedUrl = await uploadAndRecordAttachment(entryId, fullAttachment);
          setCloudState((prev) => ({
            ...prev,
            entries: prev.entries.map((entry) =>
              entry.id === entryId
                ? {
                    ...entry,
                    attachments: entry.attachments.map((a) =>
                      a.id === fullAttachment.id ? { ...a, previewUrl: signedUrl } : a
                    ),
                  }
                : entry
            ),
          }));
        }
      );
      pushToast('Media attached to entry.');
    },
    [mutateState, pushToast]
  );

  const saveDailyReflection = React.useCallback(
    (input: {
      responses: ReflectionPromptResponse[];
      moodScore: number | null;
      summaryTitle?: string;
    }): TimelineEntryItem => {
      const now = new Date();
      const nowIso = now.toISOString();
      const tz = stateRef.current.profile.timezone;
      const dateLabel = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(now);

      const contentBlocks = input.responses
        .filter((r) => r.answer.trim().length > 0)
        .map((r) => `${r.prompt}\n${r.answer.trim()}`);
      if (input.moodScore) {
        contentBlocks.push(`Energy / Mood: ${input.moodScore}/5`);
      }

      const title = input.summaryTitle?.trim() || `Daily Reflection · ${dateLabel}`;
      const content = contentBlocks.join('\n\n');

      const reflectionDate = getDateKeyInTimeZone(now, tz);
      const existingReflection = stateRef.current.dailyReflections.find(
        (r) => r.reflectionDate === reflectionDate
      );
      const existingEntry = existingReflection?.entryId
        ? stateRef.current.entries.find((e) => e.id === existingReflection.entryId)
        : undefined;

      const entryId = existingEntry?.id ?? makeUuid();
      const reflectionId = existingReflection?.id ?? makeUuid();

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
        responses: input.responses,
        moodScore: input.moodScore,
        createdAt: existingReflection?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      if (mode !== 'supabase') {
        writeClientWorkspaceState((prev) => ({
          ...prev,
          entries: [newEntry, ...prev.entries.filter((e) => e.id !== entryId)],
          dailyReflections: [
            reflectionItem,
            ...(prev.dailyReflections ?? []).filter((r) => r.reflectionDate !== reflectionDate),
          ],
        }));
        pushToast(
          existingReflection
            ? `Updated "${title}" for today.`
            : `Saved "${title}" to your timeline and reflection log.`
        );
        return newEntry;
      }

      mutateState(
        (prev) => ({
          ...prev,
          entries: [newEntry, ...prev.entries.filter((e) => e.id !== entryId)],
          dailyReflections: [
            reflectionItem,
            ...prev.dailyReflections.filter((r) => r.reflectionDate !== reflectionDate),
          ],
        }),
        async () => {
          const saved = await persistAtomicDailyReflection({
            entryId,
            reflectionId,
            title,
            content,
            startAt: newEntry.startAt,
            timezone: tz,
            reflectionDate,
            responses: input.responses,
            moodScore: input.moodScore,
            tags: ['reflection', 'daily'],
          });
          if (saved.entryId !== entryId || saved.reflectionId !== reflectionId) {
            await refreshCloudWorkspaceRef.current();
          }
        },
        'Could not save daily reflection to Supabase. Reverted.'
      );
      pushToast(
        existingReflection
          ? `Updated "${title}" in your timeline and reflection log.`
          : `Saved "${title}" to your timeline and reflection log.`
      );
      return newEntry;
    },
    [mode, mutateState, pushToast]
  );

  const createReminder = React.useCallback(
    (payload: CreateReminderPayload): ReminderItem => {
      const nowIso = new Date().toISOString();
      const rule = buildRecurrenceRule(payload.recurrence, payload.customIntervalDays);
      const settings = stateRef.current.settings;
      const chosenSound = normalizePulseAlertSound(
        payload.alertSound ?? settings.defaultAlertSound
      );
      const chosenRepeat = normalizeAlertRepeatCount(
        payload.alertRepeatCount ?? settings.alertRepeatCount
      );
      const chosenDuration = normalizeAlertDurationSeconds(
        payload.alertDurationSeconds ?? settings.alertDurationSeconds
      );
      const reminder: ReminderItem = {
        id: makeUuid(),
        entryId: payload.entryId ?? null,
        title: payload.title.trim(),
        description: (payload.description ?? '').trim(),
        scheduledAt: payload.scheduledAt,
        timezone: stateRef.current.profile.timezone,
        recurrenceRule: rule,
        status: 'scheduled',
        source: payload.source ?? 'user',
        snoozedUntil: null,
        nextExecutionAt: payload.scheduledAt,
        alertSound: chosenSound,
        customSoundPath: chosenSound === 'custom' ? (settings.customSoundPath ?? null) : null,
        alertRepeatCount: chosenRepeat,
        alertDurationSeconds: chosenDuration,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const notif: NotificationItem = {
        id: makeUuid(),
        reminderId: reminder.id,
        entryId: reminder.entryId,
        title: `Reminder scheduled: ${reminder.title}`,
        body: reminder.description || 'Tracked in LIFE PULSE.',
        actionUrl: '/pulse',
        readAt: null,
        dismissedAt: null,
        createdAt: nowIso,
      };

      mutateState(
        (prev) => ({
          ...prev,
          reminders: [reminder, ...prev.reminders],
          notifications: [notif, ...prev.notifications],
        }),
        () => persistCreateReminder(reminder, notif)
      );
      pushToast(`Reminder "${reminder.title}" scheduled.`);
      return reminder;
    },
    [mutateState, pushToast]
  );

  const updateReminder = React.useCallback(
    (id: string, patch: UpdateReminderPayload) => {
      const nowIso = new Date().toISOString();
      const existing = stateRef.current.reminders.find((r) => r.id === id);
      if (!existing) return;

      const nextRule =
        patch.recurrence !== undefined
          ? buildRecurrenceRule(patch.recurrence, patch.customIntervalDays)
          : existing.recurrenceRule;
      const nextScheduledAt = patch.scheduledAt ?? existing.scheduledAt;

      mutateState(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((rem) =>
            rem.id === id
              ? {
                  ...rem,
                  title: patch.title !== undefined ? patch.title.trim() : rem.title,
                  description:
                    patch.description !== undefined ? patch.description.trim() : rem.description,
                  scheduledAt: nextScheduledAt,
                  nextExecutionAt: patch.scheduledAt ? nextScheduledAt : rem.nextExecutionAt,
                  status: patch.scheduledAt ? 'scheduled' : rem.status,
                  snoozedUntil: patch.scheduledAt ? null : rem.snoozedUntil,
                  recurrenceRule: nextRule,
                  entryId: patch.entryId !== undefined ? patch.entryId : rem.entryId,
                  alertSound: patch.alertSound ?? rem.alertSound,
                  alertRepeatCount:
                    patch.alertRepeatCount !== undefined
                      ? normalizeAlertRepeatCount(patch.alertRepeatCount)
                      : rem.alertRepeatCount,
                  alertDurationSeconds:
                    patch.alertDurationSeconds !== undefined
                      ? normalizeAlertDurationSeconds(patch.alertDurationSeconds)
                      : rem.alertDurationSeconds,
                  updatedAt: nowIso,
                }
              : rem
          ),
        }),
        () =>
          persistUpdateReminder(id, {
            title: patch.title !== undefined ? patch.title.trim() : undefined,
            description:
              patch.description !== undefined ? patch.description.trim() : undefined,
            scheduled_at: patch.scheduledAt,
            next_execution_at: patch.scheduledAt,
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
          })
      );
      pushToast('Reminder updated.');
    },
    [mutateState, pushToast]
  );

  const snoozeReminder = React.useCallback(
    (id: string, minutes: number) => {
      const now = new Date();
      const snoozedIso = new Date(now.getTime() + minutes * 60_000).toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((rem) =>
            rem.id === id
              ? {
                  ...rem,
                  status: 'snoozed',
                  snoozedUntil: snoozedIso,
                  nextExecutionAt: snoozedIso,
                  updatedAt: now.toISOString(),
                }
              : rem
          ),
        }),
        () =>
          persistUpdateReminder(id, {
            status: 'snoozed',
            snoozed_until: snoozedIso,
            next_execution_at: snoozedIso,
          })
      );
      pushToast(`Reminder snoozed for ${minutes >= 60 ? `${minutes / 60}h` : `${minutes}m`}.`, 'info');
    },
    [mutateState, pushToast]
  );

  const rescheduleReminder = React.useCallback(
    (id: string, newScheduledAt: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((rem) =>
            rem.id === id
              ? {
                  ...rem,
                  status: 'scheduled',
                  scheduledAt: newScheduledAt,
                  snoozedUntil: null,
                  nextExecutionAt: newScheduledAt,
                  updatedAt: nowIso,
                }
              : rem
          ),
        }),
        () =>
          persistUpdateReminder(id, {
            status: 'scheduled',
            scheduled_at: newScheduledAt,
            snoozed_until: null,
            next_execution_at: newScheduledAt,
          })
      );
      pushToast('Reminder rescheduled.');
    },
    [mutateState, pushToast]
  );

  const completeReminder = React.useCallback(
    (id: string, alsoCompleteLinkedActivity = false) => {
      const nowIso = new Date().toISOString();
      const target = stateRef.current.reminders.find((r) => r.id === id);
      if (!target) return;

      const nextOccurrence = calculateNextRecurrence(
        target.nextExecutionAt ?? target.scheduledAt,
        target.recurrenceRule
      );

      const deliveryLog: ReminderDeliveryLogItem = {
        id: makeUuid(),
        reminderId: target.id,
        scheduledFor: target.nextExecutionAt ?? target.scheduledAt,
        channel: 'in_app',
        deliveryStatus: 'delivered',
        attemptCount: 1,
        deliveredAt: nowIso,
        errorMessage: null,
      };

      mutateState(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((rem) => {
            if (rem.id !== id) return rem;
            if (nextOccurrence) {
              return {
                ...rem,
                status: 'scheduled',
                snoozedUntil: null,
                nextExecutionAt: nextOccurrence,
                updatedAt: nowIso,
              };
            }
            return {
              ...rem,
              status: 'completed',
              snoozedUntil: null,
              nextExecutionAt: null,
              updatedAt: nowIso,
            };
          }),
          entries:
            alsoCompleteLinkedActivity && target.entryId
              ? prev.entries.map((entry) =>
                  entry.id === target.entryId
                    ? { ...entry, status: 'completed', updatedAt: nowIso }
                    : entry
                )
              : prev.entries,
          reminderLogs: [deliveryLog, ...prev.reminderLogs],
        }),
        async () => {
          await persistUpdateReminder(
            id,
            nextOccurrence
              ? { status: 'scheduled', snoozed_until: null, next_execution_at: nextOccurrence }
              : { status: 'completed', snoozed_until: null, next_execution_at: null },
            deliveryLog
          );
          if (alsoCompleteLinkedActivity && target.entryId) {
            await persistUpdateEntry(target.entryId, { status: 'completed' });
          }
        }
      );
      pushToast('Reminder marked handled.');
    },
    [mutateState, pushToast]
  );

  const dismissReminder = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.map((rem) =>
            rem.id === id
              ? { ...rem, status: 'dismissed', nextExecutionAt: null, updatedAt: nowIso }
              : rem
          ),
        }),
        () => persistUpdateReminder(id, { status: 'dismissed', next_execution_at: null })
      );
      pushToast('Reminder dismissed.', 'info');
    },
    [mutateState, pushToast]
  );

  const deleteReminder = React.useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          reminders: prev.reminders.filter((rem) => rem.id !== id),
        }),
        () => persistDeleteReminder(id)
      );
      pushToast('Reminder removed.', 'info');
    },
    [mutateState, pushToast]
  );

  const approveSuggestion = React.useCallback(
    (id: string, override?: { title?: string; scheduledAt?: string }) => {
      const nowIso = new Date().toISOString();
      const target = stateRef.current.suggestions.find((s) => s.id === id);
      if (!target) return;

      // Fix BUG-007: In Supabase mode without manual override, delegate directly to
      // the atomic allowlisted server route `/api/ai/suggestions/[id]/decision`.
      if (mode === 'supabase' && !override) {
        mutateState(
          (prev) => ({
            ...prev,
            suggestions: prev.suggestions.map((sug) =>
              sug.id === id
                ? { ...sug, status: 'approved', executionStatus: 'applied' }
                : sug
            ),
          }),
          async () => {
            await persistSuggestionDecision(id, 'approved');
            await refreshCloudWorkspaceRef.current();
          },
          'Could not execute AI suggestion. Reverted.'
        );
        pushToast('AI suggestion approved and applied.');
        return;
      }

      const reminderTitle = override?.title?.trim() || target.title;
      const reminderTime = override?.scheduledAt || target.suggestedAt;
      const newRem: ReminderItem = {
        id: makeUuid(),
        entryId: target.sourceEntryIds[0] ?? null,
        title: reminderTitle,
        description: target.rationale,
        scheduledAt: reminderTime,
        timezone: stateRef.current.profile.timezone,
        recurrenceRule: null,
        status: 'scheduled',
        source: 'ai_approved',
        snoozedUntil: null,
        nextExecutionAt: reminderTime,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      mutateState(
        (prev) => ({
          ...prev,
          suggestions: prev.suggestions.map((sug) =>
            sug.id === id ? { ...sug, status: 'approved' } : sug
          ),
          reminders: [newRem, ...prev.reminders],
        }),
        () => persistSuggestionDecision(id, 'approved', newRem)
      );
      pushToast('Suggestion approved and added as a scheduled reminder.');
    },
    [mode, mutateState, pushToast]
  );

  const dismissSuggestion = React.useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          suggestions: prev.suggestions.map((sug) =>
            sug.id === id ? { ...sug, status: 'dismissed' } : sug
          ),
        }),
        () => persistSuggestionDecision(id, 'dismissed')
      );
      pushToast('AI suggestion dismissed.', 'info');
    },
    [mutateState, pushToast]
  );

  const markNotificationRead = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id && !n.readAt ? { ...n, readAt: nowIso } : n
          ),
        }),
        () => persistNotificationUpdate(id, { read_at: nowIso })
      );
    },
    [mutateState]
  );

  const markAllNotificationsRead = React.useCallback(() => {
    const nowIso = new Date().toISOString();
    mutateState(
      (prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })),
      }),
      () => persistNotificationUpdate('all', { read_at: nowIso })
    );
  }, [mutateState]);

  const dismissNotification = React.useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id ? { ...n, dismissedAt: nowIso } : n
          ),
        }),
        () => persistNotificationUpdate(id, { dismissed_at: nowIso })
      );
    },
    [mutateState]
  );

  const createGoal = React.useCallback(
    (input: { title: string; description: string; targetDate: string | null }): GoalItem => {
      const nowIso = new Date().toISOString();
      const goal: GoalItem = {
        id: makeUuid(),
        entryId: null,
        title: input.title.trim(),
        description: input.description.trim(),
        status: 'active',
        targetDate: input.targetDate,
        progressPercent: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateState(
        (prev) => ({
          ...prev,
          goals: [goal, ...prev.goals],
        }),
        () => persistCreateGoal(goal)
      );
      pushToast(`Goal "${goal.title}" created.`);
      return goal;
    },
    [mutateState, pushToast]
  );

  const updateGoal = React.useCallback(
    (
      id: string,
      patch: Partial<Pick<GoalItem, 'title' | 'description' | 'targetDate'>>
    ) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === id
              ? {
                  ...g,
                  ...patch,
                  title: patch.title !== undefined ? patch.title.trim() : g.title,
                  description:
                    patch.description !== undefined ? patch.description.trim() : g.description,
                  updatedAt: nowIso,
                }
              : g
          ),
        }),
        () =>
          persistUpdateGoal(id, {
            title: patch.title !== undefined ? patch.title.trim() : undefined,
            description: patch.description !== undefined ? patch.description.trim() : undefined,
            target_date: patch.targetDate,
          })
      );
      pushToast('Goal updated.');
    },
    [mutateState, pushToast]
  );

  const updateGoalProgress = React.useCallback(
    (id: string, progressPercent: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(progressPercent)));
      const nowIso = new Date().toISOString();
      const nextStatus = clamped === 100 ? 'completed' : 'active';
      mutateState(
        (prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === id
              ? { ...g, progressPercent: clamped, status: nextStatus, updatedAt: nowIso }
              : g
          ),
        }),
        () => persistUpdateGoal(id, { progress_percent: clamped, status: nextStatus })
      );
    },
    [mutateState]
  );

  const deleteGoal = React.useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          goals: prev.goals.filter((g) => g.id !== id),
          milestones: prev.milestones.map((m) => (m.goalId === id ? { ...m, goalId: null } : m)),
        }),
        () => persistDeleteGoal(id)
      );
      pushToast('Goal deleted.', 'info');
    },
    [mutateState, pushToast]
  );

  const createMilestone = React.useCallback(
    (input: {
      title: string;
      goalId: string | null;
      targetDate: string | null;
      entryId?: string | null;
    }): MilestoneItem => {
      const nowIso = new Date().toISOString();
      const milestone: MilestoneItem = {
        id: makeUuid(),
        goalId: input.goalId || null,
        entryId: input.entryId ?? null,
        title: input.title.trim(),
        status: 'planned',
        targetDate: input.targetDate || null,
        achievedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mutateState(
        (prev) => ({
          ...prev,
          milestones: [milestone, ...(prev.milestones ?? [])],
        }),
        () => persistCreateMilestone(milestone)
      );
      pushToast(`Milestone "${milestone.title}" created.`);
      return milestone;
    },
    [mutateState, pushToast]
  );

  const updateMilestone = React.useCallback(
    (
      id: string,
      patch: Partial<Pick<MilestoneItem, 'title' | 'goalId' | 'targetDate' | 'status'>>
    ) => {
      const nowIso = new Date().toISOString();
      mutateState(
        (prev) => ({
          ...prev,
          milestones: (prev.milestones ?? []).map((m) => {
            if (m.id !== id) return m;
            const nextStatus: MilestoneStatus = patch.status ?? m.status;
            const nextAchievedAt =
              patch.status === 'achieved'
                ? (m.achievedAt ?? nowIso)
                : patch.status
                  ? null
                  : m.achievedAt;
            return {
              ...m,
              title: patch.title !== undefined ? patch.title.trim() : m.title,
              goalId: patch.goalId !== undefined ? patch.goalId : m.goalId,
              targetDate: patch.targetDate !== undefined ? patch.targetDate : m.targetDate,
              status: nextStatus,
              achievedAt: nextAchievedAt,
              updatedAt: nowIso,
            };
          }),
        }),
        () =>
          persistUpdateMilestone(id, {
            title: patch.title !== undefined ? patch.title.trim() : undefined,
            goal_id: patch.goalId,
            target_date: patch.targetDate,
            status: patch.status,
            achieved_at:
              patch.status === 'achieved'
                ? nowIso
                : patch.status
                  ? null
                  : undefined,
          })
      );
      pushToast('Milestone updated.');
    },
    [mutateState, pushToast]
  );

  const toggleMilestoneAchieved = React.useCallback(
    (id: string) => {
      const existing = (stateRef.current.milestones ?? []).find((m) => m.id === id);
      if (!existing) return;
      const nextStatus: MilestoneStatus =
        existing.status === 'achieved' ? 'planned' : 'achieved';
      updateMilestone(id, { status: nextStatus });
    },
    [updateMilestone]
  );

  const deleteMilestone = React.useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          milestones: (prev.milestones ?? []).filter((m) => m.id !== id),
        }),
        () => persistDeleteMilestone(id)
      );
      pushToast('Milestone deleted.', 'info');
    },
    [mutateState, pushToast]
  );

  const updateProfile = React.useCallback(
    (patch: Partial<WorkspaceProfile>) => {
      if (mode === 'supabase') {
        setCloudState((prev) => ({
          ...prev,
          profile: { ...prev.profile, ...patch },
        }));
        return;
      }
      writeClientWorkspaceState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      pushToast('Profile preferences saved locally.');
    },
    [mode, pushToast]
  );

  const dismissPixelAlert = React.useCallback(() => {
    stopWebPulseAlertSound();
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
          'This is how your animated LIFE PULSE dot-matrix alert pops up and chimes when due.',
        scheduledAt: new Date().toISOString(),
        alertSound: chosenSound,
        customSoundUrl: settings.customSoundUrl ?? null,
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

  const savePulsePreferences = React.useCallback(
    async (patch: {
      defaultAlertSound?: PulseAlertSoundId;
      customSoundPath?: string | null;
      customSoundUrl?: string | null;
      alertRepeatCount?: number;
      alertDurationSeconds?: number;
      pixelAlertsEnabled?: boolean;
      voiceTranslateDefault?: boolean;
    }) => {
      if (mode === 'supabase') {
        setCloudState((prev) => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
        }));
        try {
          await persistPulsePreferences(patch);
          pushToast('Alert preferences saved.');
        } catch (err) {
          pushToast(
            err instanceof Error ? err.message : 'Unable to save alert preferences.',
            'error'
          );
        }
        return;
      }

      writeClientWorkspaceState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast('Alert preferences saved locally.');
    },
    [mode, pushToast]
  );

  const uploadCustomPulseSound = React.useCallback(
    async (file: File) => {
      if (mode === 'supabase') {
        const uploaded = await uploadCustomPulseSoundFile(file);
        setCloudState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            defaultAlertSound: 'custom',
            customSoundPath: uploaded.storagePath,
            customSoundUrl: uploaded.signedUrl,
          },
        }));
        pushToast('Custom alert sound saved.');
        return uploaded;
      }
      const objectUrl = URL.createObjectURL(file);
      writeClientWorkspaceState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          defaultAlertSound: 'custom',
          customSoundPath: file.name,
          customSoundUrl: objectUrl,
        },
      }));
      pushToast('Custom alert sound loaded locally.');
      return { storagePath: file.name, signedUrl: objectUrl };
    },
    [mode, pushToast]
  );

  // Foreground Realtime + Due-Time Watcher for Web Pixel-Matrix Alert Pop-Up
  React.useEffect(() => {
    if (mountedAtRef.current === 0) {
      mountedAtRef.current = Date.now();
    }
    if (!hydrated) return;
    if (
      state.settings.inAppNotificationsEnabled === false ||
      state.settings.pixelAlertsEnabled === false
    ) {
      return;
    }

    const checkAndFire = () => {
      const current = stateRef.current;
      const now = new Date();
      const tz = current.profile.timezone || 'UTC';
      const quietEval = current.settings.quietHoursEnabled
        ? evaluateQuietHoursInTimeZone(
            now,
            tz,
            current.settings.quietHoursStart,
            current.settings.quietHoursEnd
          )
        : { inQuietHours: false, deferredUntil: null };
      if (quietEval.inQuietHours) return;

      // 1. Newly arrived unread reminder notifications from Realtime
      for (const notif of current.notifications) {
        if (notif.readAt || notif.dismissedAt || !notif.reminderId) continue;
        if (
          notif.title.startsWith('Reminder scheduled:') ||
          notif.title.startsWith('Scheduled:')
        ) {
          continue;
        }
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
          body: notif.body || rem?.description || 'Scheduled LIFE PULSE reminder.',
          scheduledAt: notif.createdAt,
          alertSound: soundId,
          customSoundUrl: current.settings.customSoundUrl ?? null,
          alertRepeatCount: normalizeAlertRepeatCount(
            rem?.alertRepeatCount ?? current.settings.alertRepeatCount
          ),
          alertDurationSeconds: normalizeAlertDurationSeconds(
            rem?.alertDurationSeconds ?? current.settings.alertDurationSeconds
          ),
        });
        return;
      }

      // 2. Active scheduled/snoozed reminders crossing due time while tab is open
      const nowMs = now.getTime();
      for (const rem of current.reminders) {
        if (rem.status !== 'scheduled' && rem.status !== 'snoozed') continue;
        const dueIso = rem.nextExecutionAt ?? rem.scheduledAt;
        const dueMs = new Date(dueIso).getTime();
        if (Number.isNaN(dueMs)) continue;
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
            customSoundUrl: current.settings.customSoundUrl ?? null,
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

    checkAndFire();
    const timer = window.setInterval(checkAndFire, 5_000);
    return () => window.clearInterval(timer);
  }, [
    hydrated,
    state.notifications,
    state.reminders,
    state.settings.inAppNotificationsEnabled,
    state.settings.pixelAlertsEnabled,
    state.settings.quietHoursEnabled,
    state.settings.quietHoursStart,
    state.settings.quietHoursEnd,
  ]);

  const updateSettings = React.useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      if (mode === 'supabase') {
        setCloudState((prev) => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
        }));
        return;
      }
      writeClientWorkspaceState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast('Preferences saved locally.');
    },
    [mode, pushToast]
  );

  const loadOptInSampleData = React.useCallback(() => {
    if (mode === 'supabase') return;
    writeClientWorkspaceState((prev) => createOptInSampleWorkspace(prev));
    pushToast('Loaded sample past, present & future timeline entries.', 'info');
  }, [mode, pushToast]);

  const resetLocalWorkspace = React.useCallback(() => {
    if (mode === 'supabase') return;
    writeClientWorkspaceState((prev) => createEmptyWorkspaceState(prev.profile.timezone));
    setSelectedEntryId(null);
    pushToast('Local workspace cleared.', 'info');
  }, [mode, pushToast]);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      mode,
      hydrated,
      state,
      quickCaptureOpen,
      quickCaptureDefaultDateIso,
      quickCaptureDefaultType,
      reflectionModalOpen,
      selectedEntryId,
      toasts,
      openQuickCapture,
      closeQuickCapture,
      openReflectionModal: () => setReflectionModalOpen(true),
      closeReflectionModal: () => setReflectionModalOpen(false),
      openEntryDetail: (id: string) => setSelectedEntryId(id),
      closeEntryDetail: () => setSelectedEntryId(null),
      dismissToast,
      pushToast,
      refreshCloudWorkspace,
      createEntry,
      createEntryAsync,
      updateEntry,
      publishDraftEntry,
      toggleEntryComplete,
      rescheduleEntry,
      archiveEntry,
      restoreEntry,
      deleteEntry,
      hideEntryFromOnThisDay,
      unhideEntryFromOnThisDay,
      addAttachmentToEntry,
      removeAttachmentFromEntry,
      saveDailyReflection,
      createReminder,
      updateReminder,
      activePixelAlert,
      previewPixelAlert,
      dismissPixelAlert,
      savePulsePreferences,
      uploadCustomPulseSound,
      snoozeReminder,
      rescheduleReminder,
      completeReminder,
      dismissReminder,
      deleteReminder,
      approveSuggestion,
      dismissSuggestion,
      markNotificationRead,
      markAllNotificationsRead,
      dismissNotification,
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
      loadOptInSampleData,
      resetLocalWorkspace,
    }),
    [
      mode,
      hydrated,
      state,
      quickCaptureOpen,
      quickCaptureDefaultDateIso,
      quickCaptureDefaultType,
      reflectionModalOpen,
      selectedEntryId,
      toasts,
      openQuickCapture,
      closeQuickCapture,
      dismissToast,
      pushToast,
      refreshCloudWorkspace,
      createEntry,
      createEntryAsync,
      updateEntry,
      publishDraftEntry,
      toggleEntryComplete,
      rescheduleEntry,
      archiveEntry,
      restoreEntry,
      deleteEntry,
      hideEntryFromOnThisDay,
      unhideEntryFromOnThisDay,
      addAttachmentToEntry,
      removeAttachmentFromEntry,
      saveDailyReflection,
      createReminder,
      updateReminder,
      activePixelAlert,
      previewPixelAlert,
      dismissPixelAlert,
      savePulsePreferences,
      uploadCustomPulseSound,
      snoozeReminder,
      rescheduleReminder,
      completeReminder,
      dismissReminder,
      deleteReminder,
      approveSuggestion,
      dismissSuggestion,
      markNotificationRead,
      markAllNotificationsRead,
      dismissNotification,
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
      loadOptInSampleData,
      resetLocalWorkspace,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside a WorkspaceProvider.');
  }
  return ctx;
}

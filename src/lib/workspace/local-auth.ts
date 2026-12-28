import { isValidTimeZone } from '@/lib/dates/timezone';
import {
  createEmptyWorkspaceState,
  WORKSPACE_STORAGE_KEY,
} from '@/lib/workspace/storage';
import type { ThemePreference, WorkspaceState } from '@/types/domain';

function readLocalWorkspace(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.entries)) {
        return {
          ...createEmptyWorkspaceState('UTC'),
          ...parsed,
        };
      }
    }
  } catch {
    // Fallback to fresh local workspace
  }
  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return createEmptyWorkspaceState(detectedTz && isValidTimeZone(detectedTz) ? detectedTz : 'UTC');
}

export const WORKSPACE_SYNC_EVENT = 'lifelog:workspace-sync';

function saveLocalWorkspace(next: WorkspaceState): void {
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(WORKSPACE_SYNC_EVENT));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function saveLocalPreviewAccount(input: { email: string; displayName?: string }): void {
  const current = readLocalWorkspace();
  const fallbackName =
    input.displayName?.trim() ||
    input.email.split('@')[0]?.trim() ||
    current.profile.displayName ||
    'LIFELOG Member';

  saveLocalWorkspace({
    ...current,
    profile: {
      ...current.profile,
      email: input.email.trim().toLowerCase(),
      displayName: fallbackName.slice(0, 120),
    },
  });
}

export function saveLocalPreviewOnboarding(input: {
  displayName: string;
  timezone: string;
  theme: ThemePreference;
  inAppNotificationsEnabled: boolean;
  webPushEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}): void {
  const current = readLocalWorkspace();
  saveLocalWorkspace({
    ...current,
    profile: {
      ...current.profile,
      displayName: input.displayName.trim(),
      timezone: input.timezone,
    },
    settings: {
      ...current.settings,
      theme: input.theme,
      inAppNotificationsEnabled: input.inAppNotificationsEnabled,
      webPushEnabled: input.webPushEnabled,
      quietHoursEnabled: input.quietHoursEnabled,
      quietHoursStart: input.quietHoursEnabled ? input.quietHoursStart : null,
      quietHoursEnd: input.quietHoursEnabled ? input.quietHoursEnd : null,
    },
  });
}

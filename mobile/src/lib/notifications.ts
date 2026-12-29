// Import only local-notification submodules from expo-notifications instead of
// the barrel entrypoint. The barrel re-exports DevicePushTokenAutoRegistration.fx,
// which triggers a console.error Redbox on Android Expo Go (SDK 53+) even when
// an app only uses local scheduled notifications.
import cancelScheduledNotificationAsync from 'expo-notifications/build/cancelScheduledNotificationAsync';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
import {
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-notifications/build/NotificationPermissions';
import { SchedulableTriggerInputTypes } from 'expo-notifications/build/Notifications.types';
import { setNotificationHandler } from 'expo-notifications/build/NotificationsHandler';
import scheduleNotificationAsync from 'expo-notifications/build/scheduleNotificationAsync';
import setNotificationChannelAsync from 'expo-notifications/build/setNotificationChannelAsync';
import { Platform } from 'react-native';
import { adjustForQuietHours } from './dates';

let handlerConfigured = false;

export function configureLocalNotifications() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;

  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Graceful fallback if foreground handler registration is unavailable
  }

  if (Platform.OS === 'android') {
    setNotificationChannelAsync('lifelog-reminders', {
      name: 'LIFE PULSE Reminders',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#0A0A0A',
    }).catch(() => {});
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    configureLocalNotifications();
    const existing = await getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export async function scheduleDeviceReminder(input: {
  title: string;
  body: string;
  scheduledAtIso: string;
  enabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}): Promise<{
  notificationId: string | null;
  effectiveDateIso: string;
  deferred: boolean;
}> {
  const rawDate = new Date(input.scheduledAtIso);
  if (Number.isNaN(rawDate.getTime())) {
    return { notificationId: null, effectiveDateIso: input.scheduledAtIso, deferred: false };
  }

  const { scheduledDate, deferred } = adjustForQuietHours(
    rawDate,
    input.quietHoursEnabled,
    input.quietHoursStart,
    input.quietHoursEnd
  );

  if (!input.enabled || Platform.OS === 'web') {
    return {
      notificationId: null,
      effectiveDateIso: scheduledDate.toISOString(),
      deferred,
    };
  }

  // Only schedule future alerts (at least 5 seconds ahead)
  if (scheduledDate.getTime() <= Date.now() + 5_000) {
    return {
      notificationId: null,
      effectiveDateIso: scheduledDate.toISOString(),
      deferred,
    };
  }

  const permitted = await ensureNotificationPermission();
  if (!permitted) {
    return {
      notificationId: null,
      effectiveDateIso: scheduledDate.toISOString(),
      deferred,
    };
  }

  try {
    const id = await scheduleNotificationAsync({
      content: {
        title: `LIFELOG · ${input.title}`,
        body: input.body || 'Scheduled LIFE PULSE reminder.',
        sound: true,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: scheduledDate,
      },
    });
    return {
      notificationId: id,
      effectiveDateIso: scheduledDate.toISOString(),
      deferred,
    };
  } catch {
    return {
      notificationId: null,
      effectiveDateIso: scheduledDate.toISOString(),
      deferred,
    };
  }
}

export async function cancelDeviceReminder(notificationId?: string | null): Promise<void> {
  if (!notificationId || Platform.OS === 'web') return;
  try {
    await cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Safe ignore if notification already fired or was removed
  }
}

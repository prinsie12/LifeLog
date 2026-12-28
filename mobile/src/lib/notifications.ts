import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { adjustForQuietHours } from './dates';

let handlerConfigured = false;

export function configureLocalNotifications() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync('lifelog-reminders', {
      name: 'LIFE PULSE Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#0A0A0A',
    }).catch(() => {});
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    configureLocalNotifications();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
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
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `LIFELOG · ${input.title}`,
        body: input.body || 'Scheduled LIFE PULSE reminder.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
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
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Safe ignore if notification already fired or was removed
  }
}

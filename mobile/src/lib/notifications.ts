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
import {
  getAndroidChannelIdForSound,
  getNativeSoundFileForSound,
  normalizePulseAlertSound,
  type PulseAlertSoundId,
} from './alert-sounds';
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
    const channels: Array<{
      id: string;
      name: string;
      importance: AndroidImportance;
      sound?: string | null;
      vibrationPattern?: number[];
    }> = [
      {
        id: 'lifelog-reminders-default',
        name: 'LIFE PULSE · Standard Alert',
        importance: AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 200, 150, 200],
      },
      {
        id: 'lifelog-reminders-chime',
        name: 'LIFE PULSE · Gentle Chime',
        importance: AndroidImportance.HIGH,
        sound: 'gentle_chime.wav',
        vibrationPattern: [0, 140, 100, 140],
      },
      {
        id: 'lifelog-reminders-bell',
        name: 'LIFE PULSE · Crisp Bell',
        importance: AndroidImportance.HIGH,
        sound: 'crisp_bell.wav',
        vibrationPattern: [0, 200, 120, 200],
      },
      {
        id: 'lifelog-reminders-pixel',
        name: 'LIFE PULSE · Pixel Ping',
        importance: AndroidImportance.HIGH,
        sound: 'pixel_ping.wav',
        vibrationPattern: [0, 80, 70, 80, 70, 140],
      },
      {
        id: 'lifelog-reminders-vibrate',
        name: 'LIFE PULSE · Vibrate Only',
        importance: AndroidImportance.HIGH,
        sound: null,
        vibrationPattern: [0, 220, 140, 220],
      },
      {
        id: 'lifelog-reminders-silent',
        name: 'LIFE PULSE · Silent',
        importance: AndroidImportance.DEFAULT,
        sound: null,
      },
    ];

    for (const ch of channels) {
      setNotificationChannelAsync(ch.id, {
        name: ch.name,
        importance: ch.importance,
        sound: ch.sound,
        vibrationPattern: ch.vibrationPattern,
        enableVibrate: ch.id !== 'lifelog-reminders-silent',
        lightColor: '#0A0A0A',
      }).catch(() => {});
    }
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
  alertSound?: PulseAlertSoundId | null;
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

  const soundId = normalizePulseAlertSound(input.alertSound);
  const channelId = getAndroidChannelIdForSound(soundId);
  const nativeSound = getNativeSoundFileForSound(soundId);

  try {
    const id = await scheduleNotificationAsync({
      content: {
        title: `LIFELOG · ${input.title}`,
        body: input.body || 'Scheduled LIFE PULSE reminder.',
        sound: nativeSound,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: scheduledDate,
        ...(Platform.OS === 'android' ? { channelId } : {}),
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

import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type PulseAlertSoundId =
  | 'default'
  | 'gentle_chime'
  | 'crisp_bell'
  | 'pixel_ping'
  | 'vibrate'
  | 'silent'
  | 'custom';

export interface PulseAlertSoundOption {
  id: PulseAlertSoundId;
  label: string;
  description: string;
}

export const PULSE_ALERT_SOUNDS: readonly PulseAlertSoundOption[] = [
  {
    id: 'default',
    label: 'Standard Alert',
    description: 'System reminder alert tone',
  },
  {
    id: 'gentle_chime',
    label: 'Gentle Chime',
    description: 'Soft harmonic chime for daily routines',
  },
  {
    id: 'crisp_bell',
    label: 'Crisp Bell',
    description: 'Clear resonant bell for key moments',
  },
  {
    id: 'pixel_ping',
    label: 'Pixel Ping',
    description: 'Retro dot-matrix pulse chime',
  },
  {
    id: 'vibrate',
    label: 'Vibrate Only',
    description: 'Haptic vibration with no sound',
  },
  {
    id: 'silent',
    label: 'Silent',
    description: 'Visual pixel alert only',
  },
  {
    id: 'custom',
    label: 'Custom Audio',
    description: 'Your uploaded short alert clip',
  },
] as const;

const SOUND_ASSETS: Partial<Record<PulseAlertSoundId, number>> = {
  default: require('../../assets/sounds/crisp_bell.wav'),
  gentle_chime: require('../../assets/sounds/gentle_chime.wav'),
  crisp_bell: require('../../assets/sounds/crisp_bell.wav'),
  pixel_ping: require('../../assets/sounds/pixel_ping.wav'),
};

const VALID_IDS = new Set<PulseAlertSoundId>(PULSE_ALERT_SOUNDS.map((s) => s.id));

export function normalizePulseAlertSound(value?: string | null): PulseAlertSoundId {
  if (value && VALID_IDS.has(value as PulseAlertSoundId)) {
    return value as PulseAlertSoundId;
  }
  return 'default';
}

export function getPulseSoundLabel(value?: string | null): string {
  const id = normalizePulseAlertSound(value);
  return PULSE_ALERT_SOUNDS.find((s) => s.id === id)?.label ?? 'Standard Alert';
}

/**
 * Android notification channel IDs per sound behavior (Android locks a channel's
 * sound after creation, so each behavior gets its own stable channel).
 */
export function getAndroidChannelIdForSound(soundId: PulseAlertSoundId): string {
  switch (soundId) {
    case 'gentle_chime':
      return 'lifelog-reminders-chime';
    case 'crisp_bell':
      return 'lifelog-reminders-bell';
    case 'pixel_ping':
      return 'lifelog-reminders-pixel';
    case 'vibrate':
      return 'lifelog-reminders-vibrate';
    case 'silent':
      return 'lifelog-reminders-silent';
    case 'default':
    case 'custom':
    default:
      return 'lifelog-reminders-default';
  }
}

export function getNativeSoundFileForSound(soundId: PulseAlertSoundId): string | boolean {
  switch (soundId) {
    case 'silent':
    case 'vibrate':
      return false;
    case 'gentle_chime':
      return 'gentle_chime.wav';
    case 'crisp_bell':
      return 'crisp_bell.wav';
    case 'pixel_ping':
      return 'pixel_ping.wav';
    case 'default':
    case 'custom':
    default:
      return true;
  }
}

let activePlayer: ReturnType<typeof createAudioPlayer> | null = null;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Plays a preview or foreground alert tone on Mobile with matching tactile haptics.
 */
export async function playMobilePulseAlertSound(
  soundId: PulseAlertSoundId,
  customAudioUri?: string | null
): Promise<void> {
  if (Platform.OS === 'web') return;

  if (soundId === 'silent') {
    return;
  }

  // Tactile pixel-pulse haptic pattern
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore on devices without haptic motor
  }

  if (soundId === 'vibrate') {
    setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }, 180);
    return;
  }

  try {
    if (releaseTimer) {
      clearTimeout(releaseTimer);
      releaseTimer = null;
    }
    if (activePlayer) {
      try {
        activePlayer.pause();
        activePlayer.remove();
      } catch {
        // Ignore cleanup errors
      }
      activePlayer = null;
    }

    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });

    const source =
      soundId === 'custom' && customAudioUri
        ? { uri: customAudioUri }
        : SOUND_ASSETS[soundId] ?? SOUND_ASSETS.default!;

    const player = createAudioPlayer(source);
    activePlayer = player;
    player.play();

    releaseTimer = setTimeout(() => {
      if (activePlayer === player) {
        try {
          player.remove();
        } catch {
          // Ignore
        }
        activePlayer = null;
      }
    }, 10_500);
  } catch {
    // Never crash UI if audio playback fails
  }
}

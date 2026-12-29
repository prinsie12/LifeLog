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
    description: 'Your recorded custom alert clip',
  },
] as const;

export const ALERT_REPEAT_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
  { value: 3, label: '3×' },
  { value: 5, label: '5×' },
  { value: 0, label: 'Loop' },
];

export const ALERT_DURATION_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 5, label: '5s' },
  { value: 10, label: '10s' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
];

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

export function normalizeAlertRepeatCount(value?: number | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  const rounded = Math.round(value);
  if (rounded < 0) return 1;
  return Math.min(10, rounded);
}

export function normalizeAlertDurationSeconds(value?: number | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 15;
  const rounded = Math.round(value);
  return Math.max(3, Math.min(60, rounded));
}

export function formatAlertRepeatLabel(repeatCount?: number | null): string {
  const n = normalizeAlertRepeatCount(repeatCount);
  return n === 0 ? 'Loop' : `${n}×`;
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

let activeStopper: (() => void) | null = null;

export function stopMobilePulseAlertSound(): void {
  if (activeStopper) {
    const fn = activeStopper;
    activeStopper = null;
    fn();
  }
}

export interface MobileRepeatingAlertOptions {
  soundId: PulseAlertSoundId;
  customAudioUri?: string | null;
  repeatCount?: number | null; // 0 = loop until maxDurationSeconds
  maxDurationSeconds?: number | null;
  onCycle?: (cycleIndex: number, repeatCount: number) => void;
  onFinish?: () => void;
}

/**
 * Plays a Mobile alert sound or recorded custom audio clip repeatedly up to
 * `repeatCount` (or looped when 0), capped strictly by `maxDurationSeconds`.
 */
export function startRepeatingMobilePulseAlertSound(
  options: MobileRepeatingAlertOptions
): { stop: () => void } {
  stopMobilePulseAlertSound();

  if (Platform.OS === 'web' || options.soundId === 'silent') {
    options.onFinish?.();
    return { stop: () => {} };
  }

  const repeatCount = normalizeAlertRepeatCount(options.repeatCount);
  const maxDurationMs = normalizeAlertDurationSeconds(options.maxDurationSeconds) * 1000;

  let stopped = false;
  let playCount = 0;
  let player: ReturnType<typeof createAudioPlayer> | null = null;
  let statusSub: { remove?: () => void } | null = null;
  let gapTimer: ReturnType<typeof setTimeout> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (gapTimer) {
      clearTimeout(gapTimer);
      gapTimer = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    try {
      statusSub?.remove?.();
    } catch {
      // Ignore listener removal errors
    }
    statusSub = null;
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // Ignore cleanup errors
      }
      player = null;
    }
    if (activeStopper === cleanup) {
      activeStopper = null;
    }
    options.onFinish?.();
  };

  activeStopper = cleanup;
  maxTimer = setTimeout(cleanup, maxDurationMs);

  const pulseHaptic = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  if (options.soundId === 'vibrate') {
    const runVibrate = () => {
      if (stopped) return;
      playCount += 1;
      options.onCycle?.(playCount, repeatCount);
      pulseHaptic();
      setTimeout(() => {
        if (!stopped) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        }
      }, 180);

      if (repeatCount > 0 && playCount >= repeatCount) {
        gapTimer = setTimeout(cleanup, 500);
        return;
      }
      gapTimer = setTimeout(runVibrate, 1100);
    };
    runVibrate();
    return { stop: cleanup };
  }

  void (async () => {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (stopped) return;

      const source =
        options.soundId === 'custom' && options.customAudioUri
          ? { uri: options.customAudioUri }
          : SOUND_ASSETS[options.soundId] ?? SOUND_ASSETS.default!;

      const nextPlayer = createAudioPlayer(source);
      if (stopped) {
        nextPlayer.remove();
        return;
      }
      player = nextPlayer;

      const triggerReplay = () => {
        if (stopped || !player) return;
        playCount += 1;
        options.onCycle?.(playCount, repeatCount);
        pulseHaptic();
        try {
          if (playCount > 1) {
            void player.seekTo(0);
          }
          player.play();
        } catch {
          cleanup();
        }
      };

      statusSub = nextPlayer.addListener('playbackStatusUpdate', (status) => {
        if (stopped) return;
        if (status.didJustFinish) {
          if (repeatCount > 0 && playCount >= repeatCount) {
            cleanup();
            return;
          }
          gapTimer = setTimeout(triggerReplay, 420);
        }
      });

      triggerReplay();
    } catch {
      cleanup();
    }
  })();

  return { stop: cleanup };
}

/**
 * Single-shot preview helper (1× play capped at 8s).
 */
export async function playMobilePulseAlertSound(
  soundId: PulseAlertSoundId,
  customAudioUri?: string | null
): Promise<void> {
  if (Platform.OS === 'web' || soundId === 'silent') return;
  startRepeatingMobilePulseAlertSound({
    soundId,
    customAudioUri,
    repeatCount: 1,
    maxDurationSeconds: 8,
  });
}

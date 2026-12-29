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
  audioUrl: string | null;
}

export const PULSE_ALERT_SOUNDS: readonly PulseAlertSoundOption[] = [
  {
    id: 'default',
    label: 'Standard Alert',
    description: 'Clean system reminder alert tone',
    audioUrl: '/sounds/crisp_bell.wav',
  },
  {
    id: 'gentle_chime',
    label: 'Gentle Chime',
    description: 'Soft harmonic chime for daily routines',
    audioUrl: '/sounds/gentle_chime.wav',
  },
  {
    id: 'crisp_bell',
    label: 'Crisp Bell',
    description: 'Clear resonant bell for events and deadlines',
    audioUrl: '/sounds/crisp_bell.wav',
  },
  {
    id: 'pixel_ping',
    label: 'Pixel Ping',
    description: 'Retro dot-matrix pulse chime',
    audioUrl: '/sounds/pixel_ping.wav',
  },
  {
    id: 'vibrate',
    label: 'Vibrate Only',
    description: 'Tactile vibration without audio',
    audioUrl: null,
  },
  {
    id: 'silent',
    label: 'Silent',
    description: 'Visual pixel alert only',
    audioUrl: null,
  },
  {
    id: 'custom',
    label: 'Custom Audio',
    description: 'Your recorded or uploaded alert clip',
    audioUrl: null,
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

export const PULSE_SOUND_IDS = new Set<PulseAlertSoundId>(
  PULSE_ALERT_SOUNDS.map((s) => s.id)
);

export function normalizePulseAlertSound(value?: string | null): PulseAlertSoundId {
  if (value && PULSE_SOUND_IDS.has(value as PulseAlertSoundId)) {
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

export function getPulseSoundLabel(id?: string | null): string {
  const normalized = normalizePulseAlertSound(id);
  return PULSE_ALERT_SOUNDS.find((s) => s.id === normalized)?.label ?? 'Standard Alert';
}

export const ALLOWED_CUSTOM_SOUND_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/webm',
  'audio/ogg',
]);

export const MAX_CUSTOM_SOUND_BYTES = 1_500_000; // 1.5 MB max for short alert clips

let activeStopper: (() => void) | null = null;

export function stopWebPulseAlertSound(): void {
  if (activeStopper) {
    const fn = activeStopper;
    activeStopper = null;
    fn();
  }
}

export interface RepeatingAlertPlaybackOptions {
  soundId: PulseAlertSoundId;
  customAudioUrl?: string | null;
  repeatCount?: number | null; // 0 = loop until maxDurationSeconds
  maxDurationSeconds?: number | null;
  onCycle?: (cycleIndex: number, repeatCount: number) => void;
  onFinish?: () => void;
}

/**
 * Plays a Web alert sound repeatedly up to `repeatCount` (or looped when 0)
 * capped cleanly by `maxDurationSeconds`, returning an immediate `stop()` handle.
 */
export function startRepeatingWebPulseAlertSound(
  options: RepeatingAlertPlaybackOptions
): { stop: () => void } {
  stopWebPulseAlertSound();

  if (typeof window === 'undefined' || options.soundId === 'silent') {
    options.onFinish?.();
    return { stop: () => {} };
  }

  const repeatCount = normalizeAlertRepeatCount(options.repeatCount);
  const maxDurationMs = normalizeAlertDurationSeconds(options.maxDurationSeconds) * 1000;

  let stopped = false;
  let playCount = 0;
  let currentAudio: HTMLAudioElement | null = null;
  let gapTimer: number | null = null;
  let maxTimer: number | null = null;

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (gapTimer !== null) {
      window.clearTimeout(gapTimer);
      gapTimer = null;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (currentAudio) {
      try {
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {
        // Ignore audio cleanup errors
      }
      currentAudio = null;
    }
    if (activeStopper === cleanup) {
      activeStopper = null;
    }
    options.onFinish?.();
  };

  activeStopper = cleanup;
  maxTimer = window.setTimeout(cleanup, maxDurationMs);

  const playSynthFallback = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = options.soundId === 'pixel_ping' ? 'square' : 'sine';
      osc.frequency.setValueAtTime(
        options.soundId === 'gentle_chime' ? 587.33 : 880,
        ctx.currentTime
      );
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
      return true;
    } catch {
      return false;
    }
  };

  const targetUrl =
    options.soundId === 'custom' && options.customAudioUrl
      ? options.customAudioUrl
      : PULSE_ALERT_SOUNDS.find((s) => s.id === options.soundId)?.audioUrl ??
        '/sounds/crisp_bell.wav';

  const scheduleNextCycle = (delayMs: number) => {
    if (stopped) return;
    if (repeatCount > 0 && playCount >= repeatCount) {
      cleanup();
      return;
    }
    gapTimer = window.setTimeout(runCycle, delayMs);
  };

  const runCycle = () => {
    if (stopped) return;
    playCount += 1;
    options.onCycle?.(playCount, repeatCount);

    if (options.soundId === 'vibrate') {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([140, 80, 140]);
        } catch {
          // Ignore unsupported vibrate
        }
      }
      scheduleNextCycle(950);
      return;
    }

    try {
      const audio = new Audio(targetUrl);
      audio.volume = 0.85;
      currentAudio = audio;
      audio.onended = () => {
        if (currentAudio === audio) currentAudio = null;
        scheduleNextCycle(420);
      };
      audio.onerror = () => {
        if (currentAudio === audio) currentAudio = null;
        playSynthFallback();
        scheduleNextCycle(750);
      };
      void audio.play().catch(() => {
        if (currentAudio === audio) currentAudio = null;
        playSynthFallback();
        scheduleNextCycle(750);
      });
    } catch {
      playSynthFallback();
      scheduleNextCycle(750);
    }
  };

  runCycle();
  return { stop: cleanup };
}

/**
 * Single-shot preview helper (1× play capped at 8s).
 */
export async function playWebPulseAlertSound(
  soundId: PulseAlertSoundId,
  customAudioUrl?: string | null
): Promise<boolean> {
  if (typeof window === 'undefined' || soundId === 'silent') return false;
  startRepeatingWebPulseAlertSound({
    soundId,
    customAudioUrl,
    repeatCount: 1,
    maxDurationSeconds: 8,
  });
  return true;
}

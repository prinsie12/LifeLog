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
    description: 'Your uploaded short alert clip',
    audioUrl: null,
  },
] as const;

export const PULSE_SOUND_IDS = new Set<PulseAlertSoundId>(
  PULSE_ALERT_SOUNDS.map((s) => s.id)
);

export function normalizePulseAlertSound(value?: string | null): PulseAlertSoundId {
  if (value && PULSE_SOUND_IDS.has(value as PulseAlertSoundId)) {
    return value as PulseAlertSoundId;
  }
  return 'default';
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

/**
 * Plays a Web alert sound cleanly (using bundled WAV files or a signed custom
 * clip URL, falling back gracefully to Web Audio API synthesis if needed).
 */
export async function playWebPulseAlertSound(
  soundId: PulseAlertSoundId,
  customAudioUrl?: string | null
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (soundId === 'silent') return false;

  if (soundId === 'vibrate') {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([120, 80, 120]);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  const targetUrl =
    soundId === 'custom' && customAudioUrl
      ? customAudioUrl
      : PULSE_ALERT_SOUNDS.find((s) => s.id === soundId)?.audioUrl ?? '/sounds/crisp_bell.wav';

  try {
    const audio = new Audio(targetUrl);
    audio.volume = 0.85;
    await audio.play();
    return true;
  } catch {
    // Graceful Web Audio API fallback (e.g. if asset blocked or autoplay restricted)
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = soundId === 'pixel_ping' ? 'square' : 'sine';
      osc.frequency.setValueAtTime(soundId === 'gentle_chime' ? 587.33 : 880, ctx.currentTime);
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
  }
}

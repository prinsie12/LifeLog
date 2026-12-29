'use client';

import * as React from 'react';
import { Check, Volume2, VolumeX, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { formatTimeInTimeZone } from '@/lib/dates/timeline-dates';
import {
  formatAlertRepeatLabel,
  getPulseSoundLabel,
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
  startRepeatingWebPulseAlertSound,
  stopWebPulseAlertSound,
} from '@/lib/pulse/alert-sounds';

/**
 * 4 stepped 11x11 retro monochrome dot-matrix pixel frames (ringing bell + waves).
 */
const PIXEL_FRAMES: readonly string[][] = [
  [
    '.....1.....',
    '....111....',
    '...11111...',
    '...11111...',
    '..1111111..',
    '..1111111..',
    '.111111111.',
    '.111111111.',
    '...........',
    '....111....',
    '.....1.....',
  ],
  [
    '....1......',
    '1..111.....',
    '1.11111....',
    '..11111...1',
    '.1111111..1',
    '.1111111...',
    '111111111..',
    '.11111111..',
    '...........',
    '...111.....',
    '....1......',
  ],
  [
    '1....1....1',
    '....111....',
    '...11111...',
    '1..11111..1',
    '..1111111..',
    '..1111111..',
    '.111111111.',
    '11111111111',
    '...........',
    '....111....',
    '1....1....1',
  ],
  [
    '......1....',
    '.....111..1',
    '....11111.1',
    '1...11111..',
    '1..1111111.',
    '...1111111.',
    '..111111111',
    '..11111111.',
    '...........',
    '.....111...',
    '......1....',
  ],
];

function PixelMatrixSvg() {
  const [frame, setFrame] = React.useState(0);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % PIXEL_FRAMES.length);
    }, 220);
    return () => window.clearInterval(timer);
  }, []);

  const grid = PIXEL_FRAMES[frame]!;

  return (
    <svg
      viewBox="0 0 43 43"
      className="size-11 shrink-0"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {grid.map((row, r) =>
        row.split('').map((cell, c) => (
          <rect
            key={`${r}-${c}`}
            x={c * 4}
            y={r * 4}
            width={3}
            height={3}
            rx={0.4}
            fill="currentColor"
            opacity={cell === '1' ? 1 : 0.1}
          />
        ))
      )}
    </svg>
  );
}

export function PixelPulseAlert() {
  const {
    state,
    activePixelAlert,
    dismissPixelAlert,
    completeReminder,
    snoozeReminder,
    markNotificationRead,
  } = useWorkspace();

  const [blinkOn, setBlinkOn] = React.useState(true);
  const [isPlayingSound, setIsPlayingSound] = React.useState(false);
  const [currentCycle, setCurrentCycle] = React.useState(0);

  React.useEffect(() => {
    if (!activePixelAlert) return;

    const soundId = normalizePulseAlertSound(
      activePixelAlert.alertSound ?? state.settings.defaultAlertSound
    );
    const customUrl = activePixelAlert.customSoundUrl ?? state.settings.customSoundUrl ?? null;
    const repeatCount = normalizeAlertRepeatCount(
      activePixelAlert.alertRepeatCount ?? state.settings.alertRepeatCount
    );
    const maxDurationSeconds = normalizeAlertDurationSeconds(
      activePixelAlert.alertDurationSeconds ?? state.settings.alertDurationSeconds
    );

    const handle = startRepeatingWebPulseAlertSound({
      soundId,
      customAudioUrl: customUrl,
      repeatCount,
      maxDurationSeconds,
      onCycle: (cycle) => {
        setIsPlayingSound(true);
        setCurrentCycle(cycle);
      },
      onFinish: () => setIsPlayingSound(false),
    });

    const blink = window.setInterval(() => setBlinkOn((v) => !v), 500);
    return () => {
      window.clearInterval(blink);
      handle.stop();
    };
  }, [
    activePixelAlert,
    state.settings.alertDurationSeconds,
    state.settings.alertRepeatCount,
    state.settings.customSoundUrl,
    state.settings.defaultAlertSound,
  ]);

  if (!activePixelAlert) return null;

  const soundId = normalizePulseAlertSound(
    activePixelAlert.alertSound ?? state.settings.defaultAlertSound
  );
  const soundLabel = getPulseSoundLabel(soundId);
  const repeatCount = normalizeAlertRepeatCount(
    activePixelAlert.alertRepeatCount ?? state.settings.alertRepeatCount
  );
  const durationSec = normalizeAlertDurationSeconds(
    activePixelAlert.alertDurationSeconds ?? state.settings.alertDurationSeconds
  );
  const repeatMeta =
    soundId === 'silent'
      ? 'Silent'
      : isPlayingSound && currentCycle > 0
        ? `${soundLabel} · ${repeatCount === 0 ? `Loop #${currentCycle}` : `${currentCycle}/${repeatCount}`} · ${durationSec}s`
        : `${soundLabel} · ${formatAlertRepeatLabel(repeatCount)} · ${durationSec}s`;

  const handleDone = () => {
    if (activePixelAlert.reminderId && !activePixelAlert.isPreview) {
      completeReminder(activePixelAlert.reminderId, true);
    }
    if (activePixelAlert.notificationId) {
      markNotificationRead(activePixelAlert.notificationId);
    }
    dismissPixelAlert();
  };

  const handleSnooze = () => {
    if (activePixelAlert.reminderId && !activePixelAlert.isPreview) {
      snoozeReminder(activePixelAlert.reminderId, 10);
    }
    if (activePixelAlert.notificationId) {
      markNotificationRead(activePixelAlert.notificationId);
    }
    dismissPixelAlert();
  };

  const handleDismiss = () => {
    if (activePixelAlert.notificationId) {
      markNotificationRead(activePixelAlert.notificationId);
    }
    dismissPixelAlert();
  };

  return (
    <div
      role="alertdialog"
      aria-label="LIFE PULSE reminder alert"
      className="fixed right-4 top-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border-2 border-ink bg-surface-elevated text-ink overflow-hidden transition-all duration-200"
    >
      {/* Dot-matrix header strip */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-2 rounded-[1px] bg-ink transition-opacity duration-150"
            style={{ opacity: blinkOn ? 1 : 0.25 }}
          />
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink">
            {activePixelAlert.isPreview ? 'LIFE PULSE · PREVIEW' : 'LIFE PULSE · DUE NOW'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-ink-muted">
            {formatTimeInTimeZone(activePixelAlert.scheduledAt, state.profile.timezone)}
          </span>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close alert"
            className="rounded p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main animated pixel matrix + message */}
      <div className="flex items-center gap-3.5 px-3.5 py-3.5">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-ink">
          <PixelMatrixSvg />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-bold tracking-tight text-ink line-clamp-2">
            {activePixelAlert.title}
          </p>
          {activePixelAlert.body && (
            <p className="text-xs text-ink-secondary line-clamp-2">{activePixelAlert.body}</p>
          )}
          <div className="flex items-center justify-between gap-2 pt-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Volume2 className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{repeatMeta}</span>
            </span>
            {isPlayingSound && (
              <button
                type="button"
                onClick={() => {
                  stopWebPulseAlertSound();
                  setIsPlayingSound(false);
                }}
                aria-label="Stop alert sound"
                className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-ink hover:bg-surface-muted cursor-pointer"
              >
                <VolumeX className="size-3" aria-hidden="true" />
                Stop
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 1-tap controls */}
      <div className="flex items-center gap-2 px-3.5 pb-3.5">
        <Button type="button" size="sm" className="flex-1" onClick={handleDone}>
          <Check className="size-3.5" aria-hidden="true" />
          <span>{activePixelAlert.isPreview ? 'Looks good' : 'Done'}</span>
        </Button>
        {!activePixelAlert.isPreview && (
          <Button type="button" variant="outline" size="sm" onClick={handleSnooze}>
            Snooze 10m
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={handleDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  );
}

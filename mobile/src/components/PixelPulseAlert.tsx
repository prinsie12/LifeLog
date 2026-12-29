import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  formatAlertRepeatLabel,
  getPulseSoundLabel,
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
  startRepeatingMobilePulseAlertSound,
  stopMobilePulseAlertSound,
} from '../lib/alert-sounds';
import { formatTime } from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';

/**
 * 4 stepped 11x11 monochrome pixel-matrix frames (Nothing / Teenage Engineering inspired):
 * Ringing retro pixel bell + radiating dot-matrix sound waves.
 */
const PIXEL_FRAMES: readonly string[][] = [
  // Frame 0: Centered pixel bell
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
  // Frame 1: Bell tilted left + left sound wave pixels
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
  // Frame 2: Centered bell + full corner pulse ring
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
  // Frame 3: Bell tilted right + right sound wave pixels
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

function PixelMatrixEmblem({ activeColor, gridColor }: { activeColor: string; gridColor: string }) {
  const [frameIdx, setFrameIdx] = React.useState(0);

  React.useEffect(() => {
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % PIXEL_FRAMES.length);
    }, 220);
    return () => clearInterval(id);
  }, []);

  const grid = PIXEL_FRAMES[frameIdx]!;

  return (
    <View style={styles.matrixGrid} accessibilityElementsHidden>
      {grid.map((row, r) => (
        <View key={r} style={styles.matrixRow}>
          {row.split('').map((cell, c) => (
            <View
              key={c}
              style={[
                styles.pixelCell,
                {
                  backgroundColor: cell === '1' ? activeColor : gridColor,
                },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function PixelPulseAlert() {
  const insets = useSafeAreaInsets();
  const {
    state,
    palette,
    activePixelAlert,
    dismissPixelAlert,
    completeReminder,
    snoozeReminder,
    markNotificationRead,
  } = useWorkspace();

  const slideAnim = React.useRef(new Animated.Value(-140)).current;
  const opacityAnim = React.useRef(new Animated.Value(0)).current;
  const [blinkOn, setBlinkOn] = React.useState(true);
  const [isPlayingSound, setIsPlayingSound] = React.useState(false);
  const [currentCycle, setCurrentCycle] = React.useState(0);

  React.useEffect(() => {
    if (!activePixelAlert) return;

    slideAnim.setValue(-120);
    opacityAnim.setValue(0);
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 0,
        damping: 16,
        stiffness: 180,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    const soundId = normalizePulseAlertSound(
      activePixelAlert.alertSound ?? state.settings.defaultAlertSound
    );
    const customUri =
      activePixelAlert.customSoundUrl ?? state.settings.customSoundUrl ?? null;
    const repeatCount = normalizeAlertRepeatCount(
      activePixelAlert.alertRepeatCount ?? state.settings.alertRepeatCount
    );
    const maxDurationSeconds = normalizeAlertDurationSeconds(
      activePixelAlert.alertDurationSeconds ?? state.settings.alertDurationSeconds
    );

    setIsPlayingSound(soundId !== 'silent');
    setCurrentCycle(0);

    const handle = startRepeatingMobilePulseAlertSound({
      soundId,
      customAudioUri: customUri,
      repeatCount,
      maxDurationSeconds,
      onCycle: (cycle) => setCurrentCycle(cycle),
      onFinish: () => setIsPlayingSound(false),
    });

    const blinkTimer = setInterval(() => setBlinkOn((v) => !v), 500);
    return () => {
      clearInterval(blinkTimer);
      handle.stop();
    };
  }, [
    activePixelAlert,
    opacityAnim,
    slideAnim,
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
  const playbackSummary =
    soundId === 'silent'
      ? 'SILENT'
      : isPlayingSound && currentCycle > 0
        ? `${soundLabel.toUpperCase()} · ${repeatCount === 0 ? `LOOP ${currentCycle}` : `${currentCycle}/${repeatCount}`} · ${durationSec}S`
        : `${soundLabel.toUpperCase()} · ${formatAlertRepeatLabel(repeatCount).toUpperCase()} · ${durationSec}S`;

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

  const pixelInactiveColor =
    palette.mode === 'dark' ? 'rgba(255,255,255,0.11)' : 'rgba(10,10,10,0.09)';

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlayWrap, { top: Math.max(12, insets.top + 8) }]}
    >
      <Animated.View
        style={[
          styles.alertCard,
          {
            backgroundColor: palette.surfaceElevated,
            borderColor: palette.ink,
            opacity: opacityAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        {/* Top Retro Dot-Matrix Status Strip */}
        <View style={[styles.statusStrip, { borderBottomColor: palette.line }]}>
          <View style={styles.statusLeft}>
            <View
              style={[
                styles.pixelPulseDot,
                { backgroundColor: blinkOn ? palette.ink : palette.lineStrong },
              ]}
            />
            <Text style={[styles.statusText, { color: palette.ink }]}>
              {activePixelAlert.isPreview ? 'LIFE PULSE · ALERT PREVIEW' : 'LIFE PULSE · DUE NOW'}
            </Text>
          </View>
          <View style={styles.statusRight}>
            <Text style={[styles.metaMono, { color: palette.inkMuted }]} numberOfLines={1}>
              {formatTime(activePixelAlert.scheduledAt)} · {playbackSummary}
            </Text>
          </View>
          {isPlayingSound && (
            <Pressable
              onPress={() => {
                stopMobilePulseAlertSound();
                setIsPlayingSound(false);
              }}
              hitSlop={8}
              accessibilityLabel="Mute alert sound"
              style={[styles.muteBtn, { borderColor: palette.lineStrong }]}
            >
              <Ionicons name="volume-mute-outline" size={13} color={palette.ink} />
            </Pressable>
          )}
        </View>

        {/* Pixel Matrix + Reminder Body */}
        <View style={styles.mainRow}>
          <View
            style={[
              styles.matrixBox,
              { backgroundColor: palette.canvas, borderColor: palette.line },
            ]}
          >
            <PixelMatrixEmblem activeColor={palette.ink} gridColor={pixelInactiveColor} />
          </View>

          <View style={styles.bodyCol}>
            <Text style={[styles.alertTitle, { color: palette.ink }]} numberOfLines={2}>
              {activePixelAlert.title}
            </Text>
            {!!activePixelAlert.body && (
              <Text style={[styles.alertBody, { color: palette.inkSecondary }]} numberOfLines={2}>
                {activePixelAlert.body}
              </Text>
            )}
          </View>
        </View>

        {/* Instant 1-Tap Actions */}
        <View style={styles.actionRow}>
          <Pressable
            onPress={handleDone}
            style={[styles.primaryAction, { backgroundColor: palette.accent }]}
          >
            <Ionicons name="checkmark" size={14} color={palette.accentForeground} />
            <Text style={[styles.primaryActionText, { color: palette.accentForeground }]}>
              {activePixelAlert.isPreview ? 'Looks good' : 'Done'}
            </Text>
          </Pressable>

          {!activePixelAlert.isPreview && (
            <Pressable
              onPress={handleSnooze}
              style={[
                styles.secondaryAction,
                { borderColor: palette.lineStrong, backgroundColor: palette.canvas },
              ]}
            >
              <Text style={[styles.secondaryActionText, { color: palette.ink }]}>Snooze 10m</Text>
            </Pressable>
          )}

          <Pressable
            onPress={handleDismiss}
            style={[
              styles.secondaryAction,
              { borderColor: palette.line, backgroundColor: palette.surfaceMuted },
            ]}
          >
            <Text style={[styles.secondaryActionText, { color: palette.inkSecondary }]}>
              Dismiss
            </Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 90,
  },
  alertCard: {
    borderWidth: 1.5,
    borderRadius: 16,
    overflow: 'hidden',
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  pixelPulseDot: {
    width: 7,
    height: 7,
    borderRadius: 1,
  },
  statusText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statusRight: {
    flexShrink: 1,
  },
  muteBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaMono: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '600',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 13,
    paddingTop: 12,
    paddingBottom: 12,
  },
  matrixBox: {
    width: 60,
    height: 60,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matrixGrid: {
    gap: 1.5,
  },
  matrixRow: {
    flexDirection: 'row',
    gap: 1.5,
  },
  pixelCell: {
    width: 3,
    height: 3,
    borderRadius: 0.5,
  },
  bodyCol: {
    flex: 1,
    gap: 4,
  },
  alertTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  alertBody: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingBottom: 12,
  },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 10,
    paddingVertical: 10,
  },
  primaryActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  secondaryAction: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
});

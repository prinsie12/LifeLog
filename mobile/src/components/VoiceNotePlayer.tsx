import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { formatDurationSeconds } from '../lib/dates';
import type { LifelogPalette } from '../theme/tokens';

interface VoiceNotePlayerProps {
  uri: string;
  fileName: string;
  durationSeconds?: number;
  palette: LifelogPalette;
  compact?: boolean;
  onRemove?: () => void;
}

export function VoiceNotePlayer({
  uri,
  fileName,
  durationSeconds,
  palette,
  compact = false,
  onRemove,
}: VoiceNotePlayerProps) {
  const player = useAudioPlayer(uri, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);

  const totalSec =
    status.duration && status.duration > 0 ? status.duration : (durationSeconds ?? 0);
  const currentSec = status.currentTime ?? 0;
  const progressPct = totalSec > 0 ? Math.min(100, Math.round((currentSec / totalSec) * 100)) : 0;

  const handleTogglePlay = async () => {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (status.playing) {
        player.pause();
      } else {
        if (totalSec > 0 && currentSec >= totalSec - 0.15) {
          await player.seekTo(0);
        }
        player.play();
      }
    } catch {
      // Safe fallback if local audio file is no longer accessible
    }
  };

  return (
    <View
      style={[
        styles.wrap,
        compact && styles.wrapCompact,
        {
          backgroundColor: palette.surface,
          borderColor: palette.line,
        },
      ]}
    >
      <Pressable
        onPress={handleTogglePlay}
        accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'}
        style={[styles.playBtn, { backgroundColor: palette.accent }]}
      >
        <Ionicons
          name={status.playing ? 'pause' : 'play'}
          size={15}
          color={palette.accentForeground}
        />
      </Pressable>

      <View style={styles.meta}>
        <View style={styles.topLine}>
          <Text style={[styles.name, { color: palette.ink }]} numberOfLines={1}>
            {fileName}
          </Text>
          <Text style={[styles.time, { color: palette.inkMuted }]}>
            {formatDurationSeconds(currentSec)} / {formatDurationSeconds(totalSec)}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: palette.surfaceMuted }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: palette.accent, width: `${progressPct}%` },
            ]}
          />
        </View>
      </View>

      {onRemove && (
        <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel="Remove voice note">
          <Ionicons name="trash-outline" size={16} color={palette.danger} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  wrapCompact: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  playBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, gap: 5 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 12.5, fontWeight: '700', flex: 1 },
  time: { fontSize: 11, fontWeight: '600' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
});

import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DateTimeField } from './DateTimeField';
import { formatShortDate, formatTime } from '../lib/dates';
import type { LifelogPalette } from '../theme/tokens';
import type { TimelineEntryItem } from '../types/domain';

interface RescheduleModalProps {
  entry: TimelineEntryItem | null;
  palette: LifelogPalette;
  onClose: () => void;
  onConfirm: (entryId: string, nextStartAtIso: string) => void;
}

/**
 * Explicit Reschedule sheet — LIFELOG never silently moves unfinished
 * activities; users explicitly pick a quick preset or exact custom date/time.
 */
export function RescheduleModal({
  entry,
  palette,
  onClose,
  onConfirm,
}: RescheduleModalProps) {
  const [targetDate, setTargetDate] = React.useState<Date>(() => new Date());

  React.useEffect(() => {
    if (!entry) return;
    const base = new Date();
    base.setDate(base.getDate() + 1);
    base.setHours(9, 0, 0, 0);
    setTargetDate(base);
  }, [entry]);

  if (!entry) return null;

  const setPreset = (preset: 'today6pm' | 'tomorrow9am' | 'nextWeek') => {
    const d = new Date();
    if (preset === 'today6pm') {
      d.setHours(18, 0, 0, 0);
    } else if (preset === 'tomorrow9am') {
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
    } else {
      d.setDate(d.getDate() + 7);
      d.setHours(9, 0, 0, 0);
    }
    setTargetDate(d);
  };

  return (
    <Modal visible={Boolean(entry)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.canvas, borderColor: palette.lineStrong },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: palette.accent }]}>EXPLICIT RESCHEDULE</Text>
              <Text style={[styles.title, { color: palette.ink }]} numberOfLines={2}>
                {entry.title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={20} color={palette.inkSecondary} />
            </Pressable>
          </View>

          <Text style={[styles.origNote, { color: palette.inkMuted }]}>
            Original schedule: {formatShortDate(entry.startAt)} · {formatTime(entry.startAt)}
          </Text>

          <View style={styles.presets}>
            <Pressable
              onPress={() => setPreset('today6pm')}
              style={[
                styles.presetChip,
                { borderColor: palette.line, backgroundColor: palette.surface },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>
                Today 6 PM
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPreset('tomorrow9am')}
              style={[
                styles.presetChip,
                { borderColor: palette.line, backgroundColor: palette.surface },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>
                Tomorrow 9 AM
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPreset('nextWeek')}
              style={[
                styles.presetChip,
                { borderColor: palette.line, backgroundColor: palette.surface },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>
                +1 Week
              </Text>
            </Pressable>
          </View>

          <DateTimeField
            label="Exact Date & Time"
            value={targetDate}
            onChange={setTargetDate}
            palette={palette}
            mode="datetime"
          />

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={[
                styles.cancelBtn,
                { borderColor: palette.line, backgroundColor: palette.surface },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: palette.inkSecondary }}>
                Keep original
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onConfirm(entry.id, targetDate.toISOString());
                onClose();
              }}
              style={[styles.confirmBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: palette.accentForeground }}>
                Confirm move
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  title: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  origNote: { fontSize: 12, fontWeight: '500' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  footer: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  confirmBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
});

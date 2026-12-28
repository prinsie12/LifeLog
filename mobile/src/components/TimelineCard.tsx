import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface } from './GlassSurface';
import { formatShortDate, formatTime } from '../lib/dates';
import { MONO_FONT, type LifelogPalette } from '../theme/tokens';
import type { TimelineEntryItem, TimelineEntryType } from '../types/domain';

export const TYPE_META: Record<
  TimelineEntryType,
  { label: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  memory: { label: 'Memory', icon: 'bookmark' },
  activity: { label: 'Activity', icon: 'checkmark-circle' },
  event: { label: 'Event', icon: 'calendar' },
  goal: { label: 'Goal', icon: 'flag' },
  reflection: { label: 'Reflection', icon: 'book' },
  milestone: { label: 'Milestone', icon: 'trophy' },
};

interface TimelineCardProps {
  entry: TimelineEntryItem;
  palette: LifelogPalette;
  horizon?: 'past' | 'present' | 'future';
  showDate?: boolean;
  onOpen: (id: string) => void;
  onToggleComplete?: (id: string) => void;
  onReschedule?: (entry: TimelineEntryItem) => void;
  onRestore?: (id: string) => void;
}

export function TimelineCard({
  entry,
  palette,
  horizon = 'present',
  showDate = false,
  onOpen,
  onToggleComplete,
  onReschedule,
  onRestore,
}: TimelineCardProps) {
  const meta = TYPE_META[entry.type];
  const colorSet = palette.typeColors[entry.type];
  const isCompleted = entry.status === 'completed';
  const isUnfinishedPast =
    horizon === 'past' &&
    entry.type === 'activity' &&
    !entry.archivedAt &&
    (entry.status === 'planned' || entry.status === 'in_progress');

  return (
    <Pressable onPress={() => onOpen(entry.id)} style={{ opacity: entry.archivedAt ? 0.7 : 1 }}>
      <GlassSurface
        palette={palette}
        radius={12}
        borderColor={isUnfinishedPast ? palette.lineStrong : undefined}
        contentStyle={styles.cardInner}
      >
        <View style={styles.row}>
          {entry.type === 'activity' && !entry.archivedAt && onToggleComplete ? (
            <Pressable
              onPress={() => onToggleComplete(entry.id)}
              hitSlop={10}
              style={[
                styles.checkbox,
                {
                  borderColor: isCompleted ? palette.accent : palette.lineStrong,
                  backgroundColor: isCompleted ? palette.accent : palette.canvas,
                },
              ]}
            >
              {isCompleted && (
                <Ionicons name="checkmark" size={14} color={palette.accentForeground} />
              )}
            </Pressable>
          ) : (
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colorSet.bg, borderColor: colorSet.border },
              ]}
            >
              <Ionicons name={meta.icon} size={13} color={colorSet.fg} />
            </View>
          )}

          <View style={styles.content}>
            <View style={styles.metaRow}>
              <Text style={[styles.timeText, { color: palette.inkMuted }]}>
                {showDate ? `${formatShortDate(entry.startAt)} · ` : ''}
                {formatTime(entry.startAt)}
              </Text>

              <View
                style={[
                  styles.pill,
                  { backgroundColor: colorSet.bg, borderColor: colorSet.border },
                ]}
              >
                <Text style={[styles.pillText, { color: colorSet.fg }]}>{meta.label}</Text>
              </View>

              {entry.status === 'in_progress' && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: palette.accentSoft, borderColor: palette.line },
                  ]}
                >
                  <Text style={[styles.pillText, { color: palette.accent }]}>In progress</Text>
                </View>
              )}

              {entry.status === 'skipped' && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                  ]}
                >
                  <Text style={[styles.pillText, { color: palette.warning }]}>Skipped</Text>
                </View>
              )}

              {entry.isDraft && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                  ]}
                >
                  <Text style={[styles.pillText, { color: palette.warning }]}>Draft</Text>
                </View>
              )}

              {isUnfinishedPast && (
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                  ]}
                >
                  <Text style={[styles.pillText, { color: palette.warning }]}>Carry-over</Text>
                </View>
              )}
            </View>

            <Text
              style={[
                styles.title,
                {
                  color:
                    isCompleted && entry.type === 'activity'
                      ? palette.inkMuted
                      : palette.ink,
                },
                isCompleted && entry.type === 'activity' && styles.strikethrough,
              ]}
              numberOfLines={2}
            >
              {entry.title}
            </Text>

            {!!entry.content && (
              <Text style={[styles.body, { color: palette.inkSecondary }]} numberOfLines={2}>
                {entry.content}
              </Text>
            )}

            {(entry.tags.length > 0 ||
              entry.attachments.length > 0 ||
              isUnfinishedPast ||
              entry.archivedAt) && (
              <View style={styles.footer}>
                <View style={styles.tagsWrap}>
                  {entry.tags.slice(0, 3).map((tag) => (
                    <View
                      key={tag}
                      style={[
                        styles.tagPill,
                        { backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Text style={[styles.tag, { color: palette.inkSecondary }]}>#{tag}</Text>
                    </View>
                  ))}
                  {entry.attachments.some((a) => a.kind === 'image') && (
                    <View style={styles.attIndicator}>
                      <Ionicons name="image-outline" size={12} color={palette.accent} />
                      <Text style={[styles.tag, { color: palette.accent, fontWeight: '700' }]}>
                        {entry.attachments.filter((a) => a.kind === 'image').length}
                      </Text>
                    </View>
                  )}
                  {entry.attachments.some((a) => a.kind === 'audio') && (
                    <View style={styles.attIndicator}>
                      <Ionicons name="mic-outline" size={12} color={palette.accent} />
                      <Text style={[styles.tag, { color: palette.accent, fontWeight: '700' }]}>
                        {entry.attachments.filter((a) => a.kind === 'audio').length}
                      </Text>
                    </View>
                  )}
                </View>

                {isUnfinishedPast && onReschedule && (
                  <Pressable
                    onPress={() => onReschedule(entry)}
                    style={[
                      styles.actionChip,
                      { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                    ]}
                  >
                    <Ionicons name="calendar-outline" size={12} color={palette.warning} />
                    <Text style={[styles.actionChipText, { color: palette.warning }]}>
                      Reschedule
                    </Text>
                  </Pressable>
                )}

                {entry.archivedAt && onRestore && (
                  <Pressable
                    onPress={() => onRestore(entry.id)}
                    style={[
                      styles.actionChip,
                      { backgroundColor: palette.accentSoft, borderColor: palette.line },
                    ]}
                  >
                    <Ionicons name="refresh-outline" size={12} color={palette.accent} />
                    <Text style={[styles.actionChipText, { color: palette.accent }]}>Restore</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        </View>
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cardInner: { padding: 14, position: 'relative' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  iconBadge: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  content: { flex: 1, gap: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  timeText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '600' },
  pill: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  pillText: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  title: { fontSize: 14.5, fontWeight: '700', lineHeight: 20, letterSpacing: -0.2 },
  strikethrough: { textDecorationLine: 'line-through' },
  body: { fontSize: 12.5, lineHeight: 18 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  tagsWrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1 },
  tagPill: { borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  tag: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '600' },
  attIndicator: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  actionChipText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700' },
});

import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface } from '../components/GlassSurface';
import { SectionHeader } from '../components/SectionHeader';
import { TimelineCard } from '../components/TimelineCard';
import { useWorkspace } from '../context/WorkspaceContext';
import { MONO_FONT } from '../theme/tokens';
import {
  buildCalendarGrid,
  formatGroupHeading,
  getDateKey,
  getHorizon,
  getRangeForView,
  parseDateKey,
  shiftAnchorKey,
} from '../lib/dates';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function CalendarScreen() {
  const {
    state,
    palette,
    openQuickCapture,
    openEntryDetail,
    toggleEntryComplete,
    jumpToTimelineDate,
  } = useWorkspace();

  const tz = state.profile.timezone;
  const todayKey = getDateKey(new Date(), tz);
  const [monthAnchor, setMonthAnchor] = React.useState(todayKey);
  const [selectedKey, setSelectedKey] = React.useState(todayKey);

  const monthRange = getRangeForView(monthAnchor, 'month');
  const grid = buildCalendarGrid(monthAnchor);

  const countsByDate = new Map<string, number>();
  for (const e of state.entries) {
    if (e.archivedAt) continue;
    const k = getDateKey(new Date(e.startAt), tz);
    countsByDate.set(k, (countsByDate.get(k) ?? 0) + 1);
  }

  const dayEntries = state.entries
    .filter((e) => !e.archivedAt && getDateKey(new Date(e.startAt), tz) === selectedKey)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>01 — CALENDAR</Text>
          <Text style={[styles.heading, { color: palette.ink }]}>{monthRange.label}</Text>
        </View>
        <GlassSurface palette={palette} radius={8} contentStyle={styles.navGroup}>
          <Pressable
            onPress={() => setMonthAnchor((k) => shiftAnchorKey(k, 'month', -1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={16} color={palette.ink} />
          </Pressable>
          <Pressable
            onPress={() => {
              setMonthAnchor(todayKey);
              setSelectedKey(todayKey);
            }}
            style={styles.navBtn}
          >
            <Text style={{ fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700', color: palette.ink }}>
              TODAY
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMonthAnchor((k) => shiftAnchorKey(k, 'month', 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-forward" size={16} color={palette.ink} />
          </Pressable>
        </GlassSurface>
      </View>

      <GlassSurface palette={palette} radius={14} strong contentStyle={styles.gridCard}>
        <View style={styles.weekRow}>
          {WEEKDAYS.map((day, idx) => (
            <Text key={idx} style={[styles.weekLabel, { color: palette.inkMuted }]}>
              {day}
            </Text>
          ))}
        </View>

        <View style={styles.cellsWrap}>
          {grid.map((cell) => {
            const count = countsByDate.get(cell.dateKey) ?? 0;
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedKey;
            return (
              <Pressable
                key={cell.dateKey}
                onPress={() => setSelectedKey(cell.dateKey)}
                style={[
                  styles.cell,
                  isSelected && !isToday && { backgroundColor: palette.accentSoft, borderRadius: 12 },
                ]}
              >
                <View
                  style={[
                    styles.dayNumCircle,
                    isToday && { backgroundColor: palette.accent },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 12.5,
                      fontWeight: isToday || isSelected ? '800' : '600',
                      color: isToday
                        ? palette.accentForeground
                        : isSelected
                          ? palette.ink
                          : cell.isCurrentMonth
                            ? palette.ink
                            : palette.inkMuted,
                    }}
                  >
                    {cell.dayNumber}
                  </Text>
                </View>
                <View style={styles.dotsRow}>
                  {Array.from({ length: Math.min(3, count) }).map((_, i) => (
                    <View
                      key={i}
                      style={[styles.dot, { backgroundColor: palette.accent }]}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>

      {/* 02 — Selected Day Agenda */}
      <View style={styles.agendaBlock}>
        <SectionHeader
          index="02"
          title={formatGroupHeading(selectedKey, todayKey)}
          palette={palette}
          right={
            <View style={styles.agendaActions}>
              <Pressable onPress={() => jumpToTimelineDate(selectedKey)}>
                <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', color: palette.inkMuted }}>
                  TIMELINE
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  openQuickCapture({
                    type: 'activity',
                    dateIso: parseDateKey(selectedKey).toISOString(),
                  })
                }
              >
                <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', color: palette.ink }}>
                  + ADD
                </Text>
              </Pressable>
            </View>
          }
        />

        {dayEntries.length === 0 ? (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.emptyAgenda}>
            <Text style={{ fontSize: 13, color: palette.inkMuted }}>
              No entries recorded on this date.
            </Text>
          </GlassSurface>
        ) : (
          <View style={styles.cardsStack}>
            {dayEntries.map((entry) => (
              <TimelineCard
                key={entry.id}
                entry={entry}
                palette={palette}
                horizon={getHorizon(selectedKey, todayKey)}
                onOpen={openEntryDetail}
                onToggleComplete={toggleEntryComplete}
              />
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 3 },
  navGroup: { flexDirection: 'row', alignItems: 'center', padding: 3 },
  navBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  gridCard: { padding: 12 },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekLabel: { fontFamily: MONO_FONT, flex: 1, textAlign: 'center', fontSize: 10.5, fontWeight: '700' },
  cellsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', alignItems: 'center', paddingVertical: 6, gap: 4 },
  dayNumCircle: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: { flexDirection: 'row', gap: 3, height: 5 },
  dot: { width: 4.5, height: 4.5, borderRadius: 2.25 },
  agendaBlock: { gap: 10 },
  agendaHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  agendaHeading: { fontSize: 14.5, fontWeight: '800', flex: 1 },
  agendaActions: { flexDirection: 'row', gap: 14 },
  emptyAgenda: { padding: 18, alignItems: 'center' },
  cardsStack: { gap: 10 },
});

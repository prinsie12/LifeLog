import React from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface } from '../components/GlassSurface';
import { OneLineCaptureBar } from '../components/OneLineCaptureBar';
import { RescheduleModal } from '../components/RescheduleModal';
import { SectionHeader } from '../components/SectionHeader';
import { TimelineCard } from '../components/TimelineCard';
import { useWorkspace } from '../context/WorkspaceContext';
import { MONO_FONT } from '../theme/tokens';
import {
  formatFullDate,
  formatRecurrence,
  formatShortDate,
  formatTime,
  getDateKey,
  getGreeting,
  getOnThisDayItems,
  getUnfinishedActivities,
} from '../lib/dates';
import type { TimelineEntryItem } from '../types/domain';

const LIFELOG_MASCOT = require('../../assets/lifelog-mascot.png');

export function HomeScreen() {
  const {
    cloudEnabled,
    state,
    palette,
    setActiveTab,
    jumpToTimelineDate,
    openQuickCapture,
    openReflection,
    openEntryDetail,
    toggleEntryComplete,
    rescheduleEntry,
    hideFromOnThisDay,
    unhideFromOnThisDay,
    completeReminder,
    snoozeReminder,
    loadSampleData,
  } = useWorkspace();

  const tz = state.profile.timezone;
  const now = new Date();
  const todayKey = getDateKey(now, tz);
  const greeting = getGreeting(now, tz);
  const fullDate = formatFullDate(now, tz);

  const activeEntries = state.entries.filter((e) => !e.archivedAt && !e.isDraft);
  const todayEntries = activeEntries
    .filter((e) => getDateKey(new Date(e.startAt), tz) === todayKey)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const todayActivities = todayEntries.filter((e) => e.type === 'activity');
  const todayDone = todayActivities.filter((e) => e.status === 'completed').length;
  const pct =
    todayActivities.length > 0 ? Math.round((todayDone / todayActivities.length) * 100) : 0;

  const unfinished = getUnfinishedActivities(state.entries, todayKey, tz);
  const onThisDay = getOnThisDayItems(state.entries, now, tz);
  const hiddenOnThisDay = getOnThisDayItems(
    state.entries.map((e) => ({ ...e, hiddenFromOnThisDay: false })),
    now,
    tz
  ).filter((item) => state.entries.some((raw) => raw.id === item.entry.id && raw.hiddenFromOnThisDay));
  const [showHiddenOtd, setShowHiddenOtd] = React.useState(false);
  const upcomingReminders = state.reminders
    .filter((r) => r.status === 'scheduled' || r.status === 'snoozed')
    .sort(
      (a, b) =>
        new Date(a.nextExecutionAt ?? a.scheduledAt).getTime() -
        new Date(b.nextExecutionAt ?? b.scheduledAt).getTime()
    );
  const nextReminder = upcomingReminders[0] ?? null;

  const memoriesCount = activeEntries.filter(
    (e) => e.type === 'memory' || e.type === 'reflection' || e.type === 'milestone'
  ).length;

  const recentMemories = activeEntries
    .filter((e) => e.type === 'memory' || e.type === 'reflection' || e.type === 'milestone')
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
    .slice(0, 3);

  const [rescheduleTarget, setRescheduleTarget] = React.useState<TimelineEntryItem | null>(null);
  const mascotBob = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(mascotBob, {
          toValue: -3,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(mascotBob, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [mascotBob]);

  const handleReschedule = (entry: TimelineEntryItem) => {
    setRescheduleTarget(entry);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Zero-style One-Line Capture Bar */}
      <OneLineCaptureBar />

      {/* Daily Overview Hero */}
      <GlassSurface palette={palette} radius={16} strong contentStyle={styles.heroPad}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.dateText, { color: palette.inkMuted }]}>
                {fullDate.toUpperCase()}
              </Text>
              <Text style={[styles.greetingTitle, { color: palette.ink }]}>
                {greeting}, {state.profile.displayName}
              </Text>
            </View>
            <Animated.View
              accessible
              accessibilityLabel="LIFELOG companion character"
              style={[styles.mascotWrap, { transform: [{ translateY: mascotBob }] }]}
            >
              <Image source={LIFELOG_MASCOT} style={styles.mascotImg} resizeMode="contain" />
            </Animated.View>
          </View>

          {/* Progress Bar */}
          <View style={styles.progressWrap}>
            <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: palette.accent,
                    width: `${todayActivities.length > 0 ? Math.max(pct, 6) : 0}%`,
                  },
                ]}
              />
            </View>
            <Text style={[styles.momentumText, { color: palette.inkSecondary }]}>
              {todayActivities.length === 0
                ? 'Plan your first activity or reminder to build momentum today.'
                : pct === 100
                  ? 'All planned activities completed — strong finish today.'
                  : `${todayDone} of ${todayActivities.length} completed · ${todayActivities.length - todayDone} remaining`}
            </Text>
          </View>

          {/* Next Reminder Spotlight inside Hero */}
          {nextReminder && (
            <View
              style={[
                styles.nextUpBox,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.line,
                },
              ]}
            >
              <View style={styles.nextUpHeader}>
                <View style={styles.nextUpLeft}>
                  <View style={[styles.pulseDot, { backgroundColor: palette.accent }]} />
                  <Text style={[styles.nextUpEyebrow, { color: palette.ink }]}>
                    NEXT · {formatTime(nextReminder.nextExecutionAt ?? nextReminder.scheduledAt)}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 10,
                    fontWeight: '700',
                    color: palette.inkMuted,
                  }}
                >
                  {formatRecurrence(nextReminder.recurrenceRule).toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.nextUpTitle, { color: palette.ink }]} numberOfLines={1}>
                {nextReminder.title}
              </Text>
              <View style={styles.nextUpActions}>
                <Pressable
                  onPress={() => completeReminder(nextReminder.id, true)}
                  style={[styles.miniPrimary, { backgroundColor: palette.accent }]}
                >
                  <Ionicons name="checkmark" size={13} color={palette.accentForeground} />
                  <Text
                    style={{
                      color: palette.accentForeground,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    Done
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => snoozeReminder(nextReminder.id, 15)}
                  style={[
                    styles.miniGlass,
                    { borderColor: palette.line, backgroundColor: palette.canvas },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      color: palette.ink,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    +15m
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setActiveTab('pulse')}
                  style={{ marginLeft: 'auto', paddingVertical: 4 }}
                >
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      color: palette.ink,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    ALL ({upcomingReminders.length}) →
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Action Pills */}
          <View style={styles.heroActions}>
            <Pressable
              onPress={() => openQuickCapture({ type: 'activity' })}
              style={[styles.heroPrimaryBtn, { flex: 1, backgroundColor: palette.accent }]}
            >
              <Ionicons name="add" size={16} color={palette.accentForeground} />
              <Text style={[styles.heroPrimaryText, { color: palette.accentForeground }]}>
                Quick Capture
              </Text>
            </Pressable>

            <Pressable
              onPress={openReflection}
              style={[
                styles.heroSecondaryBtn,
                { borderColor: palette.line, backgroundColor: palette.surface },
              ]}
            >
              <Ionicons name="book-outline" size={15} color={palette.ink} />
              <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '700' }}>Reflect</Text>
            </Pressable>
          </View>
      </GlassSurface>

      {/* Live Monochrome Stats Ribbon */}
      <View style={styles.ribbonRow}>
        <Pressable style={{ flex: 1 }} onPress={() => setActiveTab('timeline')}>
          <GlassSurface palette={palette} radius={12} contentStyle={styles.ribbonTile}>
            <Text style={[styles.ribbonVal, { color: palette.ink }]}>{todayEntries.length}</Text>
            <Text style={[styles.ribbonLbl, { color: palette.inkMuted }]}>TODAY</Text>
          </GlassSurface>
        </Pressable>

        <Pressable style={{ flex: 1 }} onPress={() => setActiveTab('pulse')}>
          <GlassSurface palette={palette} radius={12} contentStyle={styles.ribbonTile}>
            <Text style={[styles.ribbonVal, { color: palette.ink }]}>
              {upcomingReminders.length}
            </Text>
            <Text style={[styles.ribbonLbl, { color: palette.inkMuted }]}>REMINDERS</Text>
          </GlassSurface>
        </Pressable>

        <Pressable style={{ flex: 1 }} onPress={() => setActiveTab('vault')}>
          <GlassSurface palette={palette} radius={12} contentStyle={styles.ribbonTile}>
            <Text style={[styles.ribbonVal, { color: palette.ink }]}>{memoriesCount}</Text>
            <Text style={[styles.ribbonLbl, { color: palette.inkMuted }]}>MEMORIES</Text>
          </GlassSurface>
        </Pressable>
      </View>

      {/* Clean Opt-In Sample Starter for Brand-New Local Preview Workspace */}
      {state.entries.length === 0 && !cloudEnabled && (
        <GlassSurface palette={palette} radius={12} contentStyle={styles.welcomePad}>
          <Text style={[styles.welcomeTitle, { color: palette.ink }]}>
            Start your living record
          </Text>
          <Text style={[styles.welcomeSub, { color: palette.inkSecondary }]}>
            Every stat above comes from real items you capture. Tap + below to add your first entry,
            or load sample past/present/future items to explore.
          </Text>
          <Pressable
            onPress={loadSampleData}
            style={[styles.sampleBtn, { backgroundColor: palette.accent }]}
          >
            <Ionicons name="layers-outline" size={15} color={palette.accentForeground} />
            <Text style={{ color: palette.accentForeground, fontSize: 13, fontWeight: '700' }}>
              Load sample timeline
            </Text>
          </Pressable>
        </GlassSurface>
      )}

      {/* 02 — Today's Flow */}
      <View style={styles.section}>
        <SectionHeader
          index="02"
          title="Today's Flow"
          palette={palette}
          right={
            <Pressable onPress={() => setActiveTab('timeline')}>
              <Text style={[styles.monoLink, { color: palette.ink }]}>TIMELINE →</Text>
            </Pressable>
          }
        />

        {todayEntries.length === 0 ? (
          <GlassSurface palette={palette} radius={12} contentStyle={styles.emptyBox}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: palette.inkSecondary }}>
              Your day is open
            </Text>
            <Text style={{ fontSize: 12, color: palette.inkMuted, textAlign: 'center' }}>
              Tap the + button below to capture an activity, event, or quick note for today.
            </Text>
          </GlassSurface>
        ) : (
          <View style={styles.stack}>
            {todayEntries.map((entry) => (
              <TimelineCard
                key={entry.id}
                entry={entry}
                palette={palette}
                horizon="present"
                onOpen={openEntryDetail}
                onToggleComplete={toggleEntryComplete}
              />
            ))}
          </View>
        )}
      </View>

      {/* 03 — Unfinished Past Activities */}
      {unfinished.length > 0 && (
        <View style={styles.section}>
          <SectionHeader
            index="03"
            title={`Needs Action (${unfinished.length})`}
            palette={palette}
            right={
              <Text style={[styles.monoLink, { color: palette.inkMuted }]}>DATES PRESERVED</Text>
            }
          />
          <View style={styles.stack}>
            {unfinished.map((entry) => (
              <TimelineCard
                key={entry.id}
                entry={entry}
                palette={palette}
                horizon="past"
                showDate
                onOpen={openEntryDetail}
                onToggleComplete={toggleEntryComplete}
                onReschedule={handleReschedule}
              />
            ))}
          </View>
        </View>
      )}

      {/* 04 — On This Day */}
      <View style={styles.section}>
        <SectionHeader
          index={unfinished.length > 0 ? '04' : '03'}
          title="On This Day"
          palette={palette}
          right={<Text style={[styles.monoLink, { color: palette.inkMuted }]}>ARCHIVE</Text>}
        />

        {onThisDay.length === 0 ? (
          <GlassSurface palette={palette} radius={12} contentStyle={styles.emptyBox}>
            <Text style={{ fontSize: 12, color: palette.inkMuted, textAlign: 'center' }}>
              Real memories from earlier years on this exact calendar date resurface here.
            </Text>
          </GlassSurface>
        ) : (
          <View style={styles.stack}>
            {onThisDay.map(({ entry, yearsAgo }) => {
              const origKey = getDateKey(new Date(entry.startAt));
              return (
                <GlassSurface
                  key={entry.id}
                  palette={palette}
                  radius={12}
                  contentStyle={styles.otdCard}
                >
                  <View style={styles.sectionHeader}>
                    <View
                      style={[
                        styles.otdPill,
                        { backgroundColor: palette.accent },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 10,
                          fontWeight: '700',
                          color: palette.accentForeground,
                        }}
                      >
                        {yearsAgo === 1 ? '1 YEAR AGO' : `${yearsAgo} YEARS AGO`}
                      </Text>
                    </View>
                    <Pressable onPress={() => hideFromOnThisDay(entry.id)}>
                      <Text
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 10.5,
                          fontWeight: '600',
                          color: palette.inkMuted,
                        }}
                      >
                        HIDE
                      </Text>
                    </Pressable>
                  </View>
                  <Pressable onPress={() => openEntryDetail(entry.id)}>
                    <Text style={[styles.otdTitle, { color: palette.ink }]}>{entry.title}</Text>
                    {!!entry.content && (
                      <Text
                        style={{
                          fontSize: 12.5,
                          lineHeight: 18,
                          color: palette.inkSecondary,
                          marginTop: 3,
                        }}
                        numberOfLines={2}
                      >
                        {entry.content}
                      </Text>
                    )}
                  </Pressable>
                  <View style={styles.otdFooter}>
                    <Pressable onPress={() => openEntryDetail(entry.id)}>
                      <Text style={[styles.monoLink, { color: palette.ink }]}>REVISIT →</Text>
                    </Pressable>
                    <Pressable onPress={() => jumpToTimelineDate(origKey)}>
                      <Text style={[styles.monoLink, { color: palette.inkMuted }]}>{origKey}</Text>
                    </Pressable>
                  </View>
                </GlassSurface>
              );
            })}
          </View>
        )}

        {hiddenOnThisDay.length > 0 && (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Pressable onPress={() => setShowHiddenOtd((v) => !v)}>
              <Text style={[styles.monoLink, { color: palette.inkMuted }]}>
                {showHiddenOtd
                  ? `HIDE HIDDEN (${hiddenOnThisDay.length})`
                  : `SHOW HIDDEN (${hiddenOnThisDay.length})`}
              </Text>
            </Pressable>
            {showHiddenOtd &&
              hiddenOnThisDay.map(({ entry, yearsAgo }) => (
                <GlassSurface key={entry.id} palette={palette} radius={10} contentStyle={styles.otdCard}>
                  <View style={styles.sectionHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: palette.inkSecondary }}>
                        {entry.title}
                      </Text>
                      <Text style={{ fontFamily: MONO_FONT, fontSize: 10, color: palette.inkMuted }}>
                        {yearsAgo === 1 ? '1 year ago' : `${yearsAgo} years ago`}
                      </Text>
                    </View>
                    <Pressable onPress={() => unhideFromOnThisDay(entry.id)}>
                      <Text style={[styles.monoLink, { color: palette.ink }]}>RESTORE</Text>
                    </Pressable>
                  </View>
                </GlassSurface>
              ))}
          </View>
        )}
      </View>

      {/* 05 — Recent Memories */}
      {recentMemories.length > 0 && (
        <View style={styles.section}>
          <SectionHeader
            index={unfinished.length > 0 ? '05' : '04'}
            title="Recent Memories"
            palette={palette}
            right={
              <Pressable onPress={() => setActiveTab('vault')}>
                <Text style={[styles.monoLink, { color: palette.ink }]}>VAULT →</Text>
              </Pressable>
            }
          />
          <GlassSurface palette={palette} radius={12} contentStyle={{ paddingVertical: 2 }}>
            {recentMemories.map((mem, idx) => (
              <Pressable
                key={mem.id}
                onPress={() => openEntryDetail(mem.id)}
                style={[
                  styles.recentRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}
                    numberOfLines={1}
                  >
                    {mem.title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 10.5,
                      color: palette.inkMuted,
                      marginTop: 2,
                    }}
                  >
                    {formatShortDate(mem.startAt)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color={palette.inkMuted} />
              </Pressable>
            ))}
          </GlassSurface>
        </View>
      )}

      <RescheduleModal
        entry={rescheduleTarget}
        palette={palette}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={rescheduleEntry}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 20 },
  heroPad: { padding: 16, gap: 14 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dateText: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700', letterSpacing: 1.1 },
  greetingTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  mascotWrap: {
    width: 82,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotImg: {
    width: 82,
    height: 68,
  },
  progressWrap: { gap: 7 },
  progressTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  momentumText: { fontSize: 12, fontWeight: '500' },
  nextUpBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  nextUpHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nextUpLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pulseDot: { width: 6, height: 6, borderRadius: 3 },
  nextUpEyebrow: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700', letterSpacing: 0.7 },
  nextUpTitle: { fontSize: 14, fontWeight: '700' },
  nextUpActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  miniPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  miniGlass: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  heroActions: { flexDirection: 'row', gap: 8 },
  heroPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 8,
    paddingVertical: 11,
  },
  heroPrimaryText: { fontSize: 13.5, fontWeight: '700' },
  heroSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  ribbonRow: { flexDirection: 'row', gap: 8 },
  ribbonTile: { paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center', gap: 3 },
  ribbonVal: { fontFamily: MONO_FONT, fontSize: 20, fontWeight: '800' },
  ribbonLbl: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.8 },
  monoLink: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.6 },
  welcomePad: { padding: 16, gap: 10 },
  welcomeTitle: { fontSize: 15.5, fontWeight: '800' },
  welcomeSub: { fontSize: 13, lineHeight: 19 },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 2,
  },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  emptyBox: { padding: 18, alignItems: 'center', gap: 4 },
  stack: { gap: 8 },
  otdCard: { padding: 14, gap: 8 },
  otdPill: { borderRadius: 5, paddingHorizontal: 8, paddingVertical: 3 },
  otdTitle: { fontSize: 14.5, fontWeight: '700' },
  otdFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
});

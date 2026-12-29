import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface } from '../components/GlassSurface';
import { OneLineCaptureBar } from '../components/OneLineCaptureBar';
import { RescheduleModal } from '../components/RescheduleModal';
import { TimelineCard } from '../components/TimelineCard';
import { useWorkspace } from '../context/WorkspaceContext';
import { searchMobileTimelineEntries } from '../lib/cloud-sync';
import { MONO_FONT } from '../theme/tokens';
import {
  formatGroupHeading,
  getDateKey,
  getHorizon,
  getRangeForView,
  parseDateKey,
  shiftAnchorKey,
} from '../lib/dates';
import type {
  TimelineEntryItem,
  TimelineEntryStatus,
  TimelineEntryType,
  TimelineViewMode,
} from '../types/domain';

const VIEW_MODES: Array<{ value: TimelineViewMode; label: string }> = [
  { value: 'all', label: 'Stream' },
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

const TYPE_FILTERS: Array<{ value: 'all' | TimelineEntryType; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'activity', label: 'Activities' },
  { value: 'memory', label: 'Memories' },
  { value: 'event', label: 'Events' },
  { value: 'goal', label: 'Goals' },
  { value: 'milestone', label: 'Milestones' },
  { value: 'reflection', label: 'Reflections' },
];

const STATUS_FILTERS: Array<{ value: 'all' | Exclude<TimelineEntryStatus, 'archived'>; label: string }> = [
  { value: 'all', label: 'Any status' },
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'skipped', label: 'Skipped' },
];

export function TimelineScreen() {
  const {
    cloudEnabled,
    state,
    palette,
    timelineJumpDateKey,
    clearTimelineJumpDate,
    openQuickCapture,
    openEntryDetail,
    toggleEntryComplete,
    rescheduleEntry,
    restoreEntry,
    loadSampleData,
  } = useWorkspace();

  const tz = state.profile.timezone;
  const todayKey = getDateKey(new Date(), tz);
  const [viewMode, setViewMode] = React.useState<TimelineViewMode>('all');
  const [anchorKey, setAnchorKey] = React.useState(todayKey);
  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<'all' | TimelineEntryType>('all');
  const [statusFilter, setStatusFilter] = React.useState<
    'all' | Exclude<TimelineEntryStatus, 'archived'>
  >('all');
  const [draftsOnly, setDraftsOnly] = React.useState(false);
  const [showArchived, setShowArchived] = React.useState(false);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<TimelineEntryItem | null>(null);
  const [ftsState, setFtsState] = React.useState<{
    query: string;
    ids: Set<string>;
  } | null>(null);

  React.useEffect(() => {
    const trimmed = search.trim();
    if (!cloudEnabled || !state.signedIn || trimmed.length < 2) {
      setFtsState(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      void searchMobileTimelineEntries(trimmed)
        .then((ids) => {
          if (!active) return;
          setFtsState(ids ? { query: trimmed, ids: new Set(ids) } : null);
        })
        .catch(() => {
          if (active) setFtsState(null);
        });
    }, 240);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [cloudEnabled, state.signedIn, search]);

  React.useEffect(() => {
    if (timelineJumpDateKey) {
      setAnchorKey(timelineJumpDateKey);
      setViewMode('day');
      clearTimelineJumpDate();
    }
  }, [timelineJumpDateKey, clearTimelineJumpDate]);

  const range = getRangeForView(anchorKey, viewMode);
  const trimmedSearch = search.trim();
  const activeFtsIds = ftsState && ftsState.query === trimmedSearch ? ftsState.ids : null;

  const filtered = state.entries.filter((entry) => {
    if (!showArchived && entry.archivedAt) return false;
    if (draftsOnly && !entry.isDraft) return false;
    if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
    if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
    const key = getDateKey(new Date(entry.startAt), tz);
    if (key < range.startKey || key > range.endKey) return false;
    if (trimmedSearch) {
      if (activeFtsIds) {
        return activeFtsIds.has(entry.id);
      }
      const q = trimmedSearch.toLowerCase();
      const hay = [entry.title, entry.content, entry.collection ?? '', ...entry.tags]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const groupsMap = new Map<string, TimelineEntryItem[]>();
  for (const item of filtered) {
    const key = getDateKey(new Date(item.startAt), tz);
    const list = groupsMap.get(key) ?? [];
    list.push(item);
    groupsMap.set(key, list);
  }

  const groups = Array.from(groupsMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dateKey, items]) => ({
      dateKey,
      horizon: getHorizon(dateKey, todayKey),
      heading: formatGroupHeading(dateKey, todayKey),
      items: [...items].sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      ),
    }));

  const handleReschedulePrompt = (entry: TimelineEntryItem) => {
    setRescheduleTarget(entry);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>01 — LIVING TIMELINE</Text>
          <Text style={[styles.heading, { color: palette.ink }]}>Past · Present · Future</Text>
        </View>
        <Pressable onPress={() => setAnchorKey(todayKey)}>
          <GlassSurface palette={palette} radius={8} contentStyle={styles.todayBtnInner}>
            <Ionicons name="locate" size={13} color={palette.ink} />
            <Text style={{ fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700', color: palette.ink }}>
              TODAY
            </Text>
          </GlassSurface>
        </Pressable>
      </View>

      {/* Zero-style One-Line Capture Bar */}
      <OneLineCaptureBar />

      {/* Monochrome Granularity Switcher */}
      <GlassSurface palette={palette} radius={10} contentStyle={styles.segment}>
        {VIEW_MODES.map((m) => {
          const active = viewMode === m.value;
          return (
            <Pressable
              key={m.value}
              onPress={() => setViewMode(m.value)}
              style={[
                styles.segmentBtn,
                active && { backgroundColor: palette.accent },
              ]}
            >
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 11,
                  fontWeight: '700',
                  color: active ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>

      {viewMode !== 'all' && (
        <GlassSurface palette={palette} radius={14} contentStyle={styles.navRangeRow}>
          <Pressable
            onPress={() => setAnchorKey((k) => shiftAnchorKey(k, viewMode, -1))}
            style={styles.navTap}
          >
            <Ionicons name="chevron-back" size={18} color={palette.ink} />
          </Pressable>
          <Text style={[styles.rangeLabel, { color: palette.ink }]}>{range.label}</Text>
          <Pressable
            onPress={() => setAnchorKey((k) => shiftAnchorKey(k, viewMode, 1))}
            style={styles.navTap}
          >
            <Ionicons name="chevron-forward" size={18} color={palette.ink} />
          </Pressable>
        </GlassSurface>
      )}

      {/* Search & Archive */}
      <View style={styles.searchRow}>
        <GlassSurface palette={palette} radius={14} style={{ flex: 1 }} contentStyle={styles.searchInner}>
          <Ionicons name="search-outline" size={16} color={palette.inkMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search timeline, #tags..."
            placeholderTextColor={palette.inkMuted}
            style={[styles.searchInput, { color: palette.ink }]}
          />
        </GlassSurface>
        <Pressable onPress={() => setShowArchived((v) => !v)}>
          <GlassSurface
            palette={palette}
            radius={14}
            borderColor={showArchived ? palette.accent : undefined}
            contentStyle={styles.archiveBtn}
          >
            <Ionicons
              name="archive-outline"
              size={18}
              color={showArchived ? palette.accent : palette.inkSecondary}
            />
          </GlassSurface>
        </Pressable>
      </View>

      {/* Monochrome Type Filter Pills (Inversion Contrast) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {TYPE_FILTERS.map((f) => {
          const active = typeFilter === f.value;
          return (
            <Pressable
              key={f.value}
              onPress={() => setTypeFilter(f.value)}
              style={[
                styles.filterChip,
                {
                  borderColor: active ? palette.accent : palette.line,
                  backgroundColor: active ? palette.accent : palette.surfaceElevated,
                },
              ]}
            >
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 11,
                  fontWeight: '700',
                  color: active ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                {f.label.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Status Filter + Drafts Only */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {STATUS_FILTERS.map((s) => {
          const active = statusFilter === s.value;
          return (
            <Pressable
              key={s.value}
              onPress={() => setStatusFilter(s.value)}
              style={[
                styles.statusChip,
                {
                  borderColor: active ? palette.accent : palette.line,
                  backgroundColor: active ? palette.accent : palette.surface,
                },
              ]}
            >
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: active ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                {s.label}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => setDraftsOnly((v) => !v)}
          style={[
            styles.statusChip,
            {
              borderColor: draftsOnly ? palette.accent : palette.line,
              backgroundColor: draftsOnly ? palette.accent : palette.surface,
            },
          ]}
        >
          <Text
            style={{
              fontFamily: MONO_FONT,
              fontSize: 10.5,
              fontWeight: '700',
              color: draftsOnly ? palette.accentForeground : palette.inkSecondary,
            }}
          >
            Drafts only
          </Text>
        </Pressable>
      </ScrollView>

      {/* Living Timeline Spine */}
      {groups.length === 0 ? (
        <GlassSurface palette={palette} radius={14} contentStyle={styles.emptyCard}>
          <View style={[styles.emptyIcon, { backgroundColor: palette.accent }]}>
            <Ionicons name="time" size={22} color={palette.accentForeground} />
          </View>
          <Text style={[styles.emptyTitle, { color: palette.ink }]}>
            {state.entries.length === 0 ? 'Your timeline is ready' : 'No matching entries'}
          </Text>
          <Text style={[styles.emptySub, { color: palette.inkSecondary }]}>
            {state.entries.length === 0
              ? 'Tap + below to add a memory or activity, or load sample entries to explore past, present, and future.'
              : 'Switch back to Stream view or clear your search filter.'}
          </Text>
          <View style={styles.emptyActions}>
            <Pressable
              onPress={() => openQuickCapture()}
              style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={{ color: palette.accentForeground, fontSize: 13, fontWeight: '700' }}>
                Capture entry
              </Text>
            </Pressable>
            {state.entries.length === 0 && !cloudEnabled && (
              <Pressable
                onPress={loadSampleData}
                style={[
                  styles.outlineBtn,
                  { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                ]}
              >
                <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '700' }}>
                  Load sample
                </Text>
              </Pressable>
            )}
          </View>
        </GlassSurface>
      ) : (
        <View style={[styles.spine, { borderLeftColor: palette.timelineRail }]}>
          {groups.map((group) => (
            <View key={group.dateKey} style={styles.groupBlock}>
              {/* Crisp Horizon Node */}
              <View
                style={[
                  styles.nodeDot,
                  {
                    backgroundColor:
                      group.horizon === 'present'
                        ? palette.timelinePresent
                        : group.horizon === 'past'
                          ? palette.timelinePast
                          : palette.canvas,
                    borderColor:
                      group.horizon === 'future' ? palette.timelineFuture : palette.canvas,
                  },
                ]}
              />

              <View style={styles.groupHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text
                    style={[
                      styles.groupHeading,
                      { color: group.horizon === 'present' ? palette.accent : palette.ink },
                    ]}
                  >
                    {group.heading}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    openQuickCapture({ dateIso: parseDateKey(group.dateKey).toISOString() })
                  }
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: palette.accent }}>
                    + Add
                  </Text>
                </Pressable>
              </View>

              <View style={styles.cardsStack}>
                {group.items.map((entry) => (
                  <TimelineCard
                    key={entry.id}
                    entry={entry}
                    palette={palette}
                    horizon={group.horizon}
                    onOpen={openEntryDetail}
                    onToggleComplete={toggleEntryComplete}
                    onReschedule={handleReschedulePrompt}
                    onRestore={restoreEntry}
                  />
                ))}
              </View>
            </View>
          ))}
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
  scroll: { padding: 16, paddingBottom: 120, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 3 },
  todayBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  segment: { flexDirection: 'row', padding: 3, gap: 3 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 7 },
  navRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  navTap: { padding: 6 },
  rangeLabel: { fontFamily: MONO_FONT, fontSize: 12.5, fontWeight: '700' },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 14 },
  archiveBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  filterRow: { gap: 6, paddingVertical: 2 },
  filterChip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  statusChip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 5 },
  emptyCard: { padding: 24, alignItems: 'center', gap: 10, marginTop: 6 },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  primaryBtn: { borderRadius: 8, paddingHorizontal: 15, paddingVertical: 10 },
  outlineBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 },
  spine: { marginLeft: 8, borderLeftWidth: 1, paddingLeft: 18, gap: 22, marginTop: 6 },
  groupBlock: { position: 'relative', gap: 10 },
  nodeDot: {
    position: 'absolute',
    left: -24,
    top: 3,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
  },
  groupHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  groupHeading: { fontFamily: MONO_FONT, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.4 },
  cardsStack: { gap: 8 },
});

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
  const [filtersOpen, setFiltersOpen] = React.useState(false);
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

  const activeFilterCount =
    (trimmedSearch ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (draftsOnly ? 1 : 0) +
    (showArchived ? 1 : 0);

  const clearAllFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setDraftsOnly(false);
    setShowArchived(false);
  };

  const handleReschedulePrompt = (entry: TimelineEntryItem) => {
    setRescheduleTarget(entry);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Row 1: Clean Granularity Switcher + Compact Search/Filter Toggle */}
      <View style={styles.toolbarRow}>
        <View style={[styles.segment, { backgroundColor: palette.surfaceMuted }]}>
          {VIEW_MODES.map((m) => {
            const active = viewMode === m.value;
            return (
              <Pressable
                key={m.value}
                onPress={() => setViewMode(m.value)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: palette.surfaceElevated },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: active ? '700' : '500',
                    color: active ? palette.ink : palette.inkMuted,
                  }}
                >
                  {m.value === 'all' ? 'All' : m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setFiltersOpen((v) => !v)}
          accessibilityLabel="Toggle search and filters"
          style={[
            styles.filterToggleBtn,
            {
              borderColor:
                filtersOpen || activeFilterCount > 0 ? palette.accent : palette.line,
              backgroundColor:
                filtersOpen || activeFilterCount > 0
                  ? palette.surfaceMuted
                  : palette.surface,
            },
          ]}
        >
          <Ionicons
            name={filtersOpen ? 'close' : 'options-outline'}
            size={17}
            color={palette.ink}
          />
          {activeFilterCount > 0 && !filtersOpen && (
            <View style={[styles.filterBadgeDot, { backgroundColor: palette.accent }]} />
          )}
        </Pressable>
      </View>

      {/* Date Range Navigator (only shown for Day / Week / Month / Year) */}
      {viewMode !== 'all' && (
        <View
          style={[
            styles.navRangeRow,
            { borderColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <Pressable
            onPress={() => setAnchorKey((k) => shiftAnchorKey(k, viewMode, -1))}
            style={styles.navTap}
          >
            <Ionicons name="chevron-back" size={18} color={palette.ink} />
          </Pressable>
          <Text style={[styles.rangeLabel, { color: palette.ink }]}>{range.label}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {anchorKey !== todayKey && (
              <Pressable
                onPress={() => setAnchorKey(todayKey)}
                style={[styles.todayPill, { backgroundColor: palette.surfaceMuted }]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: palette.ink }}>Today</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => setAnchorKey((k) => shiftAnchorKey(k, viewMode, 1))}
              style={styles.navTap}
            >
              <Ionicons name="chevron-forward" size={18} color={palette.ink} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Quiet One-Line Capture Bar */}
      <OneLineCaptureBar />

      {/* Active Filter Summary Pill when panel is collapsed */}
      {!filtersOpen && activeFilterCount > 0 && (
        <View
          style={[
            styles.activeSummaryRow,
            { borderColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <Text style={{ fontSize: 12.5, color: palette.inkSecondary, flex: 1 }} numberOfLines={1}>
            {[
              trimmedSearch ? `"${trimmedSearch}"` : null,
              typeFilter !== 'all'
                ? TYPE_FILTERS.find((f) => f.value === typeFilter)?.label
                : null,
              statusFilter !== 'all'
                ? STATUS_FILTERS.find((s) => s.value === statusFilter)?.label
                : null,
              draftsOnly ? 'Drafts' : null,
              showArchived ? 'Archived' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Pressable onPress={clearAllFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>Clear</Text>
          </Pressable>
        </View>
      )}

      {/* Collapsible Search & Filter Drawer (hidden by default for calm reading) */}
      {filtersOpen && (
        <View
          style={[
            styles.filterDrawer,
            { borderColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <View
            style={[
              styles.searchInner,
              { borderColor: palette.line, backgroundColor: palette.canvas },
            ]}
          >
            <Ionicons name="search-outline" size={16} color={palette.inkMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search memories, #tags..."
              placeholderTextColor={palette.inkMuted}
              style={[styles.searchInput, { color: palette.ink }]}
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={palette.inkMuted} />
              </Pressable>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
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
                      backgroundColor: active ? palette.accent : palette.canvas,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: active ? '700' : '500',
                      color: active ? palette.accentForeground : palette.inkSecondary,
                    }}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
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
                      backgroundColor: active ? palette.accent : palette.canvas,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: active ? '700' : '500',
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
                  backgroundColor: draftsOnly ? palette.accent : palette.canvas,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: draftsOnly ? '700' : '500',
                  color: draftsOnly ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                Drafts
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowArchived((v) => !v)}
              style={[
                styles.statusChip,
                {
                  borderColor: showArchived ? palette.accent : palette.line,
                  backgroundColor: showArchived ? palette.accent : palette.canvas,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: showArchived ? '700' : '500',
                  color: showArchived ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                Archived
              </Text>
            </Pressable>
          </ScrollView>

          {activeFilterCount > 0 && (
            <Pressable onPress={clearAllFilters} style={{ alignSelf: 'flex-end' }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.inkSecondary }}>
                Reset filters
              </Text>
            </Pressable>
          )}
        </View>
      )}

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
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  segment: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  filterToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBadgeDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  navRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  navTap: { padding: 6 },
  todayPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  rangeLabel: { fontSize: 13.5, fontWeight: '700' },
  activeSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  filterDrawer: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  searchInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 14 },
  filterRow: { gap: 6, paddingVertical: 1 },
  filterChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6 },
  statusChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  emptyCard: { padding: 28, alignItems: 'center', gap: 10, marginTop: 8 },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13.5, textAlign: 'center', lineHeight: 20, maxWidth: 260 },
  emptyActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  primaryBtn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11 },
  outlineBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11 },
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

import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DateTimeField } from '../components/DateTimeField';
import { GlassSurface } from '../components/GlassSurface';
import { VoiceNotePlayer } from '../components/VoiceNotePlayer';
import { useWorkspace } from '../context/WorkspaceContext';
import { searchMobileTimelineEntries } from '../lib/cloud-sync';
import {
  formatShortDate,
  getDateKey,
  matchesVaultDateRange,
  type VaultDatePreset,
} from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';

type VaultMediaFilter = 'all' | 'photo' | 'audio' | 'written';
type VaultLayout = 'gallery' | 'list';

const DATE_PRESETS: Array<{ value: VaultDatePreset; label: string }> = [
  { value: 'all', label: 'All dates' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom' },
];

export function VaultScreen() {
  const { cloudEnabled, state, palette, openQuickCapture, openEntryDetail } = useWorkspace();
  const tz = state.profile.timezone;
  const [layout, setLayout] = React.useState<VaultLayout>('gallery');
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [mediaFilter, setMediaFilter] = React.useState<VaultMediaFilter>('all');
  const [collectionFilter, setCollectionFilter] = React.useState<string>('all');
  const [tagFilter, setTagFilter] = React.useState<string>('all');
  const [datePreset, setDatePreset] = React.useState<VaultDatePreset>('all');
  const [customStart, setCustomStart] = React.useState<Date>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d;
  });
  const [customEnd, setCustomEnd] = React.useState<Date>(() => new Date());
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

  const baseVaultItems = state.entries
    .filter(
      (e) =>
        !e.archivedAt &&
        (e.type === 'memory' ||
          e.type === 'reflection' ||
          e.type === 'milestone' ||
          e.attachments.length > 0)
    )
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());

  const availableCollections = Array.from(
    new Set(
      baseVaultItems
        .map((e) => e.collection)
        .filter((c): c is string => Boolean(c && c.trim().length > 0))
    )
  ).sort();

  const availableTags = Array.from(new Set(baseVaultItems.flatMap((e) => e.tags))).sort();

  const trimmedSearch = search.trim();
  const activeFtsIds = ftsState && ftsState.query === trimmedSearch ? ftsState.ids : null;

  const vaultItems = baseVaultItems.filter((e) => {
    const hasPhoto = e.attachments.some((a) => a.kind === 'image');
    const hasAudio = e.attachments.some((a) => a.kind === 'audio');
    if (mediaFilter === 'photo' && !hasPhoto) return false;
    if (mediaFilter === 'audio' && !hasAudio) return false;
    if (mediaFilter === 'written' && (hasPhoto || hasAudio)) return false;
    if (collectionFilter !== 'all' && e.collection !== collectionFilter) return false;
    if (tagFilter !== 'all' && !e.tags.includes(tagFilter)) return false;
    if (
      !matchesVaultDateRange(
        e.startAt,
        datePreset,
        datePreset === 'custom' ? getDateKey(customStart, tz) : null,
        datePreset === 'custom' ? getDateKey(customEnd, tz) : null,
        new Date(),
        tz
      )
    ) {
      return false;
    }
    if (trimmedSearch) {
      if (activeFtsIds) {
        return activeFtsIds.has(e.id);
      }
      const q = trimmedSearch.toLowerCase();
      const hay = [e.title, e.content, e.collection ?? '', ...e.tags].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeFilterCount =
    (trimmedSearch ? 1 : 0) +
    (datePreset !== 'all' ? 1 : 0) +
    (collectionFilter !== 'all' ? 1 : 0) +
    (tagFilter !== 'all' ? 1 : 0);

  const clearVaultFilters = () => {
    setSearch('');
    setDatePreset('all');
    setCollectionFilter('all');
    setTagFilter('all');
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Single Calm Toolbar Row: Media Segment + Layout + Filter Toggle */}
      <View style={styles.toolbarRow}>
        <View style={[styles.segment, { backgroundColor: palette.surfaceMuted }]}>
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'photo', label: 'Photos' },
              { value: 'audio', label: 'Voice' },
              { value: 'written', label: 'Notes' },
            ] as const
          ).map((tab) => {
            const active = mediaFilter === tab.value;
            return (
              <Pressable
                key={tab.value}
                onPress={() => setMediaFilter(tab.value)}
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
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setLayout((l) => (l === 'gallery' ? 'list' : 'gallery'))}
          accessibilityLabel={layout === 'gallery' ? 'Switch to list view' : 'Switch to gallery view'}
          style={[
            styles.iconToolBtn,
            { borderColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <Ionicons
            name={layout === 'gallery' ? 'list-outline' : 'grid-outline'}
            size={17}
            color={palette.ink}
          />
        </Pressable>

        <Pressable
          onPress={() => setFiltersOpen((v) => !v)}
          accessibilityLabel="Toggle search and filters"
          style={[
            styles.iconToolBtn,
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
            <View style={[styles.badgeDot, { backgroundColor: palette.accent }]} />
          )}
        </Pressable>
      </View>

      {/* Active filter summary when drawer collapsed */}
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
              datePreset !== 'all'
                ? DATE_PRESETS.find((p) => p.value === datePreset)?.label
                : null,
              collectionFilter !== 'all' ? collectionFilter : null,
              tagFilter !== 'all' ? `#${tagFilter}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Pressable onPress={clearVaultFilters} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>Clear</Text>
          </Pressable>
        </View>
      )}

      {/* Collapsible Search & Advanced Filters */}
      {filtersOpen && (
        <View
          style={[
            styles.filterDrawer,
            { borderColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <View
            style={[
              styles.searchBox,
              { borderColor: palette.line, backgroundColor: palette.canvas },
            ]}
          >
            <Ionicons name="search-outline" size={16} color={palette.inkMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search memories, collections, #tags..."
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
            contentContainerStyle={styles.rowGap}
          >
            {DATE_PRESETS.map((p) => {
              const active = datePreset === p.value;
              return (
                <Pressable
                  key={p.value}
                  onPress={() => setDatePreset(p.value)}
                  style={[
                    styles.smallChip,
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
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {datePreset === 'custom' && (
            <View style={styles.customDateCard}>
              <DateTimeField
                label="From date"
                value={customStart}
                onChange={setCustomStart}
                palette={palette}
                mode="date"
              />
              <DateTimeField
                label="To date"
                value={customEnd}
                onChange={setCustomEnd}
                palette={palette}
                mode="date"
              />
            </View>
          )}

          {availableCollections.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rowGap}
            >
              <Pressable
                onPress={() => setCollectionFilter('all')}
                style={[
                  styles.smallChip,
                  {
                    borderColor: collectionFilter === 'all' ? palette.accent : palette.line,
                    backgroundColor:
                      collectionFilter === 'all' ? palette.accentSoft : palette.canvas,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '600',
                    color: collectionFilter === 'all' ? palette.accent : palette.inkSecondary,
                  }}
                >
                  All collections
                </Text>
              </Pressable>
              {availableCollections.map((col) => {
                const active = collectionFilter === col;
                return (
                  <Pressable
                    key={col}
                    onPress={() => setCollectionFilter(active ? 'all' : col)}
                    style={[
                      styles.smallChip,
                      {
                        borderColor: active ? palette.accent : palette.line,
                        backgroundColor: active ? palette.accentSoft : palette.canvas,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '600',
                        color: active ? palette.accent : palette.inkSecondary,
                      }}
                    >
                      {col}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {availableTags.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rowGap}
            >
              <Pressable
                onPress={() => setTagFilter('all')}
                style={[
                  styles.smallChip,
                  {
                    borderColor: tagFilter === 'all' ? palette.accent : palette.line,
                    backgroundColor: tagFilter === 'all' ? palette.accentSoft : palette.canvas,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '600',
                    color: tagFilter === 'all' ? palette.accent : palette.inkSecondary,
                  }}
                >
                  All tags
                </Text>
              </Pressable>
              {availableTags.map((tag) => {
                const active = tagFilter === tag;
                return (
                  <Pressable
                    key={tag}
                    onPress={() => setTagFilter(active ? 'all' : tag)}
                    style={[
                      styles.smallChip,
                      {
                        borderColor: active ? palette.accent : palette.line,
                        backgroundColor: active ? palette.accentSoft : palette.canvas,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '600',
                        color: active ? palette.accent : palette.inkSecondary,
                      }}
                    >
                      #{tag}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {activeFilterCount > 0 && (
            <Pressable onPress={clearVaultFilters} style={{ alignSelf: 'flex-end' }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.inkSecondary }}>
                Reset filters
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {vaultItems.length === 0 ? (
        <GlassSurface palette={palette} radius={18} contentStyle={styles.emptyCard}>
          <Ionicons name="albums-outline" size={28} color={palette.ink} />
          <Text style={{ fontSize: 16, fontWeight: '700', color: palette.ink }}>
            {baseVaultItems.length === 0 ? 'No memories in vault yet' : 'No matching memories'}
          </Text>
          <Text style={{ fontSize: 13, textAlign: 'center', color: palette.inkSecondary, maxWidth: 260 }}>
            {baseVaultItems.length === 0
              ? 'Photos, voice recordings, milestones, and reflections stay safely archived here.'
              : 'Clear or adjust your filters to view more memories.'}
          </Text>
          <Pressable
            onPress={() => openQuickCapture({ type: 'memory' })}
            style={[styles.emptyCta, { backgroundColor: palette.accent }]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 13, fontWeight: '700' }}>
              Add memory
            </Text>
          </Pressable>
        </GlassSurface>
      ) : layout === 'gallery' ? (
        <View style={styles.grid}>
          {vaultItems.map((item) => {
            const photo = item.attachments.find((a) => a.kind === 'image');
            const audio = item.attachments.find((a) => a.kind === 'audio');
            const colorSet = palette.typeColors[item.type];
            return (
              <GlassSurface key={item.id} palette={palette} radius={20}>
                <Pressable onPress={() => openEntryDetail(item.id)}>
                  {photo ? (
                    <Image source={{ uri: photo.uri }} style={styles.cover} resizeMode="cover" />
                  ) : (
                    <View
                      style={[
                        styles.writtenBanner,
                        { backgroundColor: colorSet.bg, borderBottomColor: colorSet.border },
                      ]}
                    >
                      <Ionicons
                        name={audio ? 'mic-outline' : 'document-text-outline'}
                        size={13}
                        color={colorSet.fg}
                      />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: colorSet.fg }}>
                        {item.collection ?? item.type}
                      </Text>
                    </View>
                  )}
                  <View style={styles.vaultBody}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: palette.inkMuted }}>
                      {formatShortDate(item.startAt, tz)}
                    </Text>
                    <Text
                      style={{ fontSize: 15, fontWeight: '700', color: palette.ink }}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>
                    {!!item.content && (
                      <Text
                        style={{ fontSize: 12.5, lineHeight: 18, color: palette.inkSecondary }}
                        numberOfLines={2}
                      >
                        {item.content}
                      </Text>
                    )}
                  </View>
                </Pressable>
                {audio && (
                  <View style={styles.audioPad}>
                    <VoiceNotePlayer
                      uri={audio.uri}
                      fileName={audio.fileName}
                      durationSeconds={audio.durationSeconds}
                      palette={palette}
                      compact
                    />
                  </View>
                )}
              </GlassSurface>
            );
          })}
        </View>
      ) : (
        <GlassSurface palette={palette} radius={18} contentStyle={{ paddingVertical: 4 }}>
          {vaultItems.map((item, idx) => {
            const photo = item.attachments.find((a) => a.kind === 'image');
            const hasAudio = item.attachments.some((a) => a.kind === 'audio');
            const colorSet = palette.typeColors[item.type];
            return (
              <Pressable
                key={item.id}
                onPress={() => openEntryDetail(item.id)}
                style={[
                  styles.listRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.line },
                ]}
              >
                {photo ? (
                  <Image source={{ uri: photo.uri }} style={styles.listThumb} />
                ) : (
                  <View
                    style={[
                      styles.listIconBox,
                      { backgroundColor: colorSet.bg, borderColor: colorSet.border },
                    ]}
                  >
                    <Ionicons
                      name={hasAudio ? 'mic-outline' : 'document-text-outline'}
                      size={18}
                      color={colorSet.fg}
                    />
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{ fontSize: 14, fontWeight: '700', color: palette.ink }}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: palette.inkMuted }} numberOfLines={1}>
                    {formatShortDate(item.startAt, tz)}
                    {item.collection ? ` · ${item.collection}` : ''}
                    {hasAudio ? ' · Voice' : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={palette.inkMuted} />
              </Pressable>
            );
          })}
        </GlassSurface>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 12 },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  segment: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  iconToolBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badgeDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 14 },
  rowGap: { gap: 6 },
  smallChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  customDateCard: { gap: 10 },
  emptyCard: { padding: 28, alignItems: 'center', gap: 10, marginTop: 8 },
  emptyCta: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, marginTop: 4 },
  grid: { gap: 12 },
  cover: { width: '100%', height: 175 },
  writtenBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  vaultBody: { padding: 15, gap: 5 },
  audioPad: { paddingHorizontal: 14, paddingBottom: 14 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  listThumb: { width: 44, height: 44, borderRadius: 10 },
  listIconBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

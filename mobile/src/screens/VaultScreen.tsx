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

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>01 — MEMORY VAULT</Text>
          <Text style={[styles.heading, { color: palette.ink }]}>Private Archive</Text>
        </View>
        <View style={styles.headerRight}>
          <GlassSurface palette={palette} radius={8} contentStyle={styles.layoutToggle}>
            <Pressable
              onPress={() => setLayout('gallery')}
              accessibilityLabel="Gallery view"
              style={[
                styles.layoutBtn,
                layout === 'gallery' && { backgroundColor: palette.accent },
              ]}
            >
              <Ionicons
                name="grid-outline"
                size={15}
                color={layout === 'gallery' ? palette.accentForeground : palette.inkMuted}
              />
            </Pressable>
            <Pressable
              onPress={() => setLayout('list')}
              accessibilityLabel="List view"
              style={[
                styles.layoutBtn,
                layout === 'list' && { backgroundColor: palette.accent },
              ]}
            >
              <Ionicons
                name="list-outline"
                size={16}
                color={layout === 'list' ? palette.accentForeground : palette.inkMuted}
              />
            </Pressable>
          </GlassSurface>

          <Pressable
            onPress={() => openQuickCapture({ type: 'memory' })}
            style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
          >
            <Ionicons name="add" size={16} color={palette.accentForeground} />
            <Text style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}>
              Memory
            </Text>
          </Pressable>
        </View>
      </View>

      <GlassSurface palette={palette} radius={14} contentStyle={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={palette.inkMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search memories, collections, #tags..."
          placeholderTextColor={palette.inkMuted}
          style={[styles.searchInput, { color: palette.ink }]}
        />
      </GlassSurface>

      {/* Media Type Filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rowGap}
      >
        {(
          [
            { value: 'all', label: 'All' },
            { value: 'photo', label: 'Photos' },
            { value: 'audio', label: 'Voice' },
            { value: 'written', label: 'Written' },
          ] as const
        ).map((tab) => {
          const active = mediaFilter === tab.value;
          return (
            <Pressable
              key={tab.value}
              onPress={() => setMediaFilter(tab.value)}
              style={[
                styles.chip,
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
                {tab.label.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Date Range Filters */}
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
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {datePreset === 'custom' && (
        <GlassSurface palette={palette} radius={16} contentStyle={styles.customDateCard}>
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
        </GlassSurface>
      )}

      {/* Collections Filter */}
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
                  collectionFilter === 'all' ? palette.accentSoft : palette.surface,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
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
                    backgroundColor: active ? palette.accentSoft : palette.surface,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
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

      {/* Tag Filter */}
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
                backgroundColor: tagFilter === 'all' ? palette.accentSoft : palette.surface,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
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
                    backgroundColor: active ? palette.accentSoft : palette.surface,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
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

      {vaultItems.length === 0 ? (
        <GlassSurface palette={palette} radius={22} contentStyle={styles.emptyCard}>
          <Ionicons name="albums" size={28} color={palette.accent} />
          <Text style={{ fontSize: 16, fontWeight: '800', color: palette.ink }}>
            {baseVaultItems.length === 0 ? 'No memories in vault yet' : 'No matching memories'}
          </Text>
          <Text style={{ fontSize: 12.5, textAlign: 'center', color: palette.inkSecondary }}>
            {baseVaultItems.length === 0
              ? 'Photos, voice recordings, milestones, and reflections appear here and stay linked to your timeline.'
              : 'Clear or adjust your filters to view more memories.'}
          </Text>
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
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  layoutToggle: { flexDirection: 'row', padding: 3, gap: 2 },
  layoutBtn: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6 },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 3 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontSize: 14 },
  rowGap: { gap: 6 },
  chip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 11, paddingVertical: 6 },
  smallChip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  customDateCard: { padding: 14, gap: 10 },
  emptyCard: { padding: 26, alignItems: 'center', gap: 8 },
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

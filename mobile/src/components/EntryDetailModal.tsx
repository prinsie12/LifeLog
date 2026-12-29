import React from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  callMobileDismissRelatedMemory,
  callMobileRelatedMemories,
  type MobileRelatedMemoryItem,
} from '../lib/ai-client';
import { formatShortDate, formatTime } from '../lib/dates';
import { triggerLightHaptic } from '../lib/haptics';
import { DateTimeField } from './DateTimeField';
import { RescheduleModal } from './RescheduleModal';
import { TYPE_META } from './TimelineCard';
import { VoiceNotePlayer } from './VoiceNotePlayer';
import type { TimelineEntryStatus, TimelineEntryType } from '../types/domain';

const ENTRY_TYPES: TimelineEntryType[] = [
  'memory',
  'activity',
  'event',
  'goal',
  'milestone',
  'reflection',
];

const EDIT_STATUSES: Array<{ value: Exclude<TimelineEntryStatus, 'archived'>; label: string }> = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'skipped', label: 'Skipped' },
];

export function EntryDetailModal() {
  const {
    cloudEnabled,
    state,
    palette,
    selectedEntryId,
    closeEntryDetail,
    openEntryDetail,
    updateEntry,
    publishDraftEntry,
    removeAttachmentFromEntry,
    toggleEntryComplete,
    rescheduleEntry,
    archiveEntry,
    restoreEntry,
    deleteEntry,
  } = useWorkspace();

  const entry = state.entries.find((e) => e.id === selectedEntryId) ?? null;
  const [editing, setEditing] = React.useState(false);
  const [editType, setEditType] = React.useState<TimelineEntryType>('memory');
  const [editStatus, setEditStatus] = React.useState<TimelineEntryStatus>('planned');
  const [editTitle, setEditTitle] = React.useState('');
  const [editContent, setEditContent] = React.useState('');
  const [editDate, setEditDate] = React.useState<Date>(() => new Date());
  const [editTagsText, setEditTagsText] = React.useState('');
  const [editCollection, setEditCollection] = React.useState('');
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [serverRelated, setServerRelated] = React.useState<MobileRelatedMemoryItem[]>([]);
  const [dismissedRelatedIds, setDismissedRelatedIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!entry) return;
    setEditing(false);
    setEditType(entry.type);
    setEditStatus(entry.status);
    setEditTitle(entry.title);
    setEditContent(entry.content);
    setEditDate(new Date(entry.startAt));
    setEditTagsText(entry.tags.join(', '));
    setEditCollection(entry.collection ?? '');
    setRescheduleOpen(false);
    setDismissedRelatedIds([]);
    setServerRelated([]);

    if (cloudEnabled && state.signedIn) {
      let active = true;
      void callMobileRelatedMemories(entry.id, 5).then((res) => {
        if (active && res.ok && res.data?.related) {
          setServerRelated(res.data.related);
        }
      });
      return () => {
        active = false;
      };
    }
  }, [entry, cloudEnabled, state.signedIn]);

  if (!entry) return null;

  const meta = TYPE_META[entry.type];
  const localFallbackRelated: MobileRelatedMemoryItem[] = state.entries
    .filter(
      (other) =>
        other.id !== entry.id &&
        !other.archivedAt &&
        !dismissedRelatedIds.includes(other.id) &&
        (other.tags.some((t) => entry.tags.includes(t)) ||
          (entry.collection && other.collection === entry.collection))
    )
    .slice(0, 4)
    .map((other) => ({
      entryId: other.id,
      title: other.title,
      type: other.type,
      startAt: other.startAt,
      explanation: 'Shares tags or collection.',
      signals: ['shared_tags'],
    }));

  const related = (
    serverRelated.length > 0 ? serverRelated : localFallbackRelated
  ).filter((item) => !dismissedRelatedIds.includes(item.entryId));

  const handleDismissRelated = async (targetEntryId: string) => {
    setDismissedRelatedIds((prev) => [...prev, targetEntryId]);
    setServerRelated((prev) => prev.filter((r) => r.entryId !== targetEntryId));
    if (cloudEnabled && state.signedIn) {
      await callMobileDismissRelatedMemory(entry.id, targetEntryId);
    }
  };

  const linkedReminders = state.reminders.filter((r) => r.entryId === entry.id);

  const handleConfirmDelete = () => {
    Alert.alert('Delete entry?', 'This permanently removes this record from your timeline.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteEntry(entry.id) },
    ]);
  };

  const handleSaveEdit = () => {
    if (!editTitle.trim()) return;
    const parsedTags = Array.from(
      new Set(
        editTagsText
          .split(',')
          .map((t) => t.trim().replace(/^#/, '').toLowerCase())
          .filter(Boolean)
      )
    );
    updateEntry(entry.id, {
      type: editType,
      status: entry.archivedAt ? 'archived' : editStatus,
      title: editTitle.trim(),
      content: editContent.trim(),
      startAt: editDate.toISOString(),
      tags: parsedTags,
      collection: editCollection.trim() || null,
    });
    setEditing(false);
  };

  const statusLabel =
    entry.status === 'in_progress'
      ? 'In progress'
      : entry.status.charAt(0).toUpperCase() + entry.status.slice(1);

  return (
    <Modal visible={Boolean(entry)} animationType="slide" presentationStyle="pageSheet">
      <View style={[styles.container, { backgroundColor: palette.canvas }]}>
        <View style={[styles.header, { borderBottomColor: palette.line }]}>
          <View style={styles.headerLeft}>
            <Ionicons name={meta.icon} size={16} color={palette.accent} />
            <Text style={[styles.headerType, { color: palette.inkSecondary }]}>{meta.label}</Text>
            <View style={[styles.statusBadge, { backgroundColor: palette.surfaceMuted }]}>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.inkSecondary }}>
                {statusLabel}
              </Text>
            </View>
            {entry.isDraft && (
              <View style={[styles.statusBadge, { backgroundColor: palette.warningBg }]}>
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.warning }}>
                  Draft
                </Text>
              </View>
            )}
          </View>
          <View style={styles.headerActions}>
            {!editing && (
              <Pressable onPress={() => setEditing(true)} style={styles.iconBtn}>
                <Ionicons name="create-outline" size={20} color={palette.ink} />
              </Pressable>
            )}
            <Pressable onPress={closeEntryDetail} style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={palette.inkSecondary} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {entry.isDraft && !entry.archivedAt && (
            <Pressable
              onPress={() => publishDraftEntry(entry.id)}
              style={[styles.primaryBtn, { backgroundColor: palette.accent, alignItems: 'center' }]}
            >
              <Text style={{ color: palette.accentForeground, fontSize: 13, fontWeight: '700' }}>
                Publish draft to timeline
              </Text>
            </Pressable>
          )}

          {editing ? (
            <View style={styles.editBlock}>
              <Text style={[styles.label, { color: palette.ink }]}>Entry Type</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {ENTRY_TYPES.map((t) => {
                  const active = editType === t;
                  const tMeta = TYPE_META[t];
                  return (
                    <Pressable
                      key={t}
                      onPress={() => setEditType(t)}
                      style={[
                        styles.editChip,
                        {
                          borderColor: active ? palette.accent : palette.line,
                          backgroundColor: active ? palette.accent : palette.surface,
                        },
                      ]}
                    >
                      <Ionicons
                        name={tMeta.icon}
                        size={13}
                        color={active ? palette.accentForeground : palette.inkMuted}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? palette.accentForeground : palette.inkSecondary,
                        }}
                      >
                        {tMeta.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {!entry.archivedAt && (
                <>
                  <Text style={[styles.label, { color: palette.ink }]}>Status</Text>
                  <View style={styles.rowWrap}>
                    {EDIT_STATUSES.map((s) => {
                      const active = editStatus === s.value;
                      return (
                        <Pressable
                          key={s.value}
                          onPress={() => setEditStatus(s.value)}
                          style={[
                            styles.editChip,
                            {
                              borderColor: active ? palette.accent : palette.line,
                              backgroundColor: active ? palette.accent : palette.surface,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: active ? palette.accentForeground : palette.inkSecondary,
                            }}
                          >
                            {s.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}

              <Text style={[styles.label, { color: palette.ink }]}>Title</Text>
              <TextInput
                value={editTitle}
                onChangeText={setEditTitle}
                style={[
                  styles.input,
                  { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
                ]}
              />

              <Text style={[styles.label, { color: palette.ink }]}>Details</Text>
              <TextInput
                value={editContent}
                onChangeText={setEditContent}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                style={[
                  styles.textarea,
                  { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
                ]}
              />

              <DateTimeField
                label="Date & Time"
                value={editDate}
                onChange={setEditDate}
                palette={palette}
                mode="datetime"
              />

              <Text style={[styles.label, { color: palette.ink }]}>Tags (comma-separated)</Text>
              <TextInput
                value={editTagsText}
                onChangeText={setEditTagsText}
                placeholder="health, travel, milestone"
                placeholderTextColor={palette.inkMuted}
                style={[
                  styles.input,
                  { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
                ]}
              />

              <Text style={[styles.label, { color: palette.ink }]}>Collection</Text>
              <TextInput
                value={editCollection}
                onChangeText={setEditCollection}
                placeholder="Optional collection name"
                placeholderTextColor={palette.inkMuted}
                style={[
                  styles.input,
                  { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
                ]}
              />

              <View style={styles.rowGap}>
                <Pressable
                  onPress={() => setEditing(false)}
                  style={[styles.outlineBtn, { borderColor: palette.line }]}
                >
                  <Text style={{ color: palette.inkSecondary, fontWeight: '600' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveEdit}
                  style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                >
                  <Text style={{ color: palette.accentForeground, fontWeight: '700' }}>
                    Save changes
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <Text style={[styles.dateLine, { color: palette.inkMuted }]}>
                {formatShortDate(entry.startAt)} · {formatTime(entry.startAt)}
                {entry.collection ? ` · ${entry.collection}` : ''}
              </Text>
              <Text style={[styles.title, { color: palette.ink }]}>{entry.title}</Text>
              <Text style={[styles.contentText, { color: palette.inkSecondary }]}>
                {entry.content || 'No additional notes recorded.'}
              </Text>

              {entry.tags.length > 0 && (
                <View style={styles.tagRow}>
                  {entry.tags.map((tag) => (
                    <View
                      key={tag}
                      style={[
                        styles.tagPill,
                        { backgroundColor: palette.surface, borderColor: palette.line },
                      ]}
                    >
                      <Text style={{ fontSize: 12, color: palette.inkSecondary }}>#{tag}</Text>
                    </View>
                  ))}
                </View>
              )}

              {entry.attachments.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: palette.inkMuted }]}>
                    ATTACHMENTS ({entry.attachments.length})
                  </Text>
                  {entry.attachments.map((att) => (
                    <View key={att.id} style={{ gap: 6 }}>
                      {att.kind === 'image' ? (
                        <Image
                          source={{ uri: att.uri }}
                          style={[styles.fullPhoto, { borderColor: palette.line }]}
                          resizeMode="cover"
                        />
                      ) : (
                        <VoiceNotePlayer
                          uri={att.uri}
                          fileName={att.fileName}
                          durationSeconds={att.durationSeconds}
                          palette={palette}
                        />
                      )}
                      <Pressable
                        onPress={() => removeAttachmentFromEntry(entry.id, att.id)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' }}
                      >
                        <Ionicons name="trash-outline" size={13} color={palette.inkMuted} />
                        <Text style={{ fontSize: 11, fontWeight: '600', color: palette.inkMuted }}>
                          Remove attachment
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}

              {/* Explicit Status & Reschedule Actions */}
              {!entry.archivedAt && (
                <View
                  style={[
                    styles.section,
                    { borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 14 },
                  ]}
                >
                  <Text style={[styles.sectionTitle, { color: palette.inkMuted }]}>
                    STATUS & SCHEDULING
                  </Text>
                  <View style={styles.rowWrap}>
                    {entry.isDraft && (
                      <Pressable
                        onPress={() => {
                          updateEntry(entry.id, { isDraft: false });
                          triggerLightHaptic();
                        }}
                        style={[styles.chipBtn, { backgroundColor: palette.accent }]}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={14}
                          color={palette.accentForeground}
                        />
                        <Text
                          style={{
                            color: palette.accentForeground,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          Publish draft
                        </Text>
                      </Pressable>
                    )}

                    {entry.type === 'activity' && (
                      <Pressable
                        onPress={() => toggleEntryComplete(entry.id)}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor:
                              entry.status === 'completed' ? palette.success : palette.accent,
                          },
                        ]}
                      >
                        <Ionicons name="checkmark" size={14} color={palette.accentForeground} />
                        <Text
                          style={{
                            color: palette.accentForeground,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          {entry.status === 'completed' ? 'Completed' : 'Mark complete'}
                        </Text>
                      </Pressable>
                    )}

                    {entry.status !== 'in_progress' && entry.type !== 'memory' && (
                      <Pressable
                        onPress={() => {
                          updateEntry(entry.id, { status: 'in_progress' });
                          triggerLightHaptic();
                        }}
                        style={[
                          styles.chipBtn,
                          {
                            borderColor: palette.line,
                            borderWidth: 1,
                            backgroundColor: palette.surface,
                          },
                        ]}
                      >
                        <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '600' }}>
                          In progress
                        </Text>
                      </Pressable>
                    )}

                    {entry.status !== 'skipped' && entry.type === 'activity' && (
                      <Pressable
                        onPress={() => {
                          updateEntry(entry.id, { status: 'skipped' });
                          triggerLightHaptic();
                        }}
                        style={[
                          styles.chipBtn,
                          {
                            borderColor: palette.warningBorder,
                            borderWidth: 1,
                            backgroundColor: palette.warningBg,
                          },
                        ]}
                      >
                        <Text style={{ color: palette.warning, fontSize: 12, fontWeight: '600' }}>
                          Skip
                        </Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => setRescheduleOpen(true)}
                      style={[
                        styles.chipBtn,
                        {
                          borderColor: palette.line,
                          borderWidth: 1,
                          backgroundColor: palette.surface,
                        },
                      ]}
                    >
                      <Ionicons name="calendar-outline" size={13} color={palette.accent} />
                      <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '600' }}>
                        Reschedule...
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {linkedReminders.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: palette.inkMuted }]}>
                    LINKED REMINDERS ({linkedReminders.length})
                  </Text>
                  {linkedReminders.map((rem) => (
                    <View
                      key={rem.id}
                      style={[
                        styles.relatedCard,
                        { backgroundColor: palette.surface, borderColor: palette.line },
                      ]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }}>
                        {rem.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: palette.inkMuted, marginTop: 2 }}>
                        {rem.status.toUpperCase()} ·{' '}
                        {formatShortDate(rem.nextExecutionAt ?? rem.scheduledAt)} ·{' '}
                        {formatTime(rem.nextExecutionAt ?? rem.scheduledAt)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {related.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: palette.inkMuted }]}>
                    RELATED MEMORIES
                  </Text>
                  {related.map((rel) => (
                    <View
                      key={rel.entryId}
                      style={[
                        styles.relatedCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.line,
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          gap: 8,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => openEntryDetail(rel.entryId)}
                        style={{ flex: 1 }}
                      >
                        <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>
                          {rel.title}
                        </Text>
                        <Text style={{ fontSize: 11, color: palette.inkMuted, marginTop: 2 }}>
                          {formatShortDate(rel.startAt)} ·{' '}
                          {rel.type in TYPE_META
                            ? TYPE_META[rel.type as TimelineEntryType].label
                            : rel.type}
                        </Text>
                        <Text style={{ fontSize: 11, color: palette.inkSecondary, marginTop: 3 }}>
                          {rel.explanation}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void handleDismissRelated(rel.entryId)}
                        hitSlop={8}
                      >
                        <Ionicons name="close" size={16} color={palette.inkMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>

        <View
          style={[
            styles.footer,
            { borderTopColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          {entry.archivedAt ? (
            <Pressable
              onPress={() => restoreEntry(entry.id)}
              style={[styles.outlineBtn, { borderColor: palette.line }]}
            >
              <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '600' }}>Restore</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => archiveEntry(entry.id)}
              style={[styles.outlineBtn, { borderColor: palette.line }]}
            >
              <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '600' }}>Archive</Text>
            </Pressable>
          )}
          <Pressable onPress={handleConfirmDelete} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={16} color={palette.danger} />
            <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '600' }}>Delete</Text>
          </Pressable>
        </View>
      </View>

      <RescheduleModal
        entry={rescheduleOpen ? entry : null}
        palette={palette}
        onClose={() => setRescheduleOpen(false)}
        onConfirm={rescheduleEntry}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 },
  headerType: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  statusBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { padding: 4 },
  body: { padding: 20, gap: 14, paddingBottom: 36 },
  dateLine: { fontSize: 12, fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  contentText: { fontSize: 15, lineHeight: 22 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  section: { gap: 10, marginTop: 6 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  fullPhoto: { width: '100%', height: 220, borderRadius: 10, borderWidth: 1 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipRow: { gap: 8 },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  relatedCard: { borderWidth: 1, borderRadius: 10, padding: 12 },
  editBlock: { gap: 11 },
  label: { fontSize: 12.5, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 15 },
  textarea: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, minHeight: 110 },
  rowGap: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  primaryBtn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11 },
  outlineBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderTopWidth: 1,
  },
});

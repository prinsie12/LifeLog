import React from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatDurationSeconds, getDateKey } from '../lib/dates';
import { triggerLightHaptic, triggerSuccessHaptic } from '../lib/haptics';
import { MONO_FONT } from '../theme/tokens';
import { DateTimeField } from './DateTimeField';
import { TYPE_META } from './TimelineCard';
import { VoiceNotePlayer } from './VoiceNotePlayer';
import type { EntryAttachmentItem, TimelineEntryType } from '../types/domain';

const LIFELOG_MASCOT = require('../../assets/lifelog-mascot.png');

const ENTRY_TYPES: TimelineEntryType[] = [
  'memory',
  'activity',
  'event',
  'goal',
  'milestone',
  'reflection',
];

const TITLE_PLACEHOLDERS: Record<TimelineEntryType, string> = {
  memory: 'What do you want to remember?',
  activity: 'What are you planning to do?',
  event: "What's the occasion?",
  goal: 'What are you working toward?',
  milestone: 'What milestone did you reach?',
  reflection: "What's on your mind?",
};

const NOTE_PLACEHOLDERS: Record<TimelineEntryType, string> = {
  memory: 'Add the story, feeling, or little details worth keeping...',
  activity: 'Steps, checklist notes, or helpful context (optional)...',
  event: 'Location, people, or notes to remember (optional)...',
  goal: 'Why this matters and your first step (optional)...',
  milestone: 'Capture how it happened and what it means (optional)...',
  reflection: 'Write freely — only you can see this...',
};

const DATE_OFFSETS = [
  { label: 'Today', days: 0 },
  { label: 'Yesterday', days: -1 },
  { label: 'Tomorrow', days: 1 },
  { label: '+1 Week', days: 7 },
];

export function QuickCaptureModal() {
  const {
    state,
    palette,
    quickCaptureOpen,
    quickCaptureDefaultType,
    quickCaptureDefaultDateIso,
    closeQuickCapture,
    createEntry,
  } = useWorkspace();

  const [type, setType] = React.useState<TimelineEntryType>('memory');
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [collection, setCollection] = React.useState('');
  const [tagsText, setTagsText] = React.useState('');
  const [showDetails, setShowDetails] = React.useState(false);
  const [selectedDate, setSelectedDate] = React.useState<Date>(() => new Date());
  const [attachReminder, setAttachReminder] = React.useState(false);
  const [reminderDate, setReminderDate] = React.useState<Date>(
    () => new Date(Date.now() + 60 * 60_000)
  );
  const [attachments, setAttachments] = React.useState<Omit<EntryAttachmentItem, 'entryId'>[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder, 250);

  React.useEffect(() => {
    if (!quickCaptureOpen) return;
    const base = quickCaptureDefaultDateIso ? new Date(quickCaptureDefaultDateIso) : new Date();
    setType(quickCaptureDefaultType);
    setTitle('');
    setContent('');
    setCollection('');
    setTagsText('');
    setShowDetails(false);
    setSelectedDate(base);
    setAttachReminder(false);
    setReminderDate(new Date(Math.max(base.getTime(), Date.now() + 30 * 60_000)));
    setAttachments([]);
    setError(null);
  }, [quickCaptureOpen, quickCaptureDefaultType, quickCaptureDefaultDateIso]);

  const tz = state.profile.timezone;
  const selectedDayKey = getDateKey(selectedDate, tz);

  const isOffsetActive = (days: number): boolean => {
    const ref = new Date();
    ref.setDate(ref.getDate() + days);
    return getDateKey(ref, tz) === selectedDayKey;
  };

  const applyDateOffset = (days: number) => {
    const next = new Date();
    next.setDate(next.getDate() + days);
    next.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    setSelectedDate(next);
    triggerLightHaptic();
  };

  const handlePickPhoto = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is required to attach images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setAttachments((prev) => [
        ...prev,
        {
          id: `att-${Date.now()}`,
          kind: 'image',
          fileName: asset.fileName ?? `photo-${Date.now()}.jpg`,
          mimeType: asset.mimeType ?? 'image/jpeg',
          uri: asset.uri,
          createdAt: new Date().toISOString(),
        },
      ]);
      triggerLightHaptic();
    }
  };

  const handleToggleVoiceRecord = async () => {
    setError(null);
    try {
      if (recorderState.isRecording) {
        const durationSec = Math.max(1, Math.round(recorderState.durationMillis / 1000));
        await audioRecorder.stop();
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
        const uri = audioRecorder.uri;
        if (uri) {
          setAttachments((prev) => [
            ...prev,
            {
              id: `aud-${Date.now()}`,
              kind: 'audio',
              fileName: `Voice note (${formatDurationSeconds(durationSec)})`,
              mimeType: 'audio/mp4',
              uri,
              durationSeconds: durationSec,
              createdAt: new Date().toISOString(),
            },
          ]);
          triggerSuccessHaptic();
        }
      } else {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setError('Microphone permission is required to record voice memories.');
          return;
        }
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        triggerLightHaptic();
      }
    } catch {
      setError('Could not access device microphone. Try again on a physical device.');
    }
  };

  const handleClose = async () => {
    if (recorderState.isRecording) {
      try {
        await audioRecorder.stop();
      } catch {
        // ignore cleanup failure
      }
    }
    closeQuickCapture();
  };

  const parsedTags = tagsText
    .split(',')
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean);

  const hasContent = Boolean(title.trim() || content.trim() || attachments.length > 0);

  const handleSave = (asDraft: boolean) => {
    if (recorderState.isRecording) {
      setError('Stop your active voice recording before saving.');
      return;
    }

    const derivedTitle =
      title.trim() ||
      content.trim().split('\n')[0]?.slice(0, 120) ||
      (attachments[0]?.fileName ?? '');

    if (!derivedTitle) {
      setError('Add a title, note, photo, or voice recording before saving.');
      return;
    }

    createEntry({
      type,
      title: derivedTitle,
      content,
      startAt: selectedDate.toISOString(),
      isDraft: asDraft,
      collection: collection.trim() || null,
      tags: parsedTags,
      attachments,
      linkedReminderAt: attachReminder && !asDraft ? reminderDate.toISOString() : null,
    });
    triggerSuccessHaptic();
    closeQuickCapture();
  };

  const photos = attachments.filter((a) => a.kind === 'image');
  const voiceNotes = attachments.filter((a) => a.kind === 'audio');
  const currentMeta = TYPE_META[type];

  return (
    <Modal visible={quickCaptureOpen} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: palette.canvas }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Calm Borderless Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Image source={LIFELOG_MASCOT} style={styles.headerMascot} resizeMode="contain" />
            <View>
              <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>
                NEW {currentMeta.label.toUpperCase()}
              </Text>
              <Text style={[styles.headerTitle, { color: palette.ink }]}>Quick Capture</Text>
            </View>
          </View>

          <Pressable
            onPress={handleClose}
            hitSlop={10}
            accessibilityLabel="Close Quick Capture"
            style={[styles.closeBtn, { backgroundColor: palette.surface }]}
          >
            <Ionicons name="close" size={18} color={palette.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {error && (
            <View style={[styles.errorBox, { backgroundColor: palette.surface }]}>
              <Ionicons name="alert-circle-outline" size={16} color={palette.danger} />
              <Text style={{ color: palette.danger, fontSize: 12.5, flex: 1 }}>{error}</Text>
            </View>
          )}

          {/* Borderless Pill Type Selector */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {ENTRY_TYPES.map((t) => {
              const active = type === t;
              const meta = TYPE_META[t];
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    setType(t);
                    triggerLightHaptic();
                  }}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: active ? palette.accent : palette.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={meta.icon}
                    size={14}
                    color={active ? palette.accentForeground : palette.inkMuted}
                  />
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? palette.accentForeground : palette.inkSecondary },
                    ]}
                  >
                    {meta.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Unified Pure-White Notebook Writing Card */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <TextInput
              value={title}
              onChangeText={(val) => {
                setTitle(val);
                setError(null);
              }}
              placeholder={TITLE_PLACEHOLDERS[type]}
              placeholderTextColor={palette.inkMuted}
              style={[styles.headlineInput, { color: palette.ink }]}
            />

            <TextInput
              value={content}
              onChangeText={(val) => {
                setContent(val);
                setError(null);
              }}
              placeholder={NOTE_PLACEHOLDERS[type]}
              placeholderTextColor={palette.inkMuted}
              multiline
              textAlignVertical="top"
              style={[styles.noteInput, { color: palette.ink }]}
            />

            {/* Inline Photo Previews */}
            {photos.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.photoRow}
              >
                {photos.map((p) => (
                  <View key={p.id} style={styles.photoWrap}>
                    <Image source={{ uri: p.uri }} style={styles.photoThumb} />
                    <Pressable
                      onPress={() =>
                        setAttachments((prev) => prev.filter((item) => item.id !== p.id))
                      }
                      style={[styles.removePhoto, { backgroundColor: palette.accent }]}
                    >
                      <Ionicons name="close" size={12} color={palette.accentForeground} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}

            {/* Inline Voice Note Previews */}
            {voiceNotes.length > 0 && (
              <View style={styles.audioList}>
                {voiceNotes.map((audio) => (
                  <VoiceNotePlayer
                    key={audio.id}
                    uri={audio.uri}
                    fileName={audio.fileName}
                    durationSeconds={audio.durationSeconds}
                    palette={palette}
                    compact
                    onRemove={() =>
                      setAttachments((prev) => prev.filter((item) => item.id !== audio.id))
                    }
                  />
                ))}
              </View>
            )}

            {/* Inline Media & Organization Toolbar */}
            <View style={styles.toolbarRow}>
              <Pressable
                onPress={handlePickPhoto}
                style={[styles.toolPill, { backgroundColor: palette.surfaceMuted }]}
              >
                <Ionicons name="image-outline" size={15} color={palette.ink} />
                <Text style={[styles.toolPillText, { color: palette.ink }]}>
                  {photos.length > 0 ? `Photo (${photos.length})` : 'Photo'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleToggleVoiceRecord}
                style={[
                  styles.toolPill,
                  {
                    backgroundColor: recorderState.isRecording
                      ? palette.accent
                      : palette.surfaceMuted,
                  },
                ]}
              >
                <Ionicons
                  name={recorderState.isRecording ? 'stop-circle' : 'mic-outline'}
                  size={15}
                  color={recorderState.isRecording ? palette.accentForeground : palette.ink}
                />
                <Text
                  style={[
                    styles.toolPillText,
                    { color: recorderState.isRecording ? palette.accentForeground : palette.ink },
                  ]}
                >
                  {recorderState.isRecording
                    ? `Stop · ${formatDurationSeconds(recorderState.durationMillis / 1000)}`
                    : voiceNotes.length > 0
                      ? `Voice (${voiceNotes.length})`
                      : 'Voice'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setShowDetails((v) => !v);
                  triggerLightHaptic();
                }}
                style={[
                  styles.toolPill,
                  {
                    backgroundColor:
                      showDetails || parsedTags.length > 0 || collection.trim()
                        ? palette.accent
                        : palette.surfaceMuted,
                  },
                ]}
              >
                <Ionicons
                  name="pricetag-outline"
                  size={14}
                  color={
                    showDetails || parsedTags.length > 0 || collection.trim()
                      ? palette.accentForeground
                      : palette.ink
                  }
                />
                <Text
                  style={[
                    styles.toolPillText,
                    {
                      color:
                        showDetails || parsedTags.length > 0 || collection.trim()
                          ? palette.accentForeground
                          : palette.ink,
                    },
                  ]}
                >
                  {parsedTags.length > 0 ? `#${parsedTags.length} tags` : 'Organize'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Clean Borderless Date & Time Card */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.sectionHeaderRow}>
              <View style={[styles.sectionIcon, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="calendar-outline" size={14} color={palette.ink} />
              </View>
              <Text style={[styles.cardLabel, { color: palette.ink }]}>When</Text>
            </View>

            <View style={styles.presetRow}>
              {DATE_OFFSETS.map((opt) => {
                const active = isOffsetActive(opt.days);
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => applyDateOffset(opt.days)}
                    style={[
                      styles.dateChip,
                      {
                        backgroundColor: active ? palette.accent : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: active ? palette.accentForeground : palette.inkSecondary,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <DateTimeField
              value={selectedDate}
              onChange={setSelectedDate}
              palette={palette}
              mode="datetime"
            />
          </View>

          {/* Collapsible Tags & Collection Card (zero clutter until tapped!) */}
          {(showDetails || parsedTags.length > 0 || Boolean(collection.trim())) && (
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              <View style={styles.sectionHeaderRow}>
                <View style={[styles.sectionIcon, { backgroundColor: palette.surfaceMuted }]}>
                  <Ionicons name="folder-outline" size={14} color={palette.ink} />
                </View>
                <Text style={[styles.cardLabel, { color: palette.ink }]}>Tags &amp; Collection</Text>
              </View>

              <TextInput
                value={tagsText}
                onChangeText={setTagsText}
                placeholder="Tags (e.g. health, travel, family)"
                placeholderTextColor={palette.inkMuted}
                style={[
                  styles.softInput,
                  { backgroundColor: palette.surfaceMuted, color: palette.ink },
                ]}
              />

              <TextInput
                value={collection}
                onChangeText={setCollection}
                placeholder="Collection (optional, e.g. Chapters)"
                placeholderTextColor={palette.inkMuted}
                style={[
                  styles.softInput,
                  { backgroundColor: palette.surfaceMuted, color: palette.ink },
                ]}
              />
            </View>
          )}

          {/* Clean Borderless LIFE PULSE Reminder Card */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.switchRow}>
              <View style={[styles.sectionIcon, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="notifications-outline" size={14} color={palette.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: palette.ink }}>
                  LIFE PULSE reminder
                </Text>
                <Text style={{ fontSize: 11.5, color: palette.inkMuted, marginTop: 1 }}>
                  Get a scheduled alert for this entry
                </Text>
              </View>
              <Switch value={attachReminder} onValueChange={setAttachReminder} />
            </View>

            {attachReminder && (
              <DateTimeField
                label="Alert time"
                value={reminderDate}
                onChange={setReminderDate}
                palette={palette}
                mode="datetime"
              />
            )}
          </View>
        </ScrollView>

        {/* Clean Borderless Bottom Action Bar */}
        <View style={[styles.footer, { backgroundColor: palette.canvas }]}>
          <Pressable
            onPress={() => handleSave(true)}
            disabled={!hasContent || recorderState.isRecording}
            style={[
              styles.draftBtn,
              {
                backgroundColor: palette.surface,
                opacity: hasContent && !recorderState.isRecording ? 1 : 0.45,
              },
            ]}
          >
            <Text style={{ color: palette.inkSecondary, fontSize: 13.5, fontWeight: '700' }}>
              Draft
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSave(false)}
            disabled={!hasContent || recorderState.isRecording}
            style={[
              styles.saveBtn,
              {
                backgroundColor: palette.accent,
                opacity: hasContent && !recorderState.isRecording ? 1 : 0.4,
              },
            ]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 14.5, fontWeight: '700' }}>
              Save to timeline
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
    paddingTop: 16,
    paddingBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerMascot: {
    width: 42,
    height: 34,
  },
  eyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 12 },
  errorBox: {
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipRow: { gap: 7, paddingVertical: 2 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipText: { fontSize: 12.5, fontWeight: '700' },
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  headlineInput: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
    paddingVertical: 2,
    paddingHorizontal: 0,
  },
  noteInput: {
    fontSize: 15,
    lineHeight: 22,
    minHeight: 88,
    paddingVertical: 2,
    paddingHorizontal: 0,
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 4,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  toolPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  sectionIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: { fontSize: 14, fontWeight: '700', letterSpacing: -0.2 },
  presetRow: { flexDirection: 'row', gap: 7 },
  dateChip: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  photoRow: { gap: 10, paddingTop: 2 },
  photoWrap: { position: 'relative' },
  photoThumb: { width: 76, height: 76, borderRadius: 12 },
  removePhoto: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioList: { gap: 8 },
  softInput: {
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
  },
  draftBtn: {
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  saveBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
});

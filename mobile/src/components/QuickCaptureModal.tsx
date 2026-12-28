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
import { formatDurationSeconds } from '../lib/dates';
import { triggerLightHaptic, triggerSuccessHaptic } from '../lib/haptics';
import { DateTimeField } from './DateTimeField';
import { TYPE_META } from './TimelineCard';
import { VoiceNotePlayer } from './VoiceNotePlayer';
import type { EntryAttachmentItem, TimelineEntryType } from '../types/domain';

const ENTRY_TYPES: TimelineEntryType[] = [
  'memory',
  'activity',
  'event',
  'goal',
  'milestone',
  'reflection',
];

const DATE_OFFSETS = [
  { label: 'Today', days: 0 },
  { label: 'Yesterday', days: -1 },
  { label: 'Tomorrow', days: 1 },
  { label: '+1 Week', days: 7 },
];

export function QuickCaptureModal() {
  const {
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
    setSelectedDate(base);
    setAttachReminder(false);
    setReminderDate(new Date(Math.max(base.getTime(), Date.now() + 30 * 60_000)));
    setAttachments([]);
    setError(null);
  }, [quickCaptureOpen, quickCaptureDefaultType, quickCaptureDefaultDateIso]);

  const applyDateOffset = (days: number) => {
    const next = new Date();
    next.setDate(next.getDate() + days);
    next.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    setSelectedDate(next);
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
      setError('Enter a title, note, photo, or voice recording before saving.');
      return;
    }

    const tags = tagsText
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    createEntry({
      type,
      title: derivedTitle,
      content,
      startAt: selectedDate.toISOString(),
      isDraft: asDraft,
      collection: collection.trim() || null,
      tags,
      attachments,
      linkedReminderAt: attachReminder && !asDraft ? reminderDate.toISOString() : null,
    });
    triggerSuccessHaptic();
    closeQuickCapture();
  };

  const photos = attachments.filter((a) => a.kind === 'image');
  const voiceNotes = attachments.filter((a) => a.kind === 'audio');

  return (
    <Modal visible={quickCaptureOpen} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: palette.canvas }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { borderBottomColor: palette.line }]}>
          <Text style={[styles.headerTitle, { color: palette.ink }]}>Quick Capture</Text>
          <Pressable onPress={handleClose} hitSlop={10}>
            <Ionicons name="close" size={22} color={palette.inkSecondary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {error && (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
              ]}
            >
              <Text style={{ color: palette.danger, fontSize: 13 }}>{error}</Text>
            </View>
          )}

          {/* Type chips */}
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
                  onPress={() => setType(t)}
                    style={[
                      styles.typeChip,
                      {
                        borderColor: active ? palette.accent : palette.line,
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

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Title or headline..."
            placeholderTextColor={palette.inkMuted}
            style={[
              styles.input,
              {
                backgroundColor: palette.surface,
                borderColor: palette.line,
                color: palette.ink,
              },
            ]}
          />

          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder="Write a memory, context, or note (optional)..."
            placeholderTextColor={palette.inkMuted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={[
              styles.textarea,
              {
                backgroundColor: palette.surface,
                borderColor: palette.line,
                color: palette.ink,
              },
            ]}
          />

          {/* Quick date presets + real native date/time picker */}
          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>Date & Time</Text>
            <View style={styles.rowWrap}>
              {DATE_OFFSETS.map((opt) => (
                <Pressable
                  key={opt.label}
                  onPress={() => applyDateOffset(opt.days)}
                  style={[
                    styles.dateChip,
                    {
                      borderColor: palette.line,
                      backgroundColor: palette.surface,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: palette.inkSecondary }}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <DateTimeField
              value={selectedDate}
              onChange={setSelectedDate}
              palette={palette}
              mode="datetime"
            />
          </View>

          {/* Media: Photo & Original Voice Recording */}
          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>Attachments</Text>
            <View style={styles.mediaRow}>
              <Pressable
                onPress={handlePickPhoto}
                style={[
                  styles.mediaBtn,
                  { borderColor: palette.line, backgroundColor: palette.surface },
                ]}
              >
                <Ionicons name="image-outline" size={16} color={palette.accent} />
                <Text style={[styles.mediaBtnText, { color: palette.ink }]}>Attach photo</Text>
              </Pressable>

              <Pressable
                onPress={handleToggleVoiceRecord}
                style={[
                  styles.mediaBtn,
                  {
                    borderColor: recorderState.isRecording ? palette.danger : palette.line,
                    backgroundColor: recorderState.isRecording ? palette.dangerBg : palette.surface,
                  },
                ]}
              >
                <Ionicons
                  name={recorderState.isRecording ? 'stop-circle' : 'mic-outline'}
                  size={16}
                  color={recorderState.isRecording ? palette.danger : palette.accent}
                />
                <Text
                  style={[
                    styles.mediaBtnText,
                    { color: recorderState.isRecording ? palette.danger : palette.ink },
                  ]}
                >
                  {recorderState.isRecording
                    ? `Stop · ${formatDurationSeconds(recorderState.durationMillis / 1000)}`
                    : 'Record voice'}
                </Text>
              </Pressable>
            </View>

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
          </View>

          <TextInput
            value={tagsText}
            onChangeText={setTagsText}
            placeholder="Tags (comma-separated, e.g. health, travel)"
            placeholderTextColor={palette.inkMuted}
            style={[
              styles.input,
              { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
            ]}
          />

          <TextInput
            value={collection}
            onChangeText={setCollection}
            placeholder="Collection (optional, e.g. Chapters)"
            placeholderTextColor={palette.inkMuted}
            style={[
              styles.input,
              { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
            ]}
          />

          <View
            style={[
              styles.reminderCard,
              { backgroundColor: palette.surface, borderColor: palette.line },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>
                  Attach LIFE PULSE reminder
                </Text>
                <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                  Schedule a linked alert for this entry
                </Text>
              </View>
              <Switch value={attachReminder} onValueChange={setAttachReminder} />
            </View>
            {attachReminder && (
              <DateTimeField
                label="Reminder Time"
                value={reminderDate}
                onChange={setReminderDate}
                palette={palette}
                mode="datetime"
              />
            )}
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { borderTopColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <Pressable
            onPress={() => handleSave(true)}
            style={[styles.draftBtn, { borderColor: palette.line }]}
          >
            <Text style={{ color: palette.inkSecondary, fontSize: 13, fontWeight: '600' }}>
              Save draft
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSave(false)}
            style={[styles.saveBtn, { backgroundColor: palette.accent }]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 14, fontWeight: '700' }}>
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
    paddingVertical: 15,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  body: { padding: 18, gap: 14, paddingBottom: 32 },
  errorBox: { borderWidth: 1, borderRadius: 8, padding: 10 },
  chipRow: { gap: 8 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    minHeight: 96,
  },
  field: { gap: 8 },
  label: { fontSize: 12, fontWeight: '600' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  mediaRow: { flexDirection: 'row', gap: 8 },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  mediaBtnText: { fontSize: 12.5, fontWeight: '700' },
  photoRow: { gap: 10, paddingTop: 4 },
  photoWrap: { position: 'relative' },
  photoThumb: { width: 72, height: 72, borderRadius: 8 },
  removePhoto: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioList: { gap: 8, marginTop: 2 },
  reminderCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 16,
    borderTopWidth: 1,
  },
  draftBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 },
  saveBtn: { flex: 1, borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
});

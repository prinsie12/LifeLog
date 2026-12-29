import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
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
import { File } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { DateTimeField } from '../components/DateTimeField';
import { GlassSurface } from '../components/GlassSurface';
import { SectionHeader } from '../components/SectionHeader';
import { useWorkspace } from '../context/WorkspaceContext';
import { callMobileVoiceReminder, type MobileVoiceReminderResult } from '../lib/ai-client';
import {
  ALERT_DURATION_OPTIONS,
  ALERT_REPEAT_OPTIONS,
  formatAlertRepeatLabel,
  getPulseSoundLabel,
  playMobilePulseAlertSound,
  PULSE_ALERT_SOUNDS,
  type PulseAlertSoundId,
} from '../lib/alert-sounds';
import {
  formatDurationSeconds,
  formatRecurrence,
  formatShortDate,
  formatTime,
} from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';
import type { RecurrenceFrequency } from '../types/domain';

type PulseTab = 'active' | 'history' | 'logs';

const RECURRENCES: Array<{ value: RecurrenceFrequency; label: string }> = [
  { value: 'none', label: 'One-time' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom' },
];

const QUICK_TIMES = [
  { label: 'In 5m', getDate: () => new Date(Date.now() + 5 * 60_000) },
  { label: 'In 30m', getDate: () => new Date(Date.now() + 30 * 60_000) },
  { label: 'In 1h', getDate: () => new Date(Date.now() + 60 * 60_000) },
  {
    label: 'Tonight 8 PM',
    getDate: () => {
      const d = new Date();
      d.setHours(20, 0, 0, 0);
      if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
      return d;
    },
  },
  {
    label: 'Tomorrow 9 AM',
    getDate: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      return d;
    },
  },
];

export function PulseScreen() {
  const {
    state,
    palette,
    openEntryDetail,
    createReminder,
    updateReminder,
    previewPixelAlert,
    snoozeReminder,
    completeReminder,
    dismissReminder,
    deleteReminder,
    approveSuggestion,
    dismissSuggestion,
    updateSettings,
    uploadCustomAlertSound,
  } = useWorkspace();

  const [pulseTab, setPulseTab] = React.useState<PulseTab>('active');
  const [showForm, setShowForm] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [scheduledDate, setScheduledDate] = React.useState<Date>(
    () => new Date(Date.now() + 60 * 60_000)
  );
  const [recurrence, setRecurrence] = React.useState<RecurrenceFrequency>('none');
  const [customDays, setCustomDays] = React.useState(3);
  const [linkedEntryId, setLinkedEntryId] = React.useState<string | null>(null);
  const [alertSound, setAlertSound] = React.useState<PulseAlertSoundId>(
    state.settings.defaultAlertSound
  );
  const [alertRepeatCount, setAlertRepeatCount] = React.useState<number>(
    state.settings.alertRepeatCount
  );
  const [alertDurationSeconds, setAlertDurationSeconds] = React.useState<number>(
    state.settings.alertDurationSeconds
  );
  const [soundPickerOpen, setSoundPickerOpen] = React.useState(false);
  const [recordingCustomTone, setRecordingCustomTone] = React.useState(false);
  const [savingCustomTone, setSavingCustomTone] = React.useState(false);
  const customToneRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const customToneState = useAudioRecorderState(customToneRecorder, 200);
  const customToneElapsed = Math.round((customToneState.durationMillis ?? 0) / 1000);

  const handleToggleInlineCustomTone = async () => {
    try {
      if (customToneState.isRecording) {
        await customToneRecorder.stop();
        setRecordingCustomTone(false);
        const uri = customToneRecorder.uri;
        if (!uri) return;
        setSavingCustomTone(true);
        try {
          await uploadCustomAlertSound(uri, 'audio/mp4', `reminder-tone-${Date.now()}.m4a`);
          setAlertSound('custom');
        } catch (err) {
          Alert.alert(
            'Could not save sound',
            err instanceof Error ? err.message : 'Unable to save custom alert sound.'
          );
        } finally {
          setSavingCustomTone(false);
        }
        return;
      }

      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone needed', 'Allow microphone permission to record your alert sound.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await customToneRecorder.prepareToRecordAsync();
      customToneRecorder.record();
      setRecordingCustomTone(true);
    } catch {
      setRecordingCustomTone(false);
      Alert.alert('Recording unavailable', 'Could not record a custom sound on this device.');
    }
  };

  React.useEffect(() => {
    if (customToneState.isRecording && customToneElapsed >= 30) {
      void handleToggleInlineCustomTone();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customToneState.isRecording, customToneElapsed]);

  // Voice-to-Reminder state
  const voiceRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const voiceRecorderState = useAudioRecorderState(voiceRecorder, 200);
  const [translateVoice, setTranslateVoice] = React.useState(
    Boolean(state.settings.voiceTranslateDefault)
  );
  const [voiceBusy, setVoiceBusy] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [voiceNeedsConsent, setVoiceNeedsConsent] = React.useState(false);
  const [voiceResult, setVoiceResult] = React.useState<MobileVoiceReminderResult | null>(null);

  const handleToggleVoiceReminder = async () => {
    setVoiceError(null);
    setVoiceNeedsConsent(false);
    try {
      if (voiceRecorderState.isRecording) {
        await voiceRecorder.stop();
        const uri = voiceRecorder.uri;
        if (!uri) {
          setVoiceError('No audio was captured. Try again.');
          return;
        }
        setVoiceBusy(true);
        try {
          const audioFile = new File(uri);
          const audioBase64 = await audioFile.base64();
          const res = await callMobileVoiceReminder({
            audioBase64,
            mimeType: 'audio/mp4',
            timezone: state.profile.timezone,
            translationMode: translateVoice ? 'translate_english' : 'keep_original',
          });
          if (!res.ok || !res.data) {
            if (res.code === 'AI_CONSENT_REQUIRED') {
              setVoiceNeedsConsent(true);
            }
            setVoiceError(res.error ?? 'Could not transcribe voice reminder.');
            return;
          }
          const extracted = res.data;
          setVoiceResult(extracted);
          setTitle(extracted.title);
          if (extracted.description) setDescription(extracted.description);
          if (extracted.scheduledAt) {
            const parsedDate = new Date(extracted.scheduledAt);
            if (!Number.isNaN(parsedDate.getTime())) {
              setScheduledDate(parsedDate);
            }
          }
          setRecurrence(extracted.recurrence);
          if (extracted.recurrence === 'custom' && extracted.customIntervalDays) {
            setCustomDays(extracted.customIntervalDays);
          }
        } catch {
          setVoiceError('Unable to read or send voice recording.');
        } finally {
          setVoiceBusy(false);
        }
        return;
      }

      if (!state.settings.audioTranscriptionConsent) {
        setVoiceNeedsConsent(true);
        setVoiceError(
          'Enable Voice Transcription consent first so LIFELOG can transcribe your voice reminder.'
        );
        return;
      }

      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setVoiceError('Microphone permission is needed to record a voice reminder.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await voiceRecorder.prepareToRecordAsync();
      voiceRecorder.record();
    } catch {
      setVoiceError('Microphone recording is unavailable on this device.');
    }
  };

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editDate, setEditDate] = React.useState<Date>(() => new Date());
  const [editRecurrence, setEditRecurrence] = React.useState<RecurrenceFrequency>('none');

  const startEditReminder = (rem: (typeof state.reminders)[number]) => {
    setEditingId(rem.id);
    setEditTitle(rem.title);
    setEditDescription(rem.description);
    setEditDate(new Date(rem.nextExecutionAt ?? rem.scheduledAt));
    const rule = rem.recurrenceRule?.toUpperCase() ?? '';
    if (!rule) setEditRecurrence('none');
    else if (rule.includes('FREQ=WEEKLY')) setEditRecurrence('weekly');
    else if (rule.includes('FREQ=MONTHLY')) setEditRecurrence('monthly');
    else if (rule.includes('FREQ=DAILY')) setEditRecurrence('daily');
    else setEditRecurrence('none');
  };

  const activeReminders = state.reminders
    .filter((r) => r.status === 'scheduled' || r.status === 'snoozed')
    .sort(
      (a, b) =>
        new Date(a.nextExecutionAt ?? a.scheduledAt).getTime() -
        new Date(b.nextExecutionAt ?? b.scheduledAt).getTime()
    );

  const historyReminders = state.reminders
    .filter((r) => r.status === 'completed' || r.status === 'dismissed' || r.status === 'cancelled')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const pendingSuggestions = state.suggestions.filter((s) => s.status === 'pending');

  const linkableEntries = state.entries
    .filter((e) => !e.archivedAt && !e.isDraft)
    .slice(0, 12);

  const reminderTitleMap = new Map(state.reminders.map((r) => [r.id, r.title]));

  const handleAdd = () => {
    if (!title.trim()) return;
    createReminder({
      title,
      description,
      scheduledAt: scheduledDate.toISOString(),
      recurrence,
      customIntervalDays: recurrence === 'custom' ? customDays : undefined,
      entryId: linkedEntryId,
      alertSound,
      alertRepeatCount,
      alertDurationSeconds,
    });
    setTitle('');
    setDescription('');
    setRecurrence('none');
    setCustomDays(3);
    setLinkedEntryId(null);
    setAlertSound(state.settings.defaultAlertSound);
    setAlertRepeatCount(state.settings.alertRepeatCount);
    setAlertDurationSeconds(state.settings.alertDurationSeconds);
    setSoundPickerOpen(false);
    setVoiceResult(null);
    setVoiceError(null);
    setScheduledDate(new Date(Date.now() + 60 * 60_000));
    setShowForm(false);
    setPulseTab('active');
  };

  const confirmDelete = (id: string, remTitle: string) => {
    Alert.alert('Delete reminder?', `Remove "${remTitle}" from LIFE PULSE?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteReminder(id) },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Daily Reminders Header */}
      <GlassSurface palette={palette} radius={16} strong contentStyle={styles.heroRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.heading, { color: palette.ink }]}>Reminders</Text>
          <Text style={{ fontSize: 12.5, color: palette.inkSecondary }}>
            {activeReminders.length} active
            {pendingSuggestions.length > 0
              ? ` · ${pendingSuggestions.length} suggestion${pendingSuggestions.length === 1 ? '' : 's'}`
              : ''}
            {state.settings.quietHoursEnabled
              ? ` · Quiet ${state.settings.quietHoursStart}–${state.settings.quietHoursEnd}`
              : ''}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            onPress={() =>
              previewPixelAlert({
                title: title.trim() || 'Test LIFE PULSE alert',
                alertSound,
                alertRepeatCount,
                alertDurationSeconds,
              })
            }
            accessibilityLabel="Preview pixel alert"
            style={[
              styles.previewIconBtn,
              { borderColor: palette.lineStrong, backgroundColor: palette.surfaceElevated },
            ]}
          >
            <Ionicons name="notifications-outline" size={17} color={palette.ink} />
          </Pressable>
          <Pressable
            onPress={() => setShowForm((v) => !v)}
            style={[styles.newBtn, { backgroundColor: palette.accent }]}
          >
            <Ionicons name={showForm ? 'close' : 'add'} size={17} color={palette.accentForeground} />
            <Text style={{ color: palette.accentForeground, fontSize: 13, fontWeight: '700' }}>
              {showForm ? 'Close' : 'New'}
            </Text>
          </Pressable>
        </View>
      </GlassSurface>

      {/* Fast Reminder Creator */}
      {showForm && (
        <GlassSurface palette={palette} radius={20} strong contentStyle={styles.cardPad}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>New Daily Reminder</Text>

          {/* Voice-to-Reminder Bar (Record -> Transcribe / Translate -> Pre-fill) */}
          <View
            style={[
              styles.voiceCard,
              { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
            ]}
          >
            <View style={styles.voiceTopRow}>
              <Pressable
                onPress={() => void handleToggleVoiceReminder()}
                disabled={voiceBusy}
                style={[
                  styles.voiceRecordBtn,
                  {
                    backgroundColor: voiceRecorderState.isRecording
                      ? palette.danger
                      : palette.accent,
                  },
                ]}
              >
                {voiceBusy ? (
                  <ActivityIndicator size="small" color={palette.accentForeground} />
                ) : (
                  <Ionicons
                    name={voiceRecorderState.isRecording ? 'stop' : 'mic-outline'}
                    size={16}
                    color={palette.accentForeground}
                  />
                )}
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.accentForeground }}>
                  {voiceBusy
                    ? 'Transcribing...'
                    : voiceRecorderState.isRecording
                      ? `Stop (${formatDurationSeconds(Math.round((voiceRecorderState.durationMillis ?? 0) / 1000))})`
                      : 'Speak reminder'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTranslateVoice((v) => !v)}
                style={[
                  styles.translateChip,
                  {
                    borderColor: translateVoice ? palette.accent : palette.lineStrong,
                    backgroundColor: translateVoice ? palette.surfaceMuted : palette.canvas,
                  },
                ]}
              >
                <Ionicons name="language-outline" size={14} color={palette.ink} />
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.ink }}>
                  {translateVoice ? 'Translate: EN' : 'Original lang'}
                </Text>
              </Pressable>
            </View>

            {voiceError && (
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: 12, color: palette.danger }}>{voiceError}</Text>
                {voiceNeedsConsent && (
                  <Pressable
                    onPress={() => {
                      updateSettings({ audioTranscriptionConsent: true, aiEnabled: true });
                      setVoiceNeedsConsent(false);
                      setVoiceError(null);
                    }}
                    style={[
                      styles.translateChip,
                      {
                        alignSelf: 'flex-start',
                        borderColor: palette.accent,
                        backgroundColor: palette.accent,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.accentForeground }}>
                      Enable voice transcription consent
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {voiceResult && (
              <View
                style={[
                  styles.voiceTranscriptBox,
                  { borderColor: palette.line, backgroundColor: palette.canvas },
                ]}
              >
                <Text style={{ fontFamily: MONO_FONT, fontSize: 10, color: palette.inkMuted }}>
                  TRANSCRIPT ({voiceResult.detectedLanguage.toUpperCase()}) · REVIEW BEFORE SAVING
                </Text>
                <Text style={{ fontSize: 12.5, color: palette.ink }}>
                  &ldquo;{voiceResult.originalTranscript}&rdquo;
                </Text>
                {voiceResult.translatedText && (
                  <Text style={{ fontSize: 12, color: palette.inkSecondary }}>
                    English: {voiceResult.translatedText}
                  </Text>
                )}
                {voiceResult.clarificationQuestion && (
                  <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
                    {voiceResult.clarificationQuestion}
                  </Text>
                )}
              </View>
            )}
          </View>

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="What should LIFELOG remind you about?"
            placeholderTextColor={palette.inkMuted}
            style={[
              styles.input,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.line,
                color: palette.ink,
              },
            ]}
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Optional context or checklist..."
            placeholderTextColor={palette.inkMuted}
            style={[
              styles.input,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.line,
                color: palette.ink,
              },
            ]}
          />

          <Text style={{ fontSize: 11, fontWeight: '700', color: palette.inkMuted }}>
            QUICK PRESETS
          </Text>
          <View style={styles.rowWrap}>
            {QUICK_TIMES.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => setScheduledDate(preset.getDate())}
                style={[
                  styles.chip,
                  {
                    borderColor: palette.line,
                    backgroundColor: palette.surfaceElevated,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: palette.inkSecondary }}>
                  {preset.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <DateTimeField
            label="EXACT SCHEDULE"
            value={scheduledDate}
            onChange={setScheduledDate}
            palette={palette}
            mode="datetime"
          />

          <Text style={{ fontSize: 11, fontWeight: '700', color: palette.inkMuted }}>REPEAT</Text>
          <View style={styles.rowWrap}>
            {RECURRENCES.map((rec) => {
              const active = recurrence === rec.value;
              return (
                <Pressable
                  key={rec.value}
                  onPress={() => setRecurrence(rec.value)}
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
                    {rec.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {recurrence === 'custom' && (
            <View
              style={[
                styles.customRow,
                { backgroundColor: palette.surfaceElevated, borderColor: palette.line },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink, flex: 1 }}>
                Repeat every {customDays} day{customDays === 1 ? '' : 's'}
              </Text>
              <Pressable
                onPress={() => setCustomDays((n) => Math.max(1, n - 1))}
                style={[styles.stepBtn, { borderColor: palette.line }]}
              >
                <Ionicons name="remove" size={15} color={palette.ink} />
              </Pressable>
              <Pressable
                onPress={() => setCustomDays((n) => Math.min(365, n + 1))}
                style={[styles.stepBtn, { borderColor: palette.line }]}
              >
                <Ionicons name="add" size={15} color={palette.accent} />
              </Pressable>
            </View>
          )}

          {linkableEntries.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: palette.inkMuted }}>
                LINK TO TIMELINE ENTRY (OPTIONAL)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                <Pressable
                  onPress={() => setLinkedEntryId(null)}
                  style={[
                    styles.chip,
                    {
                      borderColor: linkedEntryId === null ? palette.accent : palette.line,
                      backgroundColor:
                        linkedEntryId === null ? palette.accentSoft : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: linkedEntryId === null ? palette.accent : palette.inkSecondary,
                    }}
                  >
                    None
                  </Text>
                </Pressable>
                {linkableEntries.map((entry) => {
                  const active = linkedEntryId === entry.id;
                  return (
                    <Pressable
                      key={entry.id}
                      onPress={() => setLinkedEntryId(entry.id)}
                      style={[
                        styles.chip,
                        {
                          maxWidth: 180,
                          borderColor: active ? palette.accent : palette.line,
                          backgroundColor: active ? palette.accentSoft : palette.surfaceElevated,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? palette.accent : palette.inkSecondary,
                        }}
                      >
                        {entry.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Compact Alert Sound Selector Row */}
          <View style={{ gap: 8 }}>
            <Pressable
              onPress={() => setSoundPickerOpen((v) => !v)}
              style={[
                styles.soundCompactRow,
                { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="volume-medium-outline" size={16} color={palette.ink} />
                <Text style={{ fontSize: 13, fontWeight: '600', color: palette.inkSecondary }}>
                  Alert sound
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.ink }}>
                  {getPulseSoundLabel(alertSound)} · {formatAlertRepeatLabel(alertRepeatCount)} ·{' '}
                  {alertDurationSeconds}s
                </Text>
                <Ionicons
                  name={soundPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={palette.inkMuted}
                />
              </View>
            </Pressable>

            {soundPickerOpen && (
              <View
                style={[
                  styles.soundExpandedBox,
                  { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                ]}
              >
                <View style={styles.rowWrap}>
                  {PULSE_ALERT_SOUNDS.map((sound) => {
                    const active = alertSound === sound.id;
                    const needsRecord = sound.id === 'custom' && !state.settings.customSoundUrl;
                    return (
                      <Pressable
                        key={sound.id}
                        onPress={() => {
                          if (needsRecord) {
                            void handleToggleInlineCustomTone();
                            return;
                          }
                          setAlertSound(sound.id);
                          void playMobilePulseAlertSound(sound.id, state.settings.customSoundUrl);
                        }}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? palette.accent : palette.line,
                            backgroundColor: active ? palette.accent : palette.canvas,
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
                          {sound.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Inline Record Custom Alert Tone */}
                <View style={styles.rowBetween}>
                  <Pressable
                    onPress={() => void handleToggleInlineCustomTone()}
                    disabled={savingCustomTone}
                    style={[
                      styles.translateChip,
                      {
                        borderColor: recordingCustomTone ? palette.danger : palette.lineStrong,
                        backgroundColor: recordingCustomTone ? palette.dangerBg : palette.canvas,
                      },
                    ]}
                  >
                    <Ionicons
                      name={recordingCustomTone ? 'stop' : 'mic-outline'}
                      size={14}
                      color={recordingCustomTone ? palette.danger : palette.ink}
                    />
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: recordingCustomTone ? palette.danger : palette.ink,
                      }}
                    >
                      {savingCustomTone
                        ? 'Saving tone...'
                        : recordingCustomTone
                          ? `Stop (${formatDurationSeconds(customToneElapsed)} / 0:30)`
                          : state.settings.customSoundUrl
                            ? 'Re-record custom sound'
                            : 'Record custom sound'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      previewPixelAlert({
                        title: title.trim() || 'Test LIFE PULSE alert',
                        alertSound,
                        alertRepeatCount,
                        alertDurationSeconds,
                      })
                    }
                    style={[
                      styles.translateChip,
                      { borderColor: palette.accent, backgroundColor: palette.accent },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: palette.accentForeground,
                      }}
                    >
                      Test alert
                    </Text>
                  </Pressable>
                </View>

                {/* Repeat Count */}
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.inkMuted }}>
                    REPEAT SOUND
                  </Text>
                  <View style={styles.rowWrap}>
                    {ALERT_REPEAT_OPTIONS.map((opt) => {
                      const active = alertRepeatCount === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => setAlertRepeatCount(opt.value)}
                          style={[
                            styles.chip,
                            {
                              borderColor: active ? palette.accent : palette.line,
                              backgroundColor: active ? palette.accent : palette.canvas,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: MONO_FONT,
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
                </View>

                {/* Max Duration */}
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.inkMuted }}>
                    MAX DURATION
                  </Text>
                  <View style={styles.rowWrap}>
                    {ALERT_DURATION_OPTIONS.map((opt) => {
                      const active = alertDurationSeconds === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => setAlertDurationSeconds(opt.value)}
                          style={[
                            styles.chip,
                            {
                              borderColor: active ? palette.accent : palette.line,
                              backgroundColor: active ? palette.accent : palette.canvas,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: MONO_FONT,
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
                </View>
              </View>
            )}
          </View>

          <Pressable
            onPress={handleAdd}
            style={[styles.fullBtn, { backgroundColor: palette.accent }]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 14, fontWeight: '700' }}>
              Schedule reminder & device alert
            </Text>
          </Pressable>
        </GlassSurface>
      )}

      {/* Segmented Tabs: Active / History / Delivery Logs */}
      <GlassSurface palette={palette} radius={10} contentStyle={styles.segment}>
        {(
          [
            { key: 'active', label: `Active (${activeReminders.length})` },
            { key: 'history', label: `History (${historyReminders.length})` },
            { key: 'logs', label: `Logs (${state.reminderLogs.length})` },
          ] as const
        ).map((item) => {
          const active = pulseTab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setPulseTab(item.key)}
              style={[styles.segmentBtn, active && { backgroundColor: palette.accent }]}
            >
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: active ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>

      {/* Active Tab */}
      {pulseTab === 'active' && (
        <View style={styles.section}>
          {activeReminders.length === 0 ? (
            <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
              <Text style={{ fontSize: 13, color: palette.inkMuted, textAlign: 'center' }}>
                No active reminders right now. Tap Remind above to schedule one with an on-device
                alert.
              </Text>
            </GlassSurface>
          ) : (
            activeReminders.map((rem) => (
              <GlassSurface key={rem.id} palette={palette} radius={20} contentStyle={styles.cardPad}>
                <View style={styles.rowBetween}>
                  <View style={styles.timePillRow}>
                    <View
                      style={[
                        styles.timeBadge,
                        {
                          backgroundColor:
                            rem.status === 'snoozed' ? palette.warningBg : palette.accentSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name="time"
                        size={12}
                        color={rem.status === 'snoozed' ? palette.warning : palette.accent}
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: rem.status === 'snoozed' ? palette.warning : palette.accent,
                        }}
                      >
                        {formatShortDate(rem.nextExecutionAt ?? rem.scheduledAt)} ·{' '}
                        {formatTime(rem.nextExecutionAt ?? rem.scheduledAt)}
                      </Text>
                    </View>
                    <View style={[styles.pill, { backgroundColor: palette.surfaceMuted }]}>
                      <Text
                        style={{ fontSize: 10, fontWeight: '700', color: palette.inkSecondary }}
                      >
                        {formatRecurrence(rem.recurrenceRule)}
                      </Text>
                    </View>
                    {rem.deviceNotificationId && (
                      <View style={[styles.pill, { backgroundColor: palette.successBg }]}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: palette.success }}>
                          Device alert
                        </Text>
                      </View>
                    )}
                    {rem.source === 'ai_approved' && (
                      <View style={[styles.pill, { backgroundColor: palette.typeColors.memory.bg }]}>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '700',
                            color: palette.typeColors.memory.fg,
                          }}
                        >
                          Approved AI
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <Text style={[styles.remTitle, { color: palette.ink }]}>{rem.title}</Text>
                {!!rem.description && (
                  <Text style={{ fontSize: 12.5, lineHeight: 18, color: palette.inkSecondary }}>
                    {rem.description}
                  </Text>
                )}

                {rem.entryId && (
                  <Pressable onPress={() => openEntryDetail(rem.entryId!)}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: palette.accent }}>
                      View linked timeline entry →
                    </Text>
                  </Pressable>
                )}

                <View style={styles.rowWrap}>
                  <Pressable
                    onPress={() => completeReminder(rem.id, true)}
                    style={[styles.smallPrimary, { backgroundColor: palette.accent }]}
                  >
                    <Ionicons name="checkmark" size={14} color={palette.accentForeground} />
                    <Text
                      style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}
                    >
                      {rem.recurrenceRule ? 'Done → Next' : 'Done'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => snoozeReminder(rem.id, 15)}
                    style={[
                      styles.smallOutline,
                      { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                    ]}
                  >
                    <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '700' }}>
                      +15m
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => snoozeReminder(rem.id, 60)}
                    style={[
                      styles.smallOutline,
                      { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                    ]}
                  >
                    <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '700' }}>+1h</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => startEditReminder(rem)}
                    style={[
                      styles.smallOutline,
                      { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                    ]}
                  >
                    <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '700' }}>Edit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => dismissReminder(rem.id)}
                    style={[styles.smallOutline, { borderColor: 'transparent' }]}
                  >
                    <Text style={{ color: palette.inkMuted, fontSize: 12, fontWeight: '600' }}>
                      Dismiss
                    </Text>
                  </Pressable>
                </View>

                {editingId === rem.id && (
                  <View
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: palette.line,
                      paddingTop: 10,
                      gap: 8,
                    }}
                  >
                    <Text style={{ fontFamily: MONO_FONT, fontSize: 10, color: palette.inkMuted }}>
                      EDIT & RESCHEDULE
                    </Text>
                    <TextInput
                      value={editTitle}
                      onChangeText={setEditTitle}
                      placeholder="Reminder title"
                      placeholderTextColor={palette.inkMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.line,
                          color: palette.ink,
                        },
                      ]}
                    />
                    <TextInput
                      value={editDescription}
                      onChangeText={setEditDescription}
                      placeholder="Notes (optional)"
                      placeholderTextColor={palette.inkMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: palette.line,
                          color: palette.ink,
                        },
                      ]}
                    />
                    <DateTimeField
                      label="RESCHEDULE TO"
                      value={editDate}
                      onChange={setEditDate}
                      palette={palette}
                      mode="datetime"
                    />
                    <View style={styles.rowWrap}>
                      {(['none', 'daily', 'weekly', 'monthly'] as const).map((rec) => {
                        const active = editRecurrence === rec;
                        return (
                          <Pressable
                            key={rec}
                            onPress={() => setEditRecurrence(rec)}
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
                                fontSize: 10.5,
                                fontWeight: '700',
                                color: active ? palette.accentForeground : palette.inkSecondary,
                              }}
                            >
                              {rec.toUpperCase()}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={styles.rowWrap}>
                      <Pressable
                        onPress={() => {
                          if (!editTitle.trim()) return;
                          updateReminder(rem.id, {
                            title: editTitle.trim(),
                            description: editDescription.trim(),
                            scheduledAt: editDate.toISOString(),
                            recurrence: editRecurrence,
                          });
                          setEditingId(null);
                        }}
                        style={[styles.smallPrimary, { backgroundColor: palette.accent }]}
                      >
                        <Text
                          style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}
                        >
                          Save changes
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setEditingId(null)}
                        style={[styles.smallOutline, { borderColor: palette.line }]}
                      >
                        <Text style={{ color: palette.inkSecondary, fontSize: 12, fontWeight: '700' }}>
                          Cancel
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </GlassSurface>
            ))
          )}
        </View>
      )}

      {/* History Tab */}
      {pulseTab === 'history' && (
        <View style={styles.section}>
          {historyReminders.length === 0 ? (
            <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
              <Text style={{ fontSize: 13, color: palette.inkMuted, textAlign: 'center' }}>
                Completed and dismissed reminders appear here.
              </Text>
            </GlassSurface>
          ) : (
            historyReminders.map((rem) => (
              <GlassSurface key={rem.id} palette={palette} radius={18} contentStyle={styles.cardPad}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.timePillRow}>
                      <View
                        style={[
                          styles.pill,
                          {
                            backgroundColor:
                              rem.status === 'completed'
                                ? palette.successBg
                                : palette.surfaceMuted,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '700',
                            color:
                              rem.status === 'completed'
                                ? palette.success
                                : palette.inkSecondary,
                          }}
                        >
                          {rem.status.toUpperCase()}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                        {formatShortDate(rem.updatedAt)} · {formatTime(rem.updatedAt)}
                      </Text>
                    </View>
                    <Text style={[styles.remTitle, { color: palette.ink }]}>{rem.title}</Text>
                  </View>
                  <Pressable onPress={() => confirmDelete(rem.id, rem.title)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={17} color={palette.danger} />
                  </Pressable>
                </View>
              </GlassSurface>
            ))
          )}
        </View>
      )}

      {/* Delivery Logs Tab */}
      {pulseTab === 'logs' && (
        <View style={styles.section}>
          {state.reminderLogs.length === 0 ? (
            <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
              <Text style={{ fontSize: 13, color: palette.inkMuted, textAlign: 'center' }}>
                Delivery events and quiet-hours deferrals are tracked separately from reminder
                status and appear here.
              </Text>
            </GlassSurface>
          ) : (
            state.reminderLogs.map((log) => (
              <GlassSurface key={log.id} palette={palette} radius={16} contentStyle={styles.cardPad}>
                <View style={styles.rowBetween}>
                  <Text
                    style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink, flex: 1 }}
                    numberOfLines={1}
                  >
                    {reminderTitleMap.get(log.reminderId) ?? 'Reminder'}
                  </Text>
                  <View
                    style={[
                      styles.pill,
                      {
                        backgroundColor:
                          log.deliveryStatus === 'delivered'
                            ? palette.successBg
                            : log.deliveryStatus === 'deferred'
                              ? palette.warningBg
                              : palette.dangerBg,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '700',
                        color:
                          log.deliveryStatus === 'delivered'
                            ? palette.success
                            : log.deliveryStatus === 'deferred'
                              ? palette.warning
                              : palette.danger,
                      }}
                    >
                      {log.deliveryOutcome === 'provider_accepted'
                        ? 'PUSH ACCEPTED'
                        : log.deliveryOutcome === 'expired_subscription'
                          ? 'EXPIRED SUB'
                          : log.deliveryOutcome === 'permanent_failed'
                            ? 'FAILED'
                            : (log.deliveryOutcome ?? log.deliveryStatus).toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
                  Channel: {log.channel.replace('_', ' ')} · Scheduled{' '}
                  {formatShortDate(log.scheduledFor)} {formatTime(log.scheduledFor)}
                </Text>
              </GlassSurface>
            ))
          )}
        </View>
      )}

      {/* 02 — AI Contextual Suggestions */}
      <View style={styles.section}>
        <SectionHeader
          index="02"
          title="Contextual Suggestions"
          palette={palette}
          right={
            <Text style={{ fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700', color: palette.inkMuted }}>
              APPROVAL REQUIRED
            </Text>
          }
        />

        {!state.settings.aiEnabled ? (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
            <Text style={{ fontSize: 13, color: palette.inkSecondary }}>
              AI assistance is turned off in Settings. Your scheduled reminders remain 100% active.
            </Text>
          </GlassSurface>
        ) : pendingSuggestions.length === 0 ? (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
            <Text style={{ fontSize: 12.5, color: palette.inkMuted }}>
              No pending suggestions. AI never silently modifies your timeline.
            </Text>
          </GlassSurface>
        ) : (
          pendingSuggestions.map((sug) => (
            <GlassSurface
              key={sug.id}
              palette={palette}
              radius={20}
              borderColor={palette.typeColors.memory.border}
              contentStyle={styles.cardPad}
            >
              <View style={styles.rowBetween}>
                <View style={[styles.pill, { backgroundColor: palette.typeColors.memory.bg }]}>
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color: palette.typeColors.memory.fg,
                    }}
                  >
                    AI SUGGESTION
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                  {formatShortDate(sug.suggestedAt)}
                </Text>
              </View>
              <Text style={[styles.remTitle, { color: palette.ink }]}>{sug.title}</Text>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: palette.inkSecondary }}>
                {sug.rationale}
              </Text>
              <View style={styles.rowWrap}>
                <Pressable
                  onPress={() => approveSuggestion(sug.id)}
                  style={[styles.smallPrimary, { backgroundColor: palette.accent }]}
                >
                  <Ionicons name="checkmark" size={14} color={palette.accentForeground} />
                  <Text style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}>
                    Approve & schedule
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => dismissSuggestion(sug.id)}
                  style={[
                    styles.smallOutline,
                    { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                  ]}
                >
                  <Text style={{ color: palette.inkSecondary, fontSize: 12, fontWeight: '700' }}>
                    Dismiss
                  </Text>
                </Pressable>
              </View>
            </GlassSurface>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 16 },
  heroRow: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 12 },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  previewIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  soundExpandedBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  voiceCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  voiceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  voiceRecordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  translateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  voiceTranscriptBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 9,
    gap: 4,
  },
  segment: { flexDirection: 'row', padding: 3, gap: 3 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 7 },
  cardPad: { padding: 16, gap: 10 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  remTitle: { fontSize: 15, fontWeight: '700' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  timePillRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  chip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3.5 },
  smallPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  smallOutline: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
});

import React from 'react';
import {
  Alert,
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
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { DateTimeField } from '../components/DateTimeField';
import { GlassSurface } from '../components/GlassSurface';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ALERT_DURATION_OPTIONS,
  ALERT_REPEAT_OPTIONS,
  playMobilePulseAlertSound,
  PULSE_ALERT_SOUNDS,
  type PulseAlertSoundId,
} from '../lib/alert-sounds';
import { cloudExportPersonalData } from '../lib/cloud-sync';
import { formatDurationSeconds, formatHHMM, getDateKey, parseHHMM } from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';
import type { ThemePreference } from '../types/domain';

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Asia/Manila',
  'Asia/Tokyo',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Australia/Sydney',
];

function hhmmToDate(hhmm: string, fallbackHour: number): Date {
  const { hours, minutes } = parseHHMM(hhmm, fallbackHour, 0);
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export function SettingsScreen() {
  const {
    cloudEnabled,
    syncing,
    state,
    palette,
    authUpdatePassword,
    refreshCloudWorkspace,
    deleteCloudAccount,
    updateProfile,
    updateSettings,
    previewPixelAlert,
    uploadCustomAlertSound,
    loadSampleData,
    clearWorkspace,
    signOutLocal,
    showToast,
  } = useWorkspace();

  const [name, setName] = React.useState(state.profile.displayName);
  const [timezone, setTimezone] = React.useState(state.profile.timezone);
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [updatingPassword, setUpdatingPassword] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const [uploadingSound, setUploadingSound] = React.useState(false);
  const soundRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const soundRecorderState = useAudioRecorderState(soundRecorder, 200);
  const customToneSec = Math.round((soundRecorderState.durationMillis ?? 0) / 1000);

  // Auto-stop custom alert tone recording at 30 seconds to keep alert clips crisp
  React.useEffect(() => {
    if (soundRecorderState.isRecording && customToneSec >= 30) {
      void handleToggleCustomToneRecord();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundRecorderState.isRecording, customToneSec]);

  const handleToggleCustomToneRecord = async () => {
    try {
      if (soundRecorderState.isRecording) {
        await soundRecorder.stop();
        const uri = soundRecorder.uri;
        if (!uri) return;
        setUploadingSound(true);
        try {
          await uploadCustomAlertSound(uri, 'audio/mp4', `custom-alert-${Date.now()}.m4a`);
        } catch (err) {
          Alert.alert(
            'Custom sound failed',
            err instanceof Error ? err.message : 'Unable to save custom alert sound.'
          );
        } finally {
          setUploadingSound(false);
        }
        return;
      }

      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone needed', 'Allow microphone permission to record a custom alert tone.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await soundRecorder.prepareToRecordAsync();
      soundRecorder.record();
    } catch {
      Alert.alert('Recording unavailable', 'Could not record a custom alert tone on this device.');
    }
  };

  const detectedTz = React.useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);

  const tzChoices = React.useMemo(
    () => Array.from(new Set([state.profile.timezone, detectedTz, ...COMMON_TIMEZONES])),
    [state.profile.timezone, detectedTz]
  );

  const handleExportPersonalData = async () => {
    setExporting(true);
    try {
      const exportData = cloudEnabled
        ? await cloudExportPersonalData()
        : {
            exportVersion: '1.0',
            exportedAt: new Date().toISOString(),
            product: 'LIFELOG',
            profile: state.profile,
            settings: state.settings,
            entries: state.entries,
            reminders: state.reminders,
            reminderLogs: state.reminderLogs,
            goals: state.goals,
          };
      const payload = JSON.stringify(exportData, null, 2);
      const fileName = `lifelog-export-${getDateKey(new Date())}.json`;
      const exportFile = new File(Paths.cache, fileName);
      exportFile.create({ overwrite: true });
      exportFile.write(payload);

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(exportFile.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Export LIFELOG Personal Data',
        });
        showToast('Personal data exported.');
      } else {
        Alert.alert('Export Ready', `Saved export file to:\n${exportFile.uri}`);
      }
    } catch {
      Alert.alert('Export Failed', 'Could not create the JSON export file on this device.');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== 'DELETE') {
      Alert.alert('Confirmation Required', 'Type DELETE in all caps to permanently erase your account.');
      return;
    }
    setDeleting(true);
    const res = await deleteCloudAccount('DELETE');
    setDeleting(false);
    if (!res.ok) {
      Alert.alert('Deletion Failed', res.error ?? 'Could not delete account right now.');
    }
  };

  const handleClear = () => {
    Alert.alert(
      'Clear local workspace?',
      'This removes all locally saved entries, reminders, and goals on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear all', style: 'destructive', onPress: clearWorkspace },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View>
        <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>01 — SETTINGS</Text>
        <Text style={[styles.heading, { color: palette.ink }]}>Workspace & Privacy</Text>
      </View>

      {/* Profile & Timezone */}
      <GlassSurface palette={palette} radius={14} strong contentStyle={styles.cardPad}>
        <Text style={[styles.monoSection, { color: palette.inkMuted }]}>01 — PROFILE & TIMEZONE</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Display name"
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

        <View style={{ gap: 6 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: palette.inkSecondary }}>
              Timezone ({timezone})
            </Text>
            <Pressable onPress={() => setTimezone(detectedTz)}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.accent }}>
                Use device ({detectedTz})
              </Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tzRow}
          >
            {tzChoices.map((tz) => {
              const active = timezone === tz;
              return (
                <Pressable
                  key={tz}
                  onPress={() => setTimezone(tz)}
                  style={[
                    styles.tzChip,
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
                    {tz}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <Pressable
          onPress={() => {
            if (name.trim()) {
              updateProfile({ displayName: name.trim(), timezone });
            }
          }}
          style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
        >
          <Text style={{ color: palette.accentForeground, fontWeight: '700' }}>
            Save profile & timezone
          </Text>
        </Pressable>
      </GlassSurface>

      {/* Appearance */}
      <GlassSurface palette={palette} radius={14} contentStyle={styles.cardPad}>
        <Text style={[styles.monoSection, { color: palette.inkMuted }]}>02 — APPEARANCE</Text>
        <View style={styles.rowGap}>
          {(['light', 'dark', 'system'] as ThemePreference[]).map((mode) => {
            const active = state.settings.theme === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => updateSettings({ theme: mode })}
                style={[
                  styles.themeChip,
                  {
                    borderColor: active ? palette.accent : palette.line,
                    backgroundColor: active ? palette.accent : palette.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: MONO_FONT,
                    fontSize: 11.5,
                    fontWeight: '700',
                    color: active ? palette.accentForeground : palette.inkSecondary,
                    textTransform: 'uppercase',
                  }}
                >
                  {mode}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </GlassSurface>

      {/* Notifications & Quiet Hours */}
      <GlassSurface palette={palette} radius={14} contentStyle={styles.cardPad}>
        <Text style={[styles.monoSection, { color: palette.inkMuted }]}>
          03 — REMINDERS & QUIET HOURS
        </Text>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
              On-device reminder alerts
            </Text>
            <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
              Schedule local Expo Go notifications when creating reminders
            </Text>
          </View>
          <Switch
            value={state.settings.inAppNotificationsEnabled}
            onValueChange={(v) => updateSettings({ inAppNotificationsEnabled: v })}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: palette.line }]} />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
              Animated pixel alert pop-up
            </Text>
            <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
              Show dot-matrix pop-up alert with Done &amp; Snooze controls
            </Text>
          </View>
          <Switch
            value={state.settings.pixelAlertsEnabled}
            onValueChange={(v) => updateSettings({ pixelAlertsEnabled: v })}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: palette.line }]} />

        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.ink }}>
              Default Alert Sound
            </Text>
            <Pressable
              onPress={() =>
                previewPixelAlert({
                  alertSound: state.settings.defaultAlertSound,
                  alertRepeatCount: state.settings.alertRepeatCount,
                  alertDurationSeconds: state.settings.alertDurationSeconds,
                })
              }
              style={[
                styles.tzChip,
                { borderColor: palette.accent, backgroundColor: palette.accent },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: palette.accentForeground }}>
                Preview Alert
              </Text>
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            {PULSE_ALERT_SOUNDS.map((sound) => {
              const selected = state.settings.defaultAlertSound === sound.id;
              const isCustomMissing = sound.id === 'custom' && !state.settings.customSoundUrl;
              return (
                <View
                  key={sound.id}
                  style={[
                    styles.soundOptionRow,
                    {
                      borderColor: selected ? palette.accent : palette.line,
                      backgroundColor: selected ? palette.surfaceMuted : palette.surfaceElevated,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      if (isCustomMissing) {
                        void handleToggleCustomToneRecord();
                        return;
                      }
                      updateSettings({ defaultAlertSound: sound.id as PulseAlertSoundId });
                      void playMobilePulseAlertSound(sound.id, state.settings.customSoundUrl);
                    }}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={17}
                      color={selected ? palette.accent : palette.inkMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }}>
                        {sound.label}
                      </Text>
                      <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                        {sound.id === 'custom' && soundRecorderState.isRecording
                          ? `Recording ${formatDurationSeconds(customToneSec)} / 0:30 — tap stop to save`
                          : sound.id === 'custom' && uploadingSound
                            ? 'Saving custom alert clip...'
                            : sound.id === 'custom' && state.settings.customSoundUrl
                              ? 'Saved custom alert clip — tap mic to re-record'
                              : sound.description}
                      </Text>
                    </View>
                  </Pressable>

                  {sound.id === 'custom' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {state.settings.customSoundUrl && !soundRecorderState.isRecording && (
                        <Pressable
                          onPress={() =>
                            void playMobilePulseAlertSound('custom', state.settings.customSoundUrl)
                          }
                          accessibilityLabel="Play custom alert clip"
                          style={[
                            styles.soundPlayBtn,
                            { borderColor: palette.lineStrong, backgroundColor: palette.canvas },
                          ]}
                        >
                          <Ionicons name="volume-medium-outline" size={14} color={palette.ink} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => void handleToggleCustomToneRecord()}
                        disabled={uploadingSound}
                        accessibilityLabel={
                          soundRecorderState.isRecording
                            ? 'Stop recording custom alert'
                            : 'Record custom alert sound'
                        }
                        style={[
                          styles.soundPlayBtn,
                          {
                            borderColor: soundRecorderState.isRecording
                              ? palette.danger
                              : palette.lineStrong,
                            backgroundColor: soundRecorderState.isRecording
                              ? palette.dangerBg
                              : palette.canvas,
                          },
                        ]}
                      >
                        <Ionicons
                          name={soundRecorderState.isRecording ? 'stop' : 'mic-outline'}
                          size={14}
                          color={soundRecorderState.isRecording ? palette.danger : palette.ink}
                        />
                      </Pressable>
                    </View>
                  ) : (
                    sound.id !== 'silent' && (
                      <Pressable
                        onPress={() =>
                          void playMobilePulseAlertSound(sound.id, state.settings.customSoundUrl)
                        }
                        accessibilityLabel={`Preview ${sound.label}`}
                        style={[
                          styles.soundPlayBtn,
                          { borderColor: palette.lineStrong, backgroundColor: palette.canvas },
                        ]}
                      >
                        <Ionicons name="volume-medium-outline" size={14} color={palette.ink} />
                      </Pressable>
                    )
                  )}
                </View>
              );
            })}
          </View>
          {/* Repeat Count & Max Alert Duration */}
          <View style={{ gap: 8, paddingTop: 4 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.inkSecondary }}>
              REPEAT COUNT
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {ALERT_REPEAT_OPTIONS.map((opt) => {
                const active = state.settings.alertRepeatCount === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => updateSettings({ alertRepeatCount: opt.value })}
                    style={[
                      styles.tzChip,
                      {
                        borderColor: active ? palette.accent : palette.line,
                        backgroundColor: active ? palette.accent : palette.surfaceElevated,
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

            <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.inkSecondary, marginTop: 2 }}>
              MAX DURATION
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {ALERT_DURATION_OPTIONS.map((opt) => {
                const active = state.settings.alertDurationSeconds === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => updateSettings({ alertDurationSeconds: opt.value })}
                    style={[
                      styles.tzChip,
                      {
                        borderColor: active ? palette.accent : palette.line,
                        backgroundColor: active ? palette.accent : palette.surfaceElevated,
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

          <Text style={{ fontSize: 11, color: palette.inkMuted, lineHeight: 16 }}>
            Standard, Vibrate, and Silent apply natively in Expo Go background alerts. Bundled
            custom chimes play in previews and foreground alerts, and fire on the lock screen in
            EAS builds.
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: palette.line }]} />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
              Quiet hours ({state.settings.quietHoursStart} – {state.settings.quietHoursEnd})
            </Text>
            <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
              Defer scheduled alerts until quiet hours end
            </Text>
          </View>
          <Switch
            value={state.settings.quietHoursEnabled}
            onValueChange={(v) => updateSettings({ quietHoursEnabled: v })}
          />
        </View>

        {state.settings.quietHoursEnabled && (
          <View style={styles.quietGrid}>
            <View style={{ flex: 1 }}>
              <DateTimeField
                label="Quiet Start"
                value={hhmmToDate(state.settings.quietHoursStart, 22)}
                onChange={(d) =>
                  updateSettings({ quietHoursStart: formatHHMM(d.getHours(), d.getMinutes()) })
                }
                palette={palette}
                mode="time"
              />
            </View>
            <View style={{ flex: 1 }}>
              <DateTimeField
                label="Quiet End"
                value={hhmmToDate(state.settings.quietHoursEnd, 7)}
                onChange={(d) =>
                  updateSettings({ quietHoursEnd: formatHHMM(d.getHours(), d.getMinutes()) })
                }
                palette={palette}
                mode="time"
              />
            </View>
          </View>
        )}
      </GlassSurface>

      {/* AI & Privacy Controls */}
      <GlassSurface palette={palette} radius={14} contentStyle={styles.cardPad}>
        <Text style={[styles.monoSection, { color: palette.inkMuted }]}>04 — AI & PRIVACY</Text>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
              AI contextual suggestions
            </Text>
            <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
              Core app remains 100% functional without AI
            </Text>
          </View>
          <Switch
            value={state.settings.aiEnabled}
            onValueChange={(v) => updateSettings({ aiEnabled: v })}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: palette.line }]} />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
              Voice transcription consent
            </Text>
            <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
              Explicit opt-in required for future optional audio transcription
            </Text>
          </View>
          <Switch
            value={state.settings.audioTranscriptionConsent}
            onValueChange={(v) => updateSettings({ audioTranscriptionConsent: v })}
          />
        </View>
      </GlassSurface>

      {/* Personal Data Ownership & Workspace Controls */}
      <GlassSurface palette={palette} radius={14} contentStyle={styles.cardPad}>
        <Text style={[styles.monoSection, { color: palette.inkMuted }]}>
          05 — DATA EXPORT & WORKSPACE
        </Text>
        {cloudEnabled && (
          <Pressable
            onPress={() => void refreshCloudWorkspace()}
            disabled={syncing}
            style={[
              styles.outlineBtn,
              { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
            ]}
          >
            <Ionicons name="sync-outline" size={16} color={palette.ink} />
            <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '700' }}>
              {syncing ? 'Syncing with Supabase...' : 'Sync now with Supabase Cloud'}
            </Text>
          </Pressable>
        )}
        <Pressable
          onPress={handleExportPersonalData}
          disabled={exporting}
          style={[
            styles.outlineBtn,
            { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
          ]}
        >
          <Ionicons name="download-outline" size={16} color={palette.accent} />
          <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '700' }}>
            {exporting ? 'Preparing JSON export...' : 'Export personal data (JSON)'}
          </Text>
        </Pressable>
        {!cloudEnabled && (
          <>
            <Pressable
              onPress={loadSampleData}
              style={[
                styles.outlineBtn,
                { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
              ]}
            >
              <Ionicons name="layers-outline" size={16} color={palette.accent} />
              <Text style={{ color: palette.accent, fontSize: 13, fontWeight: '700' }}>
                Load sample timeline
              </Text>
            </Pressable>
            <Pressable
              onPress={handleClear}
              style={[
                styles.outlineBtn,
                { borderColor: palette.dangerBorder, backgroundColor: palette.dangerBg },
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={palette.danger} />
              <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '700' }}>
                Clear local workspace
              </Text>
            </Pressable>
          </>
        )}
        <Pressable
          onPress={signOutLocal}
          style={[
            styles.outlineBtn,
            { borderColor: palette.lineStrong, backgroundColor: palette.surfaceElevated },
          ]}
        >
          <Ionicons name="log-out-outline" size={16} color={palette.ink} />
          <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '700' }}>
            {cloudEnabled ? 'Sign out of LIFELOG' : 'Return to Sign In screen'}
          </Text>
        </Pressable>

        {cloudEnabled && (
          <>
            <View style={[styles.divider, { backgroundColor: palette.line }]} />
            <Text style={[styles.monoSection, { color: palette.inkMuted }]}>
              CHANGE PASSWORD
            </Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="New password (min 10 characters)"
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
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Confirm new password"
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
            <Pressable
              disabled={updatingPassword}
              onPress={async () => {
                if (newPassword.length < 10) {
                  Alert.alert('Password Too Short', 'Use at least 10 characters.');
                  return;
                }
                if (newPassword !== confirmPassword) {
                  Alert.alert('Mismatch', 'Passwords do not match.');
                  return;
                }
                setUpdatingPassword(true);
                const res = await authUpdatePassword(newPassword);
                setUpdatingPassword(false);
                if (!res.ok) {
                  Alert.alert('Update Failed', res.error ?? 'Could not update password.');
                } else {
                  setNewPassword('');
                  setConfirmPassword('');
                }
              }}
              style={[
                styles.outlineBtn,
                { borderColor: palette.lineStrong, backgroundColor: palette.surfaceElevated },
              ]}
            >
              <Ionicons name="key-outline" size={16} color={palette.ink} />
              <Text style={{ color: palette.ink, fontSize: 13, fontWeight: '700' }}>
                {updatingPassword ? 'Updating password...' : 'Update password'}
              </Text>
            </Pressable>

            <View style={[styles.divider, { backgroundColor: palette.line }]} />
            <Pressable
              onPress={() => {
                setDeleteOpen((v) => !v);
                setDeleteConfirmText('');
              }}
              style={[
                styles.outlineBtn,
                { borderColor: palette.dangerBorder, backgroundColor: palette.dangerBg },
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={palette.danger} />
              <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '700' }}>
                {deleteOpen ? 'Cancel account deletion' : 'Delete account permanently'}
              </Text>
            </Pressable>

            {deleteOpen && (
              <View style={[styles.deleteConfirmBox, { borderColor: palette.lineStrong, backgroundColor: palette.canvas }]}>
                <Text style={{ fontSize: 12, lineHeight: 17, color: palette.inkSecondary }}>
                  This permanently erases your timeline, reminders, private photos, voice notes, and
                  login account. Type <Text style={{ fontFamily: MONO_FONT, fontWeight: '700', color: palette.ink }}>DELETE</Text> below to confirm.
                </Text>
                <TextInput
                  value={deleteConfirmText}
                  onChangeText={setDeleteConfirmText}
                  placeholder="Type DELETE"
                  placeholderTextColor={palette.inkMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.line,
                      color: palette.ink,
                      fontFamily: MONO_FONT,
                    },
                  ]}
                />
                <Pressable
                  onPress={() => void handleConfirmDeleteAccount()}
                  disabled={deleting || deleteConfirmText.trim() !== 'DELETE'}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor:
                        deleteConfirmText.trim() === 'DELETE' ? palette.danger : palette.line,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color:
                        deleteConfirmText.trim() === 'DELETE'
                          ? palette.accentForeground
                          : palette.inkMuted,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {deleting ? 'Deleting permanently...' : 'Confirm permanent deletion'}
                  </Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </GlassSurface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 16 },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 3 },
  cardPad: { padding: 15, gap: 12 },
  monoSection: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  tzRow: { gap: 6, paddingVertical: 2 },
  tzChip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  primaryBtn: { borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  rowGap: { flexDirection: 'row', gap: 8 },
  themeChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  soundOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  soundPlayBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietGrid: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  divider: { height: 1 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 11,
  },
  deleteConfirmBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
});

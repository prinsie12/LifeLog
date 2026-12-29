import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useWorkspace } from '../context/WorkspaceContext';
import { callMobileCaptureParse } from '../lib/ai-client';
import { formatShortDate, formatTime } from '../lib/dates';
import {
  parseMobileCaptureDeterministically,
  type MobileDeterministicCapture,
} from '../lib/deterministic-capture';
import { MONO_FONT } from '../theme/tokens';
import type { TimelineEntryType } from '../types/domain';

export function OneLineCaptureBar() {
  const { cloudEnabled, state, palette, createEntry, createReminder } = useWorkspace();
  const [text, setText] = React.useState('');
  const [aiOverride, setAiOverride] = React.useState<MobileDeterministicCapture | null>(null);
  const [refining, setRefining] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const trimmed = text.trim();
  const deterministic = React.useMemo(
    () => (trimmed ? parseMobileCaptureDeterministically(trimmed) : null),
    [trimmed]
  );

  const preview =
    aiOverride && aiOverride.originalInput === trimmed ? aiOverride : deterministic;

  const handleRefine = async () => {
    if (!trimmed) return;
    setRefining(true);
    setNotice(null);
    const res = await callMobileCaptureParse(trimmed, state.profile.timezone);
    setRefining(false);
    if (!res.ok || !res.data) {
      setNotice(res.error ?? 'Using deterministic parser.');
      return;
    }
    setAiOverride({
      originalInput: trimmed,
      intent: res.data.intent,
      title: res.data.title,
      scheduledAt: res.data.scheduledAt,
      isAmbiguousDate: res.data.isAmbiguousDate,
      ambiguityReason: res.data.clarificationQuestion ?? res.data.ambiguityReason,
      suggestedTags: res.data.suggestedTags,
      shouldCreateReminder: res.data.shouldCreateReminder,
      parserSource: res.data.parserSource,
    });
  };

  const handleSave = () => {
    if (!preview) return;
    const resolvedIso =
      preview.scheduledAt ??
      (preview.shouldCreateReminder
        ? new Date(Date.now() + 60 * 60 * 1000).toISOString()
        : new Date().toISOString());

    if (preview.shouldCreateReminder) {
      createEntry({
        type: 'activity',
        title: preview.title,
        content: preview.originalInput,
        startAt: resolvedIso,
        tags: preview.suggestedTags,
      });
      createReminder({
        title: preview.title,
        description: preview.originalInput,
        scheduledAt: resolvedIso,
        recurrence: 'none',
        entryId: null,
      });
    } else {
      const entryType: TimelineEntryType =
        preview.intent === 'reminder' ? 'activity' : preview.intent;
      createEntry({
        type: entryType,
        title: preview.title,
        content: preview.originalInput,
        startAt: resolvedIso,
        tags: preview.suggestedTags,
      });
    }

    setText('');
    setAiOverride(null);
    setNotice(null);
  };

  return (
    <View
      style={[
        styles.wrapper,
        { backgroundColor: palette.surface, borderColor: palette.line },
      ]}
    >
      <View style={styles.inputRow}>
        <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>CAPTURE</Text>
        <TextInput
          value={text}
          onChangeText={(val) => {
            setText(val);
            setNotice(null);
          }}
          placeholder='e.g. "Tomorrow 9am remind me to review proposal"'
          placeholderTextColor={palette.inkMuted}
          returnKeyType="done"
          onSubmitEditing={handleSave}
          style={[styles.input, { color: palette.ink }]}
        />
        <Pressable
          onPress={handleSave}
          disabled={!trimmed}
          style={[
            styles.saveBtn,
            {
              backgroundColor: trimmed ? palette.accent : palette.surfaceMuted,
            },
          ]}
        >
          <Ionicons
            name="return-down-back"
            size={15}
            color={trimmed ? palette.accentForeground : palette.inkMuted}
          />
        </Pressable>
      </View>

      {preview && (
        <View style={[styles.previewBox, { borderTopColor: palette.line }]}>
          <View style={styles.metaRow}>
            <View style={styles.badges}>
              <Text
                style={[
                  styles.badgeText,
                  { borderColor: palette.line, color: palette.inkSecondary },
                ]}
              >
                {(preview.shouldCreateReminder ? 'REMINDER' : preview.intent).toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.badgeText,
                  { borderColor: palette.line, color: palette.inkMuted },
                ]}
              >
                {preview.parserSource === 'hybrid_ai' ? 'AI' : 'LOCAL'}
              </Text>
              {preview.scheduledAt && (
                <Text style={[styles.scheduleText, { color: palette.inkSecondary }]}>
                  {formatShortDate(preview.scheduledAt)} · {formatTime(preview.scheduledAt)}
                </Text>
              )}
            </View>
            {cloudEnabled && state.signedIn && state.settings.aiEnabled && (
              <Pressable onPress={() => void handleRefine()} disabled={refining}>
                {refining ? (
                  <ActivityIndicator size="small" color={palette.ink} />
                ) : (
                  <Text style={[styles.actionLink, { color: palette.ink }]}>REFINE AI</Text>
                )}
              </Pressable>
            )}
          </View>

          <Text style={[styles.previewTitle, { color: palette.ink }]} numberOfLines={2}>
            {preview.title}
          </Text>

          {preview.ambiguityReason && (
            <Text style={[styles.hintText, { color: palette.inkMuted }]}>
              {preview.ambiguityReason}
            </Text>
          )}

          {notice && <Text style={[styles.hintText, { color: palette.inkMuted }]}>{notice}</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  eyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 2,
  },
  saveBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    flex: 1,
  },
  badgeText: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  scheduleText: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
  },
  actionLink: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 11,
  },
});

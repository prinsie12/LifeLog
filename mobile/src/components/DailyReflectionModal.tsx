import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useWorkspace } from '../context/WorkspaceContext';
import { callMobileReflectionAssist } from '../lib/ai-client';
import { getDateKey } from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';

export function DailyReflectionModal() {
  const { cloudEnabled, state, palette, reflectionOpen, closeReflection, saveDailyReflection } =
    useWorkspace();
  const [highlight, setHighlight] = React.useState('');
  const [gratitude, setGratitude] = React.useState('');
  const [tomorrowFocus, setTomorrowFocus] = React.useState('');
  const [mood, setMood] = React.useState<number | null>(null);
  const [editingToday, setEditingToday] = React.useState(false);

  const [assistLoading, setAssistLoading] = React.useState(false);
  const [assistError, setAssistError] = React.useState<string | null>(null);
  const [assistData, setAssistData] = React.useState<{
    summary: string;
    themes: string[];
    suggestedQuestions: string[];
  } | null>(null);

  const hydratedRefId = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!reflectionOpen) {
      hydratedRefId.current = null;
      return;
    }
    const todayKey = getDateKey(new Date(), state.profile.timezone);
    const existing = (state.dailyReflections ?? []).find(
      (r) => r.reflectionDate === todayKey
    );
    const nextId = existing?.id ?? '__none__';
    if (hydratedRefId.current === nextId) return;
    hydratedRefId.current = nextId;
    setEditingToday(Boolean(existing));
    setHighlight(existing?.responses[0]?.answer ?? '');
    setGratitude(existing?.responses[1]?.answer ?? '');
    setTomorrowFocus(existing?.responses[2]?.answer ?? '');
    setMood(existing?.moodScore ?? null);
    setAssistError(null);
    setAssistData(null);
  }, [reflectionOpen, state.dailyReflections, state.profile.timezone]);

  const handleRequestAssist = async () => {
    setAssistLoading(true);
    setAssistError(null);
    const res = await callMobileReflectionAssist({
      date: getDateKey(new Date(), state.profile.timezone),
      draftHighlight: highlight || undefined,
      draftGratitude: gratitude || undefined,
      draftNotes: tomorrowFocus || undefined,
    });
    setAssistLoading(false);
    if (!res.ok || !res.data) {
      setAssistError(res.error ?? 'Reflection assistant unavailable.');
      return;
    }
    setAssistData(res.data);
  };

  const handleSave = () => {
    if (!highlight.trim() && !gratitude.trim() && !tomorrowFocus.trim()) return;
    saveDailyReflection({ highlight, gratitude, tomorrowFocus, moodScore: mood });
    closeReflection();
  };

  return (
    <Modal visible={reflectionOpen} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: palette.canvas }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { borderBottomColor: palette.line }]}>
          <Text style={[styles.title, { color: palette.ink }]}>Daily Reflection</Text>
          <Pressable onPress={closeReflection} hitSlop={10}>
            <Ionicons name="close" size={22} color={palette.inkSecondary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {cloudEnabled && state.signedIn && (
            <View
              style={[
                styles.assistBox,
                { borderColor: palette.line, backgroundColor: palette.surface },
              ]}
            >
              <View style={styles.assistHeader}>
                <Text style={[styles.assistEyebrow, { color: palette.inkMuted }]}>
                  AI REFLECTION ASSIST
                </Text>
                <Pressable
                  onPress={() => void handleRequestAssist()}
                  disabled={!state.settings.aiEnabled || assistLoading}
                  style={[styles.assistBtn, { borderColor: palette.line }]}
                >
                  {assistLoading ? (
                    <ActivityIndicator size="small" color={palette.ink} />
                  ) : (
                    <Text style={[styles.assistBtnText, { color: palette.ink }]}>
                      {state.settings.aiEnabled ? 'SUGGEST' : 'AI OFF'}
                    </Text>
                  )}
                </Pressable>
              </View>

              {assistError && (
                <Text style={{ fontSize: 11.5, color: palette.inkSecondary }}>{assistError}</Text>
              )}

              {assistData && (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, lineHeight: 17, color: palette.inkSecondary }}>
                    {assistData.summary}
                  </Text>
                  {assistData.suggestedQuestions.map((q) => (
                    <Pressable
                      key={q}
                      onPress={() =>
                        setHighlight((prev) => (prev.trim() ? `${prev}\n${q} ` : `${q} `))
                      }
                      style={[
                        styles.promptChip,
                        { borderColor: palette.line, backgroundColor: palette.canvas },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, color: palette.ink }}>{q}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.ink }]}>What stood out today?</Text>
            <TextInput
              value={highlight}
              onChangeText={setHighlight}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              placeholder="A moment, conversation, or lesson worth remembering..."
              placeholderTextColor={palette.inkMuted}
              style={[
                styles.textarea,
                { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.ink }]}>One thing worth appreciating</Text>
            <TextInput
              value={gratitude}
              onChangeText={setGratitude}
              multiline
              numberOfLines={2}
              textAlignVertical="top"
              placeholder="Optional..."
              placeholderTextColor={palette.inkMuted}
              style={[
                styles.textarea,
                { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.ink }]}>Focus for tomorrow</Text>
            <TextInput
              value={tomorrowFocus}
              onChangeText={setTomorrowFocus}
              multiline
              numberOfLines={2}
              textAlignVertical="top"
              placeholder="What matters most next?"
              placeholderTextColor={palette.inkMuted}
              style={[
                styles.textarea,
                { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.ink }]}>Energy / Mood (1–5)</Text>
            <View style={styles.moodRow}>
              {[1, 2, 3, 4, 5].map((score) => {
                const active = mood === score;
                return (
                  <Pressable
                    key={score}
                    onPress={() => setMood(active ? null : score)}
                    style={[
                      styles.moodBtn,
                      {
                        borderColor: active ? palette.accent : palette.line,
                        backgroundColor: active ? palette.accent : palette.surface,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: '700',
                        color: active ? palette.accentForeground : palette.inkSecondary,
                      }}
                    >
                      {score}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { borderTopColor: palette.line, backgroundColor: palette.surface },
          ]}
        >
          <Pressable
            onPress={handleSave}
            style={[styles.saveBtn, { backgroundColor: palette.accent }]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 15, fontWeight: '700' }}>
              {editingToday ? "Update today's reflection" : 'Save reflection to timeline'}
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
    padding: 18,
    borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontWeight: '700' },
  body: { padding: 18, gap: 16 },
  assistBox: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  assistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assistEyebrow: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  assistBtn: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 },
  assistBtnText: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700' },
  promptChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  textarea: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, minHeight: 74 },
  moodRow: { flexDirection: 'row', gap: 8 },
  moodBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  footer: { padding: 16, borderTopWidth: 1 },
  saveBtn: { borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
});

import React from 'react';
import {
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

export function DailyReflectionModal() {
  const { palette, reflectionOpen, closeReflection, saveDailyReflection } = useWorkspace();
  const [highlight, setHighlight] = React.useState('');
  const [gratitude, setGratitude] = React.useState('');
  const [tomorrowFocus, setTomorrowFocus] = React.useState('');
  const [mood, setMood] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!reflectionOpen) return;
    setHighlight('');
    setGratitude('');
    setTomorrowFocus('');
    setMood(null);
  }, [reflectionOpen]);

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
              Save reflection to timeline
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

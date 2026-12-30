import React from 'react';
import {
  ActivityIndicator,
  Image,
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
import { formatFullDate, getDateKey } from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';

const LIFELOG_MASCOT = require('../../assets/lifelog-mascot.png');

interface MoodOption {
  score: number;
  label: string;
  reflectionNote: string;
  pixels: readonly string[];
}

const MOOD_OPTIONS: readonly MoodOption[] = [
  {
    score: 1,
    label: 'Rough',
    reflectionNote: 'Heavy days deserve a gentle place to land.',
    pixels: [
      '.........',
      '.1.....1.',
      '..1...1..',
      '.........',
      '...111...',
      '..1...1..',
      '.........',
    ],
  },
  {
    score: 2,
    label: 'Low',
    reflectionNote: 'Quiet, low-energy days still count.',
    pixels: [
      '.........',
      '.........',
      '.11...11.',
      '.........',
      '..11111..',
      '.........',
      '.........',
    ],
  },
  {
    score: 3,
    label: 'Calm',
    reflectionNote: 'Steady days build quiet momentum.',
    pixels: [
      '.........',
      '..1...1..',
      '..1...1..',
      '.........',
      '..1...1..',
      '...111...',
      '.........',
    ],
  },
  {
    score: 4,
    label: 'Good',
    reflectionNote: 'Capture what made today feel good.',
    pixels: [
      '.........',
      '..1...1..',
      '..1...1..',
      '.........',
      '.1.....1.',
      '..11111..',
      '.........',
    ],
  },
  {
    score: 5,
    label: 'Radiant',
    reflectionNote: 'Hold onto this spark for your future self.',
    pixels: [
      '..1...1..',
      '.1.1.1.1.',
      '.........',
      '.1.....1.',
      '.1111111.',
      '..11111..',
      '.........',
    ],
  },
];

const WRITING_STARTERS = [
  'A small win today:',
  'Something I learned:',
  'A moment to keep:',
  'A good conversation:',
] as const;

function PixelMoodFace({
  pixels,
  activeColor,
  dimColor,
}: {
  pixels: readonly string[];
  activeColor: string;
  dimColor: string;
}) {
  return (
    <View style={styles.pixelFaceGrid} accessibilityElementsHidden>
      {pixels.map((row, r) => (
        <View key={r} style={styles.pixelFaceRow}>
          {row.split('').map((cell, c) => (
            <View
              key={c}
              style={[
                styles.pixelCell,
                { backgroundColor: cell === '1' ? activeColor : dimColor },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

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

  const hasContent = Boolean(highlight.trim() || gratitude.trim() || tomorrowFocus.trim());
  const totalWords =
    countWords(highlight) + countWords(gratitude) + countWords(tomorrowFocus);
  const selectedMood = MOOD_OPTIONS.find((m) => m.score === mood) ?? null;
  const formattedDate = formatFullDate(new Date(), state.profile.timezone).toUpperCase();

  const handleInsertStarter = (starter: string) => {
    setHighlight((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return `${starter} `;
      return `${trimmed}\n${starter} `;
    });
  };

  const handleSave = () => {
    if (!hasContent) return;
    saveDailyReflection({ highlight, gratitude, tomorrowFocus, moodScore: mood });
    closeReflection();
  };

  return (
    <Modal visible={reflectionOpen} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: palette.canvas }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Calm Borderless Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Image source={LIFELOG_MASCOT} style={styles.headerMascot} resizeMode="contain" />
            <View>
              <Text style={[styles.dateLabel, { color: palette.inkMuted }]}>{formattedDate}</Text>
              <Text style={[styles.title, { color: palette.ink }]}>Daily Reflection</Text>
            </View>
          </View>
          <Pressable
            onPress={closeReflection}
            hitSlop={10}
            accessibilityLabel="Close reflection"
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
          {/* 1. Expressive Pixel-Face Mood Check-in */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: palette.ink }]}>How did today feel?</Text>
              {selectedMood && (
                <Text style={[styles.moodPill, { color: palette.inkSecondary, backgroundColor: palette.surfaceMuted }]}>
                  {selectedMood.label.toUpperCase()}
                </Text>
              )}
            </View>

            <View style={styles.moodRow}>
              {MOOD_OPTIONS.map((option) => {
                const active = mood === option.score;
                return (
                  <Pressable
                    key={option.score}
                    onPress={() => setMood(active ? null : option.score)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Mood: ${option.label}`}
                    style={[
                      styles.moodTile,
                      {
                        backgroundColor: active ? palette.accent : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <PixelMoodFace
                      pixels={option.pixels}
                      activeColor={active ? palette.accentForeground : palette.ink}
                      dimColor="transparent"
                    />
                    <Text
                      style={[
                        styles.moodLabel,
                        { color: active ? palette.accentForeground : palette.inkSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.moodNote, { color: palette.inkMuted }]}>
              {selectedMood
                ? selectedMood.reflectionNote
                : 'Tap a face to check in before you write.'}
            </Text>
          </View>

          {/* 2. Prompt 01 — Highlight of the day + Tappable Starters */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.promptTitleRow}>
              <View style={[styles.promptIconBadge, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="sunny-outline" size={14} color={palette.ink} />
              </View>
              <Text style={[styles.cardTitle, { color: palette.ink, flex: 1 }]}>
                What stood out today?
              </Text>
              <Text style={[styles.stepTag, { color: palette.inkMuted }]}>01</Text>
            </View>

            <TextInput
              value={highlight}
              onChangeText={setHighlight}
              multiline
              textAlignVertical="top"
              placeholder="Write freely — a small moment, a win, or a thought worth keeping..."
              placeholderTextColor={palette.inkMuted}
              style={[styles.journalInput, { color: palette.ink, minHeight: 92 }]}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.startersRow}
            >
              {WRITING_STARTERS.map((starter) => (
                <Pressable
                  key={starter}
                  onPress={() => handleInsertStarter(starter)}
                  style={[styles.starterChip, { backgroundColor: palette.surfaceMuted }]}
                >
                  <Text style={[styles.starterChipText, { color: palette.inkSecondary }]}>
                    + {starter}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* 3. Prompt 02 — Gratitude */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.promptTitleRow}>
              <View style={[styles.promptIconBadge, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="heart-outline" size={14} color={palette.ink} />
              </View>
              <Text style={[styles.cardTitle, { color: palette.ink, flex: 1 }]}>
                One thing worth appreciating
              </Text>
              <Text style={[styles.stepTag, { color: palette.inkMuted }]}>02</Text>
            </View>

            <TextInput
              value={gratitude}
              onChangeText={setGratitude}
              multiline
              textAlignVertical="top"
              placeholder="A person, quiet moment, or detail you're glad happened..."
              placeholderTextColor={palette.inkMuted}
              style={[styles.journalInput, { color: palette.ink, minHeight: 68 }]}
            />
          </View>

          {/* 4. Prompt 03 — Tomorrow's focus */}
          <View style={[styles.card, { backgroundColor: palette.surface }]}>
            <View style={styles.promptTitleRow}>
              <View style={[styles.promptIconBadge, { backgroundColor: palette.surfaceMuted }]}>
                <Ionicons name="compass-outline" size={14} color={palette.ink} />
              </View>
              <Text style={[styles.cardTitle, { color: palette.ink, flex: 1 }]}>
                Focus for tomorrow
              </Text>
              <Text style={[styles.stepTag, { color: palette.inkMuted }]}>03</Text>
            </View>

            <TextInput
              value={tomorrowFocus}
              onChangeText={setTomorrowFocus}
              multiline
              textAlignVertical="top"
              placeholder="One meaningful priority to wake up with..."
              placeholderTextColor={palette.inkMuted}
              style={[styles.journalInput, { color: palette.ink, minHeight: 68 }]}
            />
          </View>

          {/* 5. Quiet Optional AI Prompt Helper */}
          {cloudEnabled && state.signedIn && (
            <View style={[styles.assistCard, { backgroundColor: palette.surface }]}>
              <View style={styles.assistHeader}>
                <View style={styles.assistTitleRow}>
                  <Ionicons name="book-outline" size={15} color={palette.inkSecondary} />
                  <Text style={[styles.assistTitle, { color: palette.inkSecondary }]}>
                    Need a nudge from today&apos;s timeline?
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleRequestAssist()}
                  disabled={!state.settings.aiEnabled || assistLoading}
                  style={[styles.assistBtn, { backgroundColor: palette.surfaceMuted }]}
                >
                  {assistLoading ? (
                    <ActivityIndicator size="small" color={palette.ink} />
                  ) : (
                    <Text style={[styles.assistBtnText, { color: palette.ink }]}>
                      {state.settings.aiEnabled ? 'Prompt me' : 'AI off'}
                    </Text>
                  )}
                </Pressable>
              </View>

              {assistError && (
                <Text style={{ fontSize: 12, color: palette.inkSecondary }}>{assistError}</Text>
              )}

              {assistData && (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12.5, lineHeight: 18, color: palette.inkSecondary }}>
                    {assistData.summary}
                  </Text>
                  {assistData.suggestedQuestions.map((q) => (
                    <Pressable
                      key={q}
                      onPress={() => handleInsertStarter(q)}
                      style={[styles.promptChip, { backgroundColor: palette.surfaceMuted }]}
                    >
                      <Text style={{ fontSize: 12, color: palette.ink }}>+ {q}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* Clean Borderless Bottom Bar */}
        <View style={[styles.footer, { backgroundColor: palette.canvas }]}>
          <Pressable
            onPress={handleSave}
            disabled={!hasContent}
            style={[
              styles.saveBtn,
              {
                backgroundColor: palette.accent,
                opacity: hasContent ? 1 : 0.4,
              },
            ]}
          >
            <Text style={{ color: palette.accentForeground, fontSize: 15, fontWeight: '700' }}>
              {editingToday ? "Update today's reflection" : 'Save reflection to timeline'}
            </Text>
            {totalWords > 0 && (
              <Text
                style={{
                  color: palette.accentForeground,
                  fontFamily: MONO_FONT,
                  fontSize: 11,
                  opacity: 0.78,
                }}
              >
                {totalWords} {totalWords === 1 ? 'word' : 'words'}
              </Text>
            )}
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
    width: 44,
    height: 36,
  },
  dateLabel: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24, gap: 12 },
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: { fontSize: 14.5, fontWeight: '700', letterSpacing: -0.2 },
  moodPill: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  moodRow: {
    flexDirection: 'row',
    gap: 7,
  },
  moodTile: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pixelFaceGrid: {
    gap: 1.5,
  },
  pixelFaceRow: {
    flexDirection: 'row',
    gap: 1.5,
  },
  pixelCell: {
    width: 2.5,
    height: 2.5,
    borderRadius: 0.5,
  },
  moodLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  moodNote: {
    fontSize: 12,
    lineHeight: 17,
  },
  promptTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  promptIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTag: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  journalInput: {
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: 2,
    paddingHorizontal: 0,
  },
  startersRow: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 2,
  },
  starterChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  starterChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  assistCard: {
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  assistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  assistTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  assistTitle: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  assistBtn: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  assistBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  promptChip: {
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
  },
  saveBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
});

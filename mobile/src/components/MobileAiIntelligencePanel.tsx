import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  callMobileGoalInsights,
  callMobileMemoryAssistant,
  callMobilePeriodSummary,
  callMobileSyncEmbeddings,
} from '../lib/ai-client';
import { MONO_FONT } from '../theme/tokens';
import { GlassSurface } from './GlassSurface';

type MobileAiTab = 'ask' | 'summary' | 'goals';

export function MobileAiIntelligencePanel() {
  const { cloudEnabled, state, palette, openEntryDetail } = useWorkspace();
  const aiEnabled = state.settings.aiEnabled;
  const [tab, setTab] = React.useState<MobileAiTab>('ask');

  const [question, setQuestion] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [syncMessage, setSyncMessage] = React.useState<string | null>(null);

  const [askResult, setAskResult] = React.useState<{
    answer: string;
    insufficientEvidence: boolean;
    citations: Array<{ sourceId: string; sourceType: string; title: string; date: string }>;
    missingInformationNote: string | null;
  } | null>(null);

  const [summaryPeriod, setSummaryPeriod] = React.useState<'weekly' | 'monthly'>('weekly');
  const [summaryResult, setSummaryResult] = React.useState<{
    periodStart: string;
    periodEnd: string;
    headline: string;
    overview: string;
    verifiedObservations: Array<{ statement: string }>;
    interpretations: Array<{ statement: string }>;
    cached: boolean;
  } | null>(null);

  const [goalResult, setGoalResult] = React.useState<{
    overview: string;
    proposedNextSteps: Array<{ actionType: string; title: string; rationale: string }>;
  } | null>(null);

  if (!cloudEnabled || !state.signedIn) {
    return null;
  }

  const handleSync = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await callMobileSyncEmbeddings(25);
    setLoading(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Semantic sync unavailable.');
      return;
    }
    setSyncMessage(
      `Indexed ${res.data.embedded} entries (${res.data.skippedUnchanged} unchanged).`
    );
  };

  const handleAsk = async () => {
    if (!question.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    const res = await callMobileMemoryAssistant(question.trim(), false);
    setLoading(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Could not query memories.');
      return;
    }
    setAskResult(res.data);
  };

  const handleSummary = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await callMobilePeriodSummary(summaryPeriod, false);
    setLoading(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Could not generate summary.');
      return;
    }
    setSummaryResult(res.data);
  };

  const handleGoals = async (persistSuggestions: boolean) => {
    setLoading(true);
    setErrorMsg(null);
    const res = await callMobileGoalInsights(persistSuggestions);
    setLoading(false);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Could not analyze goals.');
      return;
    }
    setGoalResult(res.data);
  };

  return (
    <GlassSurface palette={palette} radius={16} strong contentStyle={styles.pad}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>
            04 — PERSONAL INTELLIGENCE
          </Text>
          <Text style={[styles.heading, { color: palette.ink }]}>Grounded Memory AI</Text>
        </View>
        {aiEnabled && (
          <Pressable
            onPress={() => void handleSync()}
            disabled={loading}
            style={[styles.miniBtn, { borderColor: palette.line }]}
          >
            <Text style={[styles.miniBtnText, { color: palette.ink }]}>SYNC INDEX</Text>
          </Pressable>
        )}
      </View>

      {!aiEnabled ? (
        <Text style={{ fontSize: 12, color: palette.inkSecondary }}>
          AI assistance is disabled in Settings. Enable AI in Settings to query your memories or
          generate grounded summaries.
        </Text>
      ) : (
        <>
          <View style={[styles.tabRow, { borderColor: palette.line }]}>
            {(
              [
                { id: 'ask', label: 'ASK' },
                { id: 'summary', label: 'SUMMARIES' },
                { id: 'goals', label: 'GOALS' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setTab(item.id);
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.tabBtn,
                    active && { backgroundColor: palette.accent },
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
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {syncMessage && (
            <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, color: palette.inkMuted }}>
              {syncMessage}
            </Text>
          )}
          {errorMsg && (
            <Text style={{ fontSize: 12, color: palette.inkSecondary }}>{errorMsg}</Text>
          )}

          {tab === 'ask' && (
            <View style={styles.block}>
              <View style={styles.inputRow}>
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder="Ask about your recorded timeline..."
                  placeholderTextColor={palette.inkMuted}
                  style={[
                    styles.input,
                    { borderColor: palette.line, color: palette.ink, backgroundColor: palette.canvas },
                  ]}
                />
                <Pressable
                  onPress={() => void handleAsk()}
                  disabled={loading || !question.trim()}
                  style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={palette.accentForeground} />
                  ) : (
                    <Text style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}>
                      Ask
                    </Text>
                  )}
                </Pressable>
              </View>

              {askResult && (
                <View style={[styles.resultBox, { borderColor: palette.line, backgroundColor: palette.canvas }]}>
                  <Text style={{ fontSize: 13, lineHeight: 19, color: palette.ink }}>
                    {askResult.answer}
                  </Text>
                  {askResult.missingInformationNote && (
                    <Text style={{ fontSize: 11.5, color: palette.inkMuted }}>
                      {askResult.missingInformationNote}
                    </Text>
                  )}
                  {askResult.citations.length > 0 && (
                    <View style={styles.citWrap}>
                      {askResult.citations.map((cit) => (
                        <Pressable
                          key={cit.sourceId}
                          onPress={() => {
                            if (cit.sourceType === 'timeline_entry') openEntryDetail(cit.sourceId);
                          }}
                          style={[styles.citChip, { borderColor: palette.line }]}
                        >
                          <Text style={{ fontFamily: MONO_FONT, fontSize: 10, color: palette.ink }}>
                            {cit.title} ({cit.date.slice(0, 10)})
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>
          )}

          {tab === 'summary' && (
            <View style={styles.block}>
              <View style={styles.rowGap}>
                {(['weekly', 'monthly'] as const).map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setSummaryPeriod(p)}
                    style={[
                      styles.miniBtn,
                      {
                        borderColor: summaryPeriod === p ? palette.accent : palette.line,
                        backgroundColor: summaryPeriod === p ? palette.accent : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: MONO_FONT,
                        fontSize: 10.5,
                        fontWeight: '700',
                        color: summaryPeriod === p ? palette.accentForeground : palette.inkSecondary,
                      }}
                    >
                      {p.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => void handleSummary()}
                  disabled={loading}
                  style={[styles.primaryBtn, { backgroundColor: palette.accent, flex: 1 }]}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={palette.accentForeground} />
                  ) : (
                    <Text style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}>
                      Generate
                    </Text>
                  )}
                </Pressable>
              </View>

              {summaryResult && (
                <View style={[styles.resultBox, { borderColor: palette.line, backgroundColor: palette.canvas }]}>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 10, color: palette.inkMuted }}>
                    {summaryResult.periodStart} → {summaryResult.periodEnd}
                    {summaryResult.cached ? ' · CACHED' : ''}
                  </Text>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
                    {summaryResult.headline}
                  </Text>
                  <Text style={{ fontSize: 12.5, lineHeight: 18, color: palette.inkSecondary }}>
                    {summaryResult.overview}
                  </Text>
                </View>
              )}
            </View>
          )}

          {tab === 'goals' && (
            <View style={styles.block}>
              <View style={styles.rowGap}>
                <Pressable
                  onPress={() => void handleGoals(false)}
                  disabled={loading}
                  style={[styles.primaryBtn, { backgroundColor: palette.accent, flex: 1 }]}
                >
                  <Text style={{ color: palette.accentForeground, fontSize: 12, fontWeight: '700' }}>
                    Analyze goals
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleGoals(true)}
                  disabled={loading}
                  style={[styles.miniBtn, { borderColor: palette.line }]}
                >
                  <Text style={[styles.miniBtnText, { color: palette.ink }]}>QUEUE STEPS</Text>
                </Pressable>
              </View>

              {goalResult && (
                <View style={[styles.resultBox, { borderColor: palette.line, backgroundColor: palette.canvas }]}>
                  <Text style={{ fontSize: 12.5, lineHeight: 18, color: palette.ink }}>
                    {goalResult.overview}
                  </Text>
                  {goalResult.proposedNextSteps.map((step) => (
                    <View
                      key={`${step.actionType}-${step.title}`}
                      style={[styles.stepCard, { borderColor: palette.line }]}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.ink }}>
                        {step.title}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: palette.inkSecondary }}>
                        {step.rationale}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </>
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 15, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  heading: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  miniBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  miniBtnText: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700' },
  tabRow: { flexDirection: 'row', borderWidth: 1, borderRadius: 9, padding: 3, gap: 3 },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 6 },
  block: { gap: 10 },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  primaryBtn: { borderRadius: 9, paddingHorizontal: 14, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  resultBox: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  citWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  citChip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  stepCard: { borderWidth: 1, borderRadius: 8, padding: 9, gap: 3 },
});

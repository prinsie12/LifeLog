import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassSurface } from '../components/GlassSurface';
import { MobileAiIntelligencePanel } from '../components/MobileAiIntelligencePanel';
import { SectionHeader } from '../components/SectionHeader';
import { useWorkspace } from '../context/WorkspaceContext';
import { computeMobileInsights, type InsightsWindow } from '../lib/analytics';
import { formatShortDate } from '../lib/dates';
import { MONO_FONT } from '../theme/tokens';

export function InsightsScreen() {
  const {
    state,
    palette,
    openQuickCapture,
    openEntryDetail,
    createGoal,
    updateGoal,
    updateGoalProgress,
    deleteGoal,
    createMilestone,
    toggleMilestoneAchieved,
    deleteMilestone,
  } = useWorkspace();

  const [windowMode, setWindowMode] = React.useState<InsightsWindow>('month');
  const [showGoalForm, setShowGoalForm] = React.useState(false);
  const [goalTitle, setGoalTitle] = React.useState('');
  const [goalDesc, setGoalDesc] = React.useState('');

  const [showMilestoneForm, setShowMilestoneForm] = React.useState(false);
  const [milestoneTitle, setMilestoneTitle] = React.useState('');
  const [milestoneGoalId, setMilestoneGoalId] = React.useState<string | null>(null);

  const [editingGoalId, setEditingGoalId] = React.useState<string | null>(null);
  const [editGoalTitle, setEditGoalTitle] = React.useState('');
  const [editGoalDesc, setEditGoalDesc] = React.useState('');

  const metrics = computeMobileInsights(
    state.entries,
    windowMode,
    new Date(),
    state.profile.timezone
  );
  const maxDay = Math.max(1, ...metrics.cadence.map((c) => c.count));

  const relationalMilestones = state.milestones ?? [];
  const milestones = state.entries
    .filter((e) => !e.archivedAt && !e.isDraft && e.type === 'milestone')
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());

  const handleStartEditGoal = (id: string, title: string, description: string) => {
    setEditingGoalId(id);
    setEditGoalTitle(title);
    setEditGoalDesc(description);
  };

  const handleConfirmDeleteGoal = (id: string, title: string) => {
    Alert.alert('Delete goal?', `Remove "${title}" from Life Insights?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteGoal(id) },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View>
        <Text style={[styles.eyebrow, { color: palette.inkMuted }]}>01 — LIFE INSIGHTS</Text>
        <Text style={[styles.heading, { color: palette.ink }]}>Momentum & Analytics</Text>
      </View>

      <GlassSurface palette={palette} radius={10} contentStyle={styles.segment}>
        {(
          [
            { v: 'week', l: '7 days' },
            { v: 'month', l: '30 days' },
            { v: 'all', l: 'All time' },
          ] as const
        ).map((item) => {
          const active = windowMode === item.v;
          return (
            <Pressable
              key={item.v}
              onPress={() => setWindowMode(item.v)}
              style={[styles.segmentBtn, active && { backgroundColor: palette.accent }]}
            >
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 11,
                  fontWeight: '700',
                  color: active ? palette.accentForeground : palette.inkSecondary,
                }}
              >
                {item.l}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>

      <View style={styles.statGrid}>
        <GlassSurface
          palette={palette}
          radius={20}
          style={{ flex: 1 }}
          contentStyle={styles.statCard}
        >
          <Text style={[styles.statLabel, { color: palette.inkMuted }]}>Completion Rate</Text>
          <Text style={[styles.statVal, { color: palette.accent }]}>
            {metrics.completionRate !== null ? `${metrics.completionRate}%` : '—'}
          </Text>
          <Text style={[styles.statSub, { color: palette.inkSecondary }]}>
            {metrics.activitiesCompleted}/{metrics.activitiesTotal} activities
          </Text>
        </GlassSurface>

        <GlassSurface
          palette={palette}
          radius={20}
          style={{ flex: 1 }}
          contentStyle={styles.statCard}
        >
          <Text style={[styles.statLabel, { color: palette.inkMuted }]}>Memories Saved</Text>
          <Text style={[styles.statVal, { color: palette.typeColors.memory.fg }]}>
            {metrics.memoriesCount}
          </Text>
          <Text style={[styles.statSub, { color: palette.inkSecondary }]}>
            +{metrics.reflectionsCount} reflections
          </Text>
        </GlassSurface>
      </View>

      {/* 7-Day Cadence */}
      <GlassSurface palette={palette} radius={20} strong contentStyle={styles.cardPad}>
        <Text style={[styles.sectionTitle, { color: palette.ink }]}>7-Day Cadence</Text>
        <View style={styles.barsRow}>
          {metrics.cadence.map((day) => {
            const hPct =
              day.count === 0 ? 10 : Math.max(22, Math.round((day.count / maxDay) * 100));
            return (
              <View key={day.dateKey} style={styles.barCol}>
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.inkMuted }}>
                  {day.count}
                </Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${hPct}%`,
                        backgroundColor: day.count > 0 ? palette.accent : palette.surfaceMuted,
                      },
                    ]}
                  />
                </View>
                <Text style={{ fontSize: 11, fontWeight: '600', color: palette.inkSecondary }}>
                  {day.label}
                </Text>
              </View>
            );
          })}
        </View>
      </GlassSurface>

      {/* 02 — Goals */}
      <View style={styles.section}>
        <SectionHeader
          index="02"
          title={`Goals (${state.goals.length})`}
          palette={palette}
          right={
            <Pressable onPress={() => setShowGoalForm((v) => !v)}>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', color: palette.ink }}>
                {showGoalForm ? 'CANCEL' : '+ ADD GOAL'}
              </Text>
            </Pressable>
          }
        />

        {showGoalForm && (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
            <TextInput
              value={goalTitle}
              onChangeText={setGoalTitle}
              placeholder="Goal title..."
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
              value={goalDesc}
              onChangeText={setGoalDesc}
              placeholder="Why this matters (optional)..."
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
              onPress={() => {
                if (goalTitle.trim()) {
                  createGoal(goalTitle, goalDesc, null);
                  setGoalTitle('');
                  setGoalDesc('');
                  setShowGoalForm(false);
                }
              }}
              style={[styles.saveBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={{ color: palette.accentForeground, fontWeight: '700' }}>Save goal</Text>
            </Pressable>
          </GlassSurface>
        )}

        {state.goals.length === 0 ? (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
            <Text style={{ fontSize: 12.5, color: palette.inkMuted, textAlign: 'center' }}>
              No goals tracked yet. Add a personal goal to track steady progress.
            </Text>
          </GlassSurface>
        ) : (
          state.goals.map((goal) => {
            const isEditing = editingGoalId === goal.id;
            return (
              <GlassSurface key={goal.id} palette={palette} radius={18} contentStyle={styles.cardPad}>
                {isEditing ? (
                  <View style={{ gap: 8 }}>
                    <TextInput
                      value={editGoalTitle}
                      onChangeText={setEditGoalTitle}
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
                      value={editGoalDesc}
                      onChangeText={setEditGoalDesc}
                      placeholder="Description..."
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
                    <View style={styles.goalBtns}>
                      <Pressable
                        onPress={() => setEditingGoalId(null)}
                        style={[
                          styles.stepBtn,
                          { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                        ]}
                      >
                        <Text style={{ color: palette.inkSecondary, fontSize: 12, fontWeight: '700' }}>
                          Cancel
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          if (editGoalTitle.trim()) {
                            updateGoal(goal.id, {
                              title: editGoalTitle.trim(),
                              description: editGoalDesc.trim(),
                            });
                            setEditingGoalId(null);
                          }
                        }}
                        style={[
                          styles.stepBtn,
                          { borderColor: palette.accent, backgroundColor: palette.accent },
                        ]}
                      >
                        <Text
                          style={{
                            color: palette.accentForeground,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          Save
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={styles.rowBetween}>
                      <Text
                        style={{ fontSize: 14.5, fontWeight: '700', color: palette.ink, flex: 1 }}
                      >
                        {goal.title}
                      </Text>
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.accent }}>
                        {goal.progressPercent}%
                      </Text>
                    </View>
                    {!!goal.description && (
                      <Text style={{ fontSize: 12, color: palette.inkSecondary }}>
                        {goal.description}
                      </Text>
                    )}
                    <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor:
                              goal.progressPercent === 100 ? palette.success : palette.accent,
                            width: `${goal.progressPercent}%`,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.rowBetween}>
                      <View style={styles.goalBtns}>
                        <Pressable
                          onPress={() => updateGoalProgress(goal.id, goal.progressPercent - 10)}
                          style={[
                            styles.stepBtn,
                            { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                          ]}
                        >
                          <Text style={{ color: palette.ink, fontSize: 12, fontWeight: '700' }}>
                            -10%
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => updateGoalProgress(goal.id, goal.progressPercent + 10)}
                          style={[
                            styles.stepBtn,
                            { borderColor: palette.line, backgroundColor: palette.surfaceElevated },
                          ]}
                        >
                          <Text style={{ color: palette.accent, fontSize: 12, fontWeight: '700' }}>
                            +10%
                          </Text>
                        </Pressable>
                      </View>
                      <View style={styles.goalBtns}>
                        <Pressable
                          onPress={() =>
                            handleStartEditGoal(goal.id, goal.title, goal.description)
                          }
                          hitSlop={6}
                        >
                          <Ionicons name="create-outline" size={17} color={palette.inkSecondary} />
                        </Pressable>
                        <Pressable
                          onPress={() => handleConfirmDeleteGoal(goal.id, goal.title)}
                          hitSlop={6}
                        >
                          <Ionicons name="trash-outline" size={17} color={palette.danger} />
                        </Pressable>
                      </View>
                    </View>
                  </>
                )}
              </GlassSurface>
            );
          })
        )}
      </View>

      {/* 03 — Personal Milestones */}
      <View style={styles.section}>
        <SectionHeader
          index="03"
          title={`Milestones (${relationalMilestones.length + milestones.length})`}
          palette={palette}
          right={
            <Pressable onPress={() => setShowMilestoneForm((v) => !v)}>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', color: palette.ink }}>
                {showMilestoneForm ? 'CANCEL' : '+ ADD MILESTONE'}
              </Text>
            </Pressable>
          }
        />

        {showMilestoneForm && (
          <GlassSurface palette={palette} radius={16} contentStyle={styles.cardPad}>
            <TextInput
              value={milestoneTitle}
              onChangeText={setMilestoneTitle}
              placeholder="Milestone title..."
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
            {state.goals.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <Pressable
                  onPress={() => setMilestoneGoalId(null)}
                  style={[
                    styles.stepBtn,
                    {
                      borderColor: milestoneGoalId === null ? palette.accent : palette.line,
                      backgroundColor: milestoneGoalId === null ? palette.accent : palette.surface,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: milestoneGoalId === null ? palette.accentForeground : palette.inkSecondary,
                    }}
                  >
                    Standalone
                  </Text>
                </Pressable>
                {state.goals.map((g) => {
                  const active = milestoneGoalId === g.id;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => setMilestoneGoalId(g.id)}
                      style={[
                        styles.stepBtn,
                        {
                          borderColor: active ? palette.accent : palette.line,
                          backgroundColor: active ? palette.accent : palette.surface,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: active ? palette.accentForeground : palette.inkSecondary,
                        }}
                      >
                        {g.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            <Pressable
              onPress={() => {
                if (milestoneTitle.trim()) {
                  createMilestone({
                    title: milestoneTitle.trim(),
                    goalId: milestoneGoalId,
                    targetDate: null,
                  });
                  setMilestoneTitle('');
                  setMilestoneGoalId(null);
                  setShowMilestoneForm(false);
                }
              }}
              style={[styles.saveBtn, { backgroundColor: palette.accent }]}
            >
              <Text style={{ color: palette.accentForeground, fontWeight: '700' }}>
                Save goal milestone
              </Text>
            </Pressable>
          </GlassSurface>
        )}

        {relationalMilestones.length > 0 && (
          <GlassSurface palette={palette} radius={16} contentStyle={styles.cardPad}>
            {relationalMilestones.map((ms, idx) => {
              const linkedGoal = ms.goalId
                ? state.goals.find((g) => g.id === ms.goalId) ?? null
                : null;
              return (
                <View
                  key={ms.id}
                  style={[
                    styles.milestoneRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 10 },
                  ]}
                >
                  <Pressable onPress={() => toggleMilestoneAchieved(ms.id)} hitSlop={8}>
                    <Ionicons
                      name={ms.status === 'achieved' ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={palette.ink}
                    />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '700',
                        color: palette.ink,
                        textDecorationLine: ms.status === 'achieved' ? 'line-through' : 'none',
                      }}
                    >
                      {ms.title}
                    </Text>
                    <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                      {linkedGoal ? `Goal: ${linkedGoal.title}` : 'Goal milestone'} · {ms.status}
                    </Text>
                  </View>
                  <Pressable onPress={() => deleteMilestone(ms.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={palette.inkMuted} />
                  </Pressable>
                </View>
              );
            })}
          </GlassSurface>
        )}

        {relationalMilestones.length === 0 && milestones.length === 0 ? (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
            <Text style={{ fontSize: 12.5, color: palette.inkMuted, textAlign: 'center' }}>
              Add goal milestones above or capture chronological Milestone entries on your timeline.
            </Text>
          </GlassSurface>
        ) : milestones.length > 0 ? (
          <GlassSurface palette={palette} radius={18} contentStyle={styles.cardPad}>
            {milestones.map((ms, idx) => (
              <Pressable
                key={ms.id}
                onPress={() => openEntryDetail(ms.id)}
                style={[
                  styles.milestoneRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 10 },
                ]}
              >
                <View
                  style={[
                    styles.milestoneIcon,
                    {
                      backgroundColor: palette.typeColors.milestone.bg,
                      borderColor: palette.typeColors.milestone.border,
                    },
                  ]}
                >
                  <Ionicons name="trophy-outline" size={15} color={palette.typeColors.milestone.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
                    {ms.title}
                  </Text>
                  <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                    {formatShortDate(ms.startAt, state.profile.timezone)} · {ms.status}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color={palette.inkMuted} />
              </Pressable>
            ))}
          </GlassSurface>
        ) : null}
      </View>

      {metrics.citedEntries.length > 0 && (
        <GlassSurface palette={palette} radius={20} contentStyle={styles.cardPad}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>Cited Timeline Entries</Text>
          {metrics.citedEntries.map((entry) => (
            <Pressable
              key={entry.id}
              onPress={() => openEntryDetail(entry.id)}
              style={[styles.citeRow, { borderTopColor: palette.line }]}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
                {entry.title}
              </Text>
              <Text style={{ fontSize: 11, color: palette.inkMuted }}>
                {formatShortDate(entry.startAt)}
              </Text>
            </Pressable>
          ))}
        </GlassSurface>
      )}
      {/* Stage N3 Grounded Personal Intelligence (Shared Server AI) */}
      <MobileAiIntelligencePanel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 16 },
  eyebrow: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 3 },
  segment: { flexDirection: 'row', padding: 3, gap: 3 },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 7 },
  statGrid: { flexDirection: 'row', gap: 10 },
  statCard: { padding: 15, gap: 4 },
  statLabel: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  statVal: { fontFamily: MONO_FONT, fontSize: 26, fontWeight: '800' },
  statSub: { fontSize: 11.5 },
  cardPad: { padding: 16, gap: 10 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', height: 118, gap: 8 },
  barCol: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  barFill: { width: '100%', borderRadius: 6 },
  progressTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  goalBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 6 },
  input: { borderWidth: 1, borderRadius: 12, padding: 11, fontSize: 14 },
  saveBtn: { borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  milestoneIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  citeRow: { borderTopWidth: 1, paddingTop: 9, gap: 2 },
});

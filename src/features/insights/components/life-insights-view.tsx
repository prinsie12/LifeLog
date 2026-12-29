'use client';

import * as React from 'react';
import { BarChart3, BookOpen, Check, Flag, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { ENTRY_TYPE_META } from '@/components/timeline/entry-meta';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { AiIntelligencePanel } from '@/features/insights/components/ai-intelligence-panel';
import {
  computeLifeInsights,
  type InsightsWindow,
} from '@/features/insights/analytics';
import { formatShortDateInTimeZone } from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';
import type { TimelineEntryType } from '@/types/domain';

const WINDOWS: Array<{ value: InsightsWindow; label: string }> = [
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'all', label: 'All recorded' },
];

export function LifeInsightsView() {
  const {
    state,
    openQuickCapture,
    openEntryDetail,
    openReflectionModal,
    createGoal,
    updateGoal,
    updateGoalProgress,
    deleteGoal,
    createMilestone,
    updateMilestone,
    toggleMilestoneAchieved,
    deleteMilestone,
  } = useWorkspace();

  const timeZone = state.profile.timezone;
  const [windowMode, setWindowMode] = React.useState<InsightsWindow>('month');
  const [showGoalForm, setShowGoalForm] = React.useState(false);
  const [goalTitle, setGoalTitle] = React.useState('');
  const [goalDescription, setGoalDescription] = React.useState('');
  const [goalTargetDate, setGoalTargetDate] = React.useState('');

  const [showMilestoneForm, setShowMilestoneForm] = React.useState(false);
  const [milestoneTitle, setMilestoneTitle] = React.useState('');
  const [milestoneGoalId, setMilestoneGoalId] = React.useState('');
  const [milestoneTargetDate, setMilestoneTargetDate] = React.useState('');
  const [editingMilestoneId, setEditingMilestoneId] = React.useState<string | null>(null);
  const [editMilestoneTitle, setEditMilestoneTitle] = React.useState('');
  const [editMilestoneGoalId, setEditMilestoneGoalId] = React.useState('');
  const [editMilestoneTargetDate, setEditMilestoneTargetDate] = React.useState('');

  const handleAddMilestone = (event: React.FormEvent) => {
    event.preventDefault();
    if (!milestoneTitle.trim()) return;
    createMilestone({
      title: milestoneTitle.trim(),
      goalId: milestoneGoalId || null,
      targetDate: milestoneTargetDate || null,
    });
    setMilestoneTitle('');
    setMilestoneGoalId('');
    setMilestoneTargetDate('');
    setShowMilestoneForm(false);
  };

  const relationalMilestones = state.milestones ?? [];

  const [editingGoalId, setEditingGoalId] = React.useState<string | null>(null);
  const [editGoalTitle, setEditGoalTitle] = React.useState('');
  const [editGoalDescription, setEditGoalDescription] = React.useState('');
  const [editGoalTargetDate, setEditGoalTargetDate] = React.useState('');

  const milestones = React.useMemo(
    () =>
      state.entries
        .filter((e) => !e.archivedAt && !e.isDraft && e.type === 'milestone')
        .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime()),
    [state.entries]
  );

  const metrics = React.useMemo(
    () => computeLifeInsights(state.entries, windowMode, new Date(), timeZone),
    [state.entries, windowMode, timeZone]
  );

  const maxDailyCount = Math.max(1, ...metrics.dailyCadence.map((d) => d.count));

  const handleAddGoal = (event: React.FormEvent) => {
    event.preventDefault();
    if (!goalTitle.trim()) return;
    createGoal({
      title: goalTitle.trim(),
      description: goalDescription.trim(),
      targetDate: goalTargetDate || null,
    });
    setGoalTitle('');
    setGoalDescription('');
    setGoalTargetDate('');
    setShowGoalForm(false);
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              01 — Life Insights
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Personal Progress & Grounded Summaries
          </h1>
          <p className="text-sm text-ink-secondary">
            Every metric and reflection summary is derived strictly from your recorded timeline
            entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-line bg-surface p-1">
            {WINDOWS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setWindowMode(item.value)}
                className={cn(
                  'rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                  windowMode === item.value
                    ? 'bg-surface-elevated text-ink ring-1 ring-line'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={openReflectionModal}>
            <BookOpen className="size-3.5" aria-hidden="true" />
            Reflect
          </Button>
        </div>
      </header>

      {/* Real Computed Core Metrics */}
      <section aria-label="Key personal statistics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-surface p-4 space-y-1">
          <p className="text-xs text-ink-muted">Activity completion</p>
          <p className="font-mono text-2xl font-semibold text-ink">
            {metrics.activityCompletionRate !== null ? `${metrics.activityCompletionRate}%` : '—'}
          </p>
          <p className="text-xs text-ink-secondary">
            {metrics.activitiesCompleted} of {metrics.activitiesTotal} activities
          </p>
        </div>

        <div className="rounded-lg border border-line bg-surface p-4 space-y-1">
          <p className="text-xs text-ink-muted">Captured memories</p>
          <p className="font-mono text-2xl font-semibold text-ink">{metrics.memoriesCaptured}</p>
          <p className="text-xs text-ink-secondary">
            Plus {metrics.reflectionsCount} reflection{metrics.reflectionsCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-lg border border-line bg-surface p-4 space-y-1">
          <p className="text-xs text-ink-muted">Milestones logged</p>
          <p className="font-mono text-2xl font-semibold text-ink">{metrics.milestonesCount}</p>
          <p className="text-xs text-ink-secondary">Anchored on your timeline</p>
        </div>

        <div className="rounded-lg border border-line bg-surface p-4 space-y-1">
          <p className="text-xs text-ink-muted">Total recorded entries</p>
          <p className="font-mono text-2xl font-semibold text-ink">{metrics.totalEntries}</p>
          <p className="text-xs text-ink-secondary">In selected window</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 7-Day Activity Pattern */}
        <section className="lg:col-span-7 rounded-xl border border-line bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">7-Day Recording Cadence</h2>
            <span className="font-mono text-[11px] text-ink-muted">Entries per day</span>
          </div>

          <div className="grid grid-cols-7 items-end gap-2 pt-2 h-36">
            {metrics.dailyCadence.map((day) => {
              const heightPct = day.count === 0 ? 6 : Math.max(16, Math.round((day.count / maxDailyCount) * 100));
              return (
                <div key={day.dateKey} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="font-mono text-[10px] text-ink-muted">{day.count}</span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={cn(
                        'w-full rounded-t transition-all',
                        day.count > 0 ? 'bg-accent' : 'bg-surface-muted'
                      )}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-ink-secondary">{day.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Entry Type Breakdown */}
        <section className="lg:col-span-5 rounded-xl border border-line bg-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-ink">Composition by Entry Type</h2>
          <ul className="space-y-2.5">
            {(Object.keys(ENTRY_TYPE_META) as TimelineEntryType[]).map((type) => {
              const count = metrics.typeCounts[type];
              const pct =
                metrics.totalEntries > 0 ? Math.round((count / metrics.totalEntries) * 100) : 0;
              return (
                <li key={type} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-secondary">{ENTRY_TYPE_META[type].label}</span>
                    <span className="font-mono text-ink">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Goal Progress Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <Target className="size-3.5 text-ink-muted" aria-hidden="true" />
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink">
              02 — Goal Progress
            </h2>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setShowGoalForm((v) => !v)}>
            <Plus className="size-3.5" aria-hidden="true" />
            Add goal
          </Button>
        </div>

        {showGoalForm && (
          <form
            onSubmit={handleAddGoal}
            className="rounded-lg border border-line bg-surface p-4 grid gap-3 sm:grid-cols-3"
          >
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="goal-title" required>
                Goal title
              </Label>
              <Input
                id="goal-title"
                placeholder="e.g. Read 24 books this year"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="goal-date">Target date (optional)</Label>
              <Input
                id="goal-date"
                type="date"
                value={goalTargetDate}
                onChange={(e) => setGoalTargetDate(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor="goal-desc">Description (optional)</Label>
              <Input
                id="goal-desc"
                placeholder="How will you measure meaningful progress?"
                value={goalDescription}
                onChange={(e) => setGoalDescription(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowGoalForm(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Save goal
              </Button>
            </div>
          </form>
        )}

        {state.goals.length === 0 ? (
          <p className="rounded-lg border border-line bg-surface px-4 py-5 text-xs text-ink-muted">
            No goals tracked yet. Add a personal goal to monitor progress alongside your milestones.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {state.goals.map((goal) => {
              const isEditing = editingGoalId === goal.id;
              return (
                <article
                  key={goal.id}
                  className="rounded-lg border border-line bg-surface p-4 space-y-3"
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editGoalTitle.trim()) return;
                        updateGoal(goal.id, {
                          title: editGoalTitle.trim(),
                          description: editGoalDescription.trim(),
                          targetDate: editGoalTargetDate || null,
                        });
                        setEditingGoalId(null);
                      }}
                      className="space-y-2.5"
                    >
                      <Input
                        aria-label="Edit goal title"
                        value={editGoalTitle}
                        onChange={(e) => setEditGoalTitle(e.target.value)}
                      />
                      <Input
                        aria-label="Edit goal description"
                        placeholder="Description (optional)"
                        value={editGoalDescription}
                        onChange={(e) => setEditGoalDescription(e.target.value)}
                      />
                      <Input
                        aria-label="Edit target date"
                        type="date"
                        value={editGoalTargetDate}
                        onChange={(e) => setEditGoalTargetDate(e.target.value)}
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingGoalId(null)}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" size="sm">
                          Save
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-medium text-ink">{goal.title}</h3>
                          {goal.description && (
                            <p className="mt-0.5 text-xs text-ink-secondary">{goal.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge variant={goal.status === 'completed' ? 'success' : 'accent'}>
                            {goal.progressPercent}%
                          </Badge>
                          <button
                            type="button"
                            aria-label={`Edit goal ${goal.title}`}
                            onClick={() => {
                              setEditingGoalId(goal.id);
                              setEditGoalTitle(goal.title);
                              setEditGoalDescription(goal.description);
                              setEditGoalTargetDate(goal.targetDate ?? '');
                            }}
                            className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete goal ${goal.title}`}
                            onClick={() => deleteGoal(goal.id)}
                            className="rounded p-1 text-ink-muted hover:bg-status-danger-bg hover:text-status-danger cursor-pointer"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        aria-label={`Progress for ${goal.title}`}
                        value={goal.progressPercent}
                        onChange={(e) =>
                          updateGoalProgress(goal.id, Number.parseInt(e.target.value, 10))
                        }
                        className="w-full accent-[var(--accent-primary)] cursor-pointer"
                      />

                      {goal.targetDate && (
                        <p className="font-mono text-[11px] text-ink-muted">
                          Target date: {goal.targetDate}
                        </p>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Relational Goal Milestones (public.milestones) & Timeline Milestones */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
          <div className="flex items-center gap-2">
            <Flag className="size-3.5 text-ink-muted" aria-hidden="true" />
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink">
              03 — Goal & Personal Milestones ({relationalMilestones.length + milestones.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowMilestoneForm((v) => !v)}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {showMilestoneForm ? 'Cancel' : 'Add goal milestone'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openQuickCapture({ defaultType: 'milestone' })}
            >
              Timeline milestone
            </Button>
          </div>
        </div>

        {showMilestoneForm && (
          <form
            onSubmit={handleAddMilestone}
            className="rounded-lg border border-line bg-surface p-4 grid gap-3 sm:grid-cols-3"
          >
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="milestone-title" required>
                Milestone title
              </Label>
              <Input
                id="milestone-title"
                placeholder="e.g. Complete first 10K benchmark run"
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="milestone-date">Target date (optional)</Label>
              <Input
                id="milestone-date"
                type="date"
                value={milestoneTargetDate}
                onChange={(e) => setMilestoneTargetDate(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="milestone-goal">Link to goal (optional)</Label>
              <Select
                id="milestone-goal"
                value={milestoneGoalId}
                onChange={(e) => setMilestoneGoalId(e.target.value)}
              >
                <option value="">Standalone milestone</option>
                {state.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end justify-end">
              <Button type="submit" size="sm">
                Save milestone
              </Button>
            </div>
          </form>
        )}

        {relationalMilestones.length > 0 && (
          <div className="divide-y divide-line rounded-lg border border-line bg-surface">
            {relationalMilestones.map((ms) => {
              const linkedGoal = ms.goalId
                ? state.goals.find((g) => g.id === ms.goalId) ?? null
                : null;
              const isEditingMs = editingMilestoneId === ms.id;
              return (
                <div key={ms.id} className="px-4 py-3 space-y-2">
                  {isEditingMs ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editMilestoneTitle.trim()) return;
                        updateMilestone(ms.id, {
                          title: editMilestoneTitle.trim(),
                          goalId: editMilestoneGoalId || null,
                          targetDate: editMilestoneTargetDate || null,
                        });
                        setEditingMilestoneId(null);
                      }}
                      className="grid gap-2 sm:grid-cols-3"
                    >
                      <Input
                        value={editMilestoneTitle}
                        onChange={(e) => setEditMilestoneTitle(e.target.value)}
                        className="sm:col-span-2"
                        required
                      />
                      <Input
                        type="date"
                        value={editMilestoneTargetDate}
                        onChange={(e) => setEditMilestoneTargetDate(e.target.value)}
                      />
                      <Select
                        value={editMilestoneGoalId}
                        onChange={(e) => setEditMilestoneGoalId(e.target.value)}
                        className="sm:col-span-2"
                      >
                        <option value="">Standalone milestone</option>
                        {state.goals.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                      </Select>
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingMilestoneId(null)}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" size="sm">
                          Save
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleMilestoneAchieved(ms.id)}
                          aria-label={`Toggle milestone ${ms.title}`}
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer',
                            ms.status === 'achieved'
                              ? 'border-accent bg-accent text-accent-foreground'
                              : 'border-line-strong bg-canvas text-transparent hover:border-accent'
                          )}
                        >
                          <Check className="size-3" aria-hidden="true" />
                        </button>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              'truncate text-sm font-medium text-ink',
                              ms.status === 'achieved' && 'line-through text-ink-muted'
                            )}
                          >
                            {ms.title}
                          </p>
                          <p className="font-mono text-[11px] text-ink-muted">
                            {linkedGoal ? `Goal: ${linkedGoal.title}` : 'Goal milestone'}
                            {ms.targetDate ? ` · Target ${ms.targetDate}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant={ms.status === 'achieved' ? 'success' : 'neutral'}>
                          {ms.status}
                        </Badge>
                        <button
                          type="button"
                          aria-label={`Edit milestone ${ms.title}`}
                          onClick={() => {
                            setEditingMilestoneId(ms.id);
                            setEditMilestoneTitle(ms.title);
                            setEditMilestoneGoalId(ms.goalId ?? '');
                            setEditMilestoneTargetDate(ms.targetDate ?? '');
                          }}
                          className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete milestone ${ms.title}`}
                          onClick={() => deleteMilestone(ms.id)}
                          className="rounded p-1 text-ink-muted hover:bg-status-danger-bg hover:text-status-danger cursor-pointer"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {relationalMilestones.length === 0 && milestones.length === 0 ? (
          <p className="rounded-lg border border-line bg-surface px-4 py-5 text-xs text-ink-muted">
            Add goal-linked checkpoints above or record chronological Milestone entries on your
            timeline.
          </p>
        ) : milestones.length > 0 ? (
          <div className="divide-y divide-line rounded-lg border border-line bg-surface">
            {milestones.map((ms) => (
              <button
                key={ms.id}
                type="button"
                onClick={() => openEntryDetail(ms.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-muted/60 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{ms.title}</p>
                  {ms.content && (
                    <p className="mt-0.5 truncate text-xs text-ink-secondary">{ms.content}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] text-ink-muted">
                    {formatShortDateInTimeZone(ms.startAt, timeZone)}
                  </span>
                  <Badge variant={ms.status === 'completed' ? 'success' : 'neutral'}>
                    {ms.status}
                  </Badge>
                </div>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Grounded Period Summary with Entry Citations */}
      <section
        aria-labelledby="grounded-summary-heading"
        className="rounded-xl border border-line bg-surface p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="grounded-summary-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
          >
            04 — Grounded Timeline Summary
          </h2>
          <Badge variant="neutral">Verified record citations</Badge>
        </div>

        {metrics.citedEntries.length === 0 ? (
          <p className="text-xs text-ink-muted">
            No timeline records exist in this period yet. Summaries never fabricate events or
            assumptions beyond your actual recorded entries.
          </p>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Across the selected period you recorded{' '}
              <span className="font-medium text-ink">{metrics.totalEntries}</span> timeline{' '}
              {metrics.totalEntries === 1 ? 'entry' : 'entries'}, completed{' '}
              <span className="font-medium text-ink">{metrics.activitiesCompleted}</span> of{' '}
              <span className="font-medium text-ink">{metrics.activitiesTotal}</span> scheduled
              activities, and preserved{' '}
              <span className="font-medium text-ink">
                {metrics.memoriesCaptured + metrics.reflectionsCount}
              </span>{' '}
              memories & reflections.
            </p>
            <div className="space-y-1.5 pt-1">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                Referenced timeline records
              </p>
              <ul className="flex flex-wrap gap-2">
                {metrics.citedEntries.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => openEntryDetail(entry.id)}
                      className="rounded-md border border-line bg-canvas px-2.5 py-1 text-xs text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer"
                    >
                      {entry.title}{' '}
                      <span className="font-mono text-[10px] text-ink-muted">
                        ({formatShortDateInTimeZone(entry.startAt, timeZone)})
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>

      {/* Stage N3 Grounded Personal Intelligence Panel */}
      <AiIntelligencePanel />
    </div>
  );
}

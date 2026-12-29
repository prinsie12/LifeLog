'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Database, FileText, Loader2, RefreshCw, Search, Target } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utilities/cn';

type AiTab = 'assistant' | 'summaries' | 'goals';

interface CitationItem {
  sourceId: string;
  sourceType: string;
  title: string;
  date: string;
  excerpt: string;
}

interface AssistantResult {
  answer: string;
  insufficientEvidence: boolean;
  claims: Array<{
    statement: string;
    epistemicLabel: string;
    sourceIds: string[];
  }>;
  citations: CitationItem[];
  missingInformationNote: string | null;
  contradictionNotes: string[];
  model: string | null;
}

interface PeriodSummaryResult {
  periodType: 'weekly' | 'monthly';
  periodStart: string;
  periodEnd: string;
  headline: string;
  overview: string;
  verifiedObservations: Array<{ statement: string; sourceIds: string[] }>;
  interpretations: Array<{ statement: string; sourceIds: string[] }>;
  recurringThemes: string[];
  citations: CitationItem[];
  cached: boolean;
  insufficientData: boolean;
}

interface GoalInsightsResult {
  overview: string;
  goalSnapshots: Array<{
    goalId: string;
    title: string;
    status: string;
    progressPercent: number;
    daysSinceLastUpdate: number;
    isStale: boolean;
  }>;
  activityPatterns: string[];
  proposedNextSteps: Array<{
    actionType: string;
    title: string;
    rationale: string;
    persistedSuggestionId?: string;
  }>;
  citations: CitationItem[];
  insufficientData: boolean;
}

export function AiIntelligencePanel() {
  const { mode, state, openEntryDetail, pushToast } = useWorkspace();
  const aiEnabled = state.settings.aiEnabled;

  const [tab, setTab] = React.useState<AiTab>('assistant');

  // Tab 1: Personal Memory Assistant
  const [question, setQuestion] = React.useState('');
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [assistantError, setAssistantError] = React.useState<string | null>(null);
  const [assistantResult, setAssistantResult] = React.useState<AssistantResult | null>(null);
  const [syncingIndex, setSyncingIndex] = React.useState(false);

  // Tab 2: Weekly / Monthly Summaries
  const [summaryPeriod, setSummaryPeriod] = React.useState<'weekly' | 'monthly'>('weekly');
  const [summaryLoading, setSummaryLoading] = React.useState(false);
  const [summaryError, setSummaryError] = React.useState<string | null>(null);
  const [summaryResult, setSummaryResult] = React.useState<PeriodSummaryResult | null>(null);

  // Tab 3: Goal & Contextual Insights
  const [goalLoading, setGoalLoading] = React.useState(false);
  const [goalError, setGoalError] = React.useState<string | null>(null);
  const [goalResult, setGoalResult] = React.useState<GoalInsightsResult | null>(null);

  const handleSyncIndex = async () => {
    setSyncingIndex(true);
    try {
      const res = await fetch('/api/ai/embeddings/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxEntries: 25 }),
      });
      const data = (await res.json()) as { embedded?: number; skippedUnchanged?: number; error?: string };
      if (!res.ok) {
        pushToast(data.error ?? 'Semantic index sync unavailable.', 'error');
        return;
      }
      pushToast(
        `Semantic index synced (${data.embedded ?? 0} embedded, ${data.skippedUnchanged ?? 0} unchanged).`
      );
    } catch {
      pushToast('Network error syncing semantic index.', 'error');
    } finally {
      setSyncingIndex(false);
    }
  };

  const handleAskAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    setAssistantError(null);
    try {
      const res = await fetch('/api/ai/memory-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          includeArchived,
        }),
      });
      const data = (await res.json()) as AssistantResult & { error?: string };
      if (!res.ok) {
        setAssistantError(data.error ?? 'Memory assistant could not answer.');
        return;
      }
      setAssistantResult(data);
    } catch {
      setAssistantError('Network error while querying memory assistant.');
    } finally {
      setAsking(false);
    }
  };

  const handleGenerateSummary = async (forceRefresh = false) => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await fetch('/api/ai/summaries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodType: summaryPeriod,
          forceRefresh,
        }),
      });
      const data = (await res.json()) as PeriodSummaryResult & { error?: string };
      if (!res.ok) {
        setSummaryError(data.error ?? 'Could not generate period summary.');
        return;
      }
      setSummaryResult(data);
    } catch {
      setSummaryError('Network error while generating summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleGenerateGoalInsights = async (persistSuggestions = false) => {
    setGoalLoading(true);
    setGoalError(null);
    try {
      const res = await fetch('/api/ai/goal-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persistSuggestions }),
      });
      const data = (await res.json()) as GoalInsightsResult & { error?: string };
      if (!res.ok) {
        setGoalError(data.error ?? 'Could not analyze goals.');
        return;
      }
      setGoalResult(data);
      if (persistSuggestions) {
        pushToast('Proposed next steps queued in LIFE PULSE for your approval.');
      }
    } catch {
      setGoalError('Network error while generating goal insights.');
    } finally {
      setGoalLoading(false);
    }
  };

  if (mode !== 'supabase') {
    return (
      <section className="rounded-xl border border-line bg-surface p-5 space-y-2">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink">
          05 — Personal Intelligence
        </h2>
        <p className="text-xs text-ink-muted">
          Sign in with your Supabase account to use server-authorized semantic memory search,
          grounded Q&A, AI summaries, and approval-gated goal suggestions.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="ai-intelligence-heading"
      className="rounded-xl border border-line bg-surface p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="space-y-1">
          <h2
            id="ai-intelligence-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink"
          >
            05 — Personal Intelligence (Grounded AI)
          </h2>
          <p className="text-xs text-ink-secondary">
            Every claim is checked against your retrieved records. AI never fabricates memories or
            modifies data without approval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!aiEnabled ? (
            <Link
              href="/settings"
              className="rounded-md border border-line bg-canvas px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink hover:border-line-strong"
            >
              Enable AI in Settings
            </Link>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={syncingIndex}
              onClick={() => void handleSyncIndex()}
            >
              {syncingIndex ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Database className="size-3.5" aria-hidden="true" />
              )}
              Sync semantic index
            </Button>
          )}
        </div>
      </div>

      {/* Mode Selector */}
      <div className="inline-flex items-center rounded-lg border border-line bg-canvas p-1">
        {(
          [
            { id: 'assistant', label: 'Memory Assistant', Icon: Search },
            { id: 'summaries', label: 'AI Summaries', Icon: FileText },
            { id: 'goals', label: 'Goal Insights', Icon: Target },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              tab === id
                ? 'bg-accent text-accent-foreground'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {!aiEnabled && (
        <div className="rounded-lg border border-line bg-canvas px-4 py-3 text-xs text-ink-secondary">
          AI assistance is currently turned off in your privacy preferences. All timeline, reminder,
          and deterministic analytics features continue working normally.
        </div>
      )}

      {/* TAB 1: Personal Memory Assistant */}
      {tab === 'assistant' && (
        <div className="space-y-4">
          <form onSubmit={handleAskAssistant} className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={!aiEnabled || asking}
                placeholder='Ask your archive: "What did I work on last month?"'
                aria-label="Ask Personal Memory Assistant"
              />
              <Button type="submit" size="sm" disabled={!aiEnabled || asking || !question.trim()}>
                {asking ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                )}
                Ask
              </Button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              Include archived entries in search scope
            </label>
          </form>

          {assistantError && (
            <p className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink-secondary">
              {assistantError}
            </p>
          )}

          {assistantResult && (
            <div className="rounded-lg border border-line bg-canvas p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                  Grounded Response
                </span>
                <Badge variant={assistantResult.insufficientEvidence ? 'warning' : 'success'}>
                  {assistantResult.insufficientEvidence
                    ? 'Insufficient records'
                    : `${assistantResult.citations.length} verified source${assistantResult.citations.length === 1 ? '' : 's'}`}
                </Badge>
              </div>

              <p className="text-sm leading-relaxed text-ink">{assistantResult.answer}</p>

              {assistantResult.missingInformationNote && (
                <p className="text-xs text-ink-muted border-l-2 border-line-strong pl-3">
                  {assistantResult.missingInformationNote}
                </p>
              )}

              {assistantResult.contradictionNotes.length > 0 && (
                <div className="space-y-1">
                  {assistantResult.contradictionNotes.map((note) => (
                    <p key={note} className="font-mono text-[11px] text-ink-secondary">
                      Note: {note}
                    </p>
                  ))}
                </div>
              )}

              {assistantResult.citations.length > 0 && (
                <div className="space-y-1.5 border-t border-line pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Verified Source Records
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {assistantResult.citations.map((cit) => (
                      <button
                        key={cit.sourceId}
                        type="button"
                        onClick={() => {
                          if (cit.sourceType === 'timeline_entry') {
                            openEntryDetail(cit.sourceId);
                          }
                        }}
                        className="rounded border border-line bg-surface px-2.5 py-1 text-xs text-ink hover:border-line-strong cursor-pointer"
                      >
                        {cit.title}{' '}
                        <span className="font-mono text-[10px] text-ink-muted">
                          ({cit.date.slice(0, 10)})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Weekly & Monthly AI Summaries */}
      {tab === 'summaries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-md border border-line bg-canvas p-0.5">
              {(['weekly', 'monthly'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setSummaryPeriod(period)}
                  className={cn(
                    'rounded px-3 py-1 font-mono text-[11px] uppercase cursor-pointer',
                    summaryPeriod === period
                      ? 'bg-accent text-accent-foreground'
                      : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  {period}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!aiEnabled || summaryLoading}
                onClick={() => void handleGenerateSummary(false)}
              >
                {summaryLoading && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Generate {summaryPeriod} summary
              </Button>
              {summaryResult && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!aiEnabled || summaryLoading}
                  onClick={() => void handleGenerateSummary(true)}
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Refresh
                </Button>
              )}
            </div>
          </div>

          {summaryError && (
            <p className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink-secondary">
              {summaryError}
            </p>
          )}

          {summaryResult && (
            <div className="rounded-lg border border-line bg-canvas p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] text-ink-muted">
                  {summaryResult.periodStart} → {summaryResult.periodEnd}
                </p>
                <Badge variant="neutral">
                  {summaryResult.cached ? 'Cached (source unchanged)' : 'Freshly grounded'}
                </Badge>
              </div>
              <h3 className="text-sm font-semibold text-ink">{summaryResult.headline}</h3>
              <p className="text-sm leading-relaxed text-ink-secondary">{summaryResult.overview}</p>

              {summaryResult.verifiedObservations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Verified Observations
                  </p>
                  <ul className="space-y-1 text-xs text-ink list-disc pl-4">
                    {summaryResult.verifiedObservations.map((obs) => (
                      <li key={obs.statement}>{obs.statement}</li>
                    ))}
                  </ul>
                </div>
              )}

              {summaryResult.interpretations.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Interpretations (AI-inferred)
                  </p>
                  <ul className="space-y-1 text-xs text-ink-secondary list-disc pl-4">
                    {summaryResult.interpretations.map((item) => (
                      <li key={item.statement}>{item.statement}</li>
                    ))}
                  </ul>
                </div>
              )}

              {summaryResult.citations.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
                  {summaryResult.citations.map((cit) => (
                    <button
                      key={cit.sourceId}
                      type="button"
                      onClick={() => {
                        if (cit.sourceType === 'timeline_entry') openEntryDetail(cit.sourceId);
                      }}
                      className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-ink hover:border-line-strong cursor-pointer"
                    >
                      {cit.title} ({cit.date.slice(0, 10)})
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Goal & Contextual Insights */}
      {tab === 'goals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!aiEnabled || goalLoading}
              onClick={() => void handleGenerateGoalInsights(false)}
            >
              {goalLoading && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              Analyze recorded goal progress
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!aiEnabled || goalLoading}
              onClick={() => void handleGenerateGoalInsights(true)}
            >
              Generate & queue suggestions for approval
            </Button>
          </div>

          {goalError && (
            <p className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink-secondary">
              {goalError}
            </p>
          )}

          {goalResult && (
            <div className="rounded-lg border border-line bg-canvas p-4 space-y-3">
              <p className="text-sm leading-relaxed text-ink">{goalResult.overview}</p>

              {goalResult.goalSnapshots.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {goalResult.goalSnapshots.map((g) => (
                    <div
                      key={g.goalId}
                      className="flex items-center justify-between rounded border border-line bg-surface px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-ink">{g.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-ink-secondary">{g.progressPercent}%</span>
                        {g.isStale && <Badge variant="warning">Needs update</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {goalResult.proposedNextSteps.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    Optional Next Steps (Approval Required)
                  </p>
                  {goalResult.proposedNextSteps.map((step) => (
                    <div
                      key={`${step.actionType}-${step.title}`}
                      className="rounded border border-line bg-surface p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{step.title}</span>
                        <Badge variant="neutral" className="font-mono text-[10px]">
                          {step.actionType}
                        </Badge>
                      </div>
                      <p className="text-ink-secondary">{step.rationale}</p>
                      {step.persistedSuggestionId && (
                        <Link
                          href="/pulse"
                          className="inline-block font-mono text-[10px] uppercase tracking-wider text-ink underline pt-1"
                        >
                          Review in LIFE PULSE →
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

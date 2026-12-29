import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  formatMemorySourcesForPrompt,
  retrieveGroundedMemoryContext,
  type MemorySourceReference,
} from '@/lib/ai/memory-retrieval';
import { verifyCitationIds } from '@/services/ai/grounding';
import { assertAiAccess, safeRecordAiUsage } from '@/services/ai/guard';
import {
  AiServiceError,
  getConfiguredAiProvider,
  type AiProvider,
} from '@/services/ai/provider';
import { createPendingAiSuggestion } from '@/services/ai/suggestions';
import type { Database } from '@/types/database';

export const goalInsightsRequestSchema = z.object({
  persistSuggestions: z.boolean().optional().default(false),
  staleThresholdDays: z.coerce.number().int().min(3).max(90).optional().default(14),
});

export type GoalInsightsRequest = z.infer<typeof goalInsightsRequestSchema>;

const aiGoalInsightsRawSchema = z.object({
  overview: z.string().trim().min(1).max(900),
  activityPatterns: z.array(z.string().trim().min(1).max(260)).max(6),
  proposedNextSteps: z
    .array(
      z.object({
        actionType: z.enum(['create_reminder', 'create_milestone', 'create_timeline_entry']),
        title: z.string().trim().min(2).max(160),
        rationale: z.string().trim().min(4).max(320),
        goalId: z.string().uuid().nullable(),
        suggestedDateIso: z.string().datetime().nullable(),
        sourceIds: z.array(z.string()).max(6),
      })
    )
    .max(4),
  citedSourceIds: z.array(z.string()).max(20),
});

export interface GoalProgressSnapshot {
  goalId: string;
  title: string;
  status: string;
  progressPercent: number;
  targetDate: string | null;
  milestoneCount: number;
  daysSinceLastUpdate: number;
  isStale: boolean;
}

export interface GoalInsightsResponse {
  overview: string;
  goalSnapshots: GoalProgressSnapshot[];
  staleGoalIds: string[];
  activityPatterns: string[];
  proposedNextSteps: Array<{
    actionType: 'create_reminder' | 'create_milestone' | 'create_timeline_entry';
    title: string;
    rationale: string;
    goalId: string | null;
    suggestedDateIso: string | null;
    sourceIds: string[];
    persistedSuggestionId?: string;
  }>;
  citations: MemorySourceReference[];
  insufficientData: boolean;
  model: string | null;
}

/**
 * SERVICE 6 — Goal & Contextual Insight Assistant.
 * Computes factual goal progress and staleness directly from PostgreSQL records
 * (NEVER fabricates progress stats), then uses AI to surface grounded patterns
 * and optional approval-gated next steps. Never modifies goals automatically.
 */
export async function generateGoalInsights(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: GoalInsightsRequest = { persistSuggestions: false, staleThresholdDays: 14 },
  providerOverride?: AiProvider
): Promise<GoalInsightsResponse> {
  const request = goalInsightsRequestSchema.parse(rawRequest);
  await assertAiAccess(supabase, userId, { operation: 'goal_insights' });

  const [goalsRes, milestonesRes] = await Promise.all([
    supabase
      .from('goals')
      .select('id, title, description, status, progress_percent, target_date, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(12),
    supabase
      .from('milestones')
      .select('id, goal_id, title, achieved_at')
      .eq('user_id', userId)
      .limit(40),
  ]);

  const goals = goalsRes.data ?? [];
  const milestones = milestonesRes.data ?? [];
  const nowMs = Date.now();

  const milestoneCountByGoal = new Map<string, number>();
  for (const m of milestones) {
    if (!m.goal_id) continue;
    milestoneCountByGoal.set(m.goal_id, (milestoneCountByGoal.get(m.goal_id) ?? 0) + 1);
  }

  const goalSnapshots: GoalProgressSnapshot[] = goals.map((g) => {
    const daysSinceLastUpdate = Math.max(
      0,
      Math.floor((nowMs - new Date(g.updated_at).getTime()) / (1000 * 60 * 60 * 24))
    );
    const isStale = g.status === 'active' && daysSinceLastUpdate >= request.staleThresholdDays;
    return {
      goalId: g.id,
      title: g.title,
      status: g.status,
      progressPercent: g.progress_percent,
      targetDate: g.target_date,
      milestoneCount: milestoneCountByGoal.get(g.id) ?? 0,
      daysSinceLastUpdate,
      isStale,
    };
  });

  const staleGoalIds = goalSnapshots.filter((g) => g.isStale).map((g) => g.goalId);

  const retrieved = await retrieveGroundedMemoryContext(supabase, userId, {
    includeArchived: false,
    includeGoals: true,
    includeMilestones: true,
    includeReflections: true,
    includeReminders: true,
    maxEntries: 12,
    maxTotalSources: 22,
    allowRecencyFallback: true,
  });

  if (goals.length === 0 && retrieved.sources.length === 0) {
    return {
      overview:
        'No goals or recent timeline entries are recorded yet. Create a goal or log recent activities to unlock grounded goal insights.',
      goalSnapshots: [],
      staleGoalIds: [],
      activityPatterns: [],
      proposedNextSteps: [],
      citations: [],
      insufficientData: true,
      model: null,
    };
  }

  const provider = providerOverride ?? getConfiguredAiProvider();
  const validGoalIds = new Set(goals.map((g) => g.id));

  try {
    const aiResult = await provider.generateStructured({
      userId,
      operation: 'goal_insights',
      schema: aiGoalInsightsRawSchema,
      maxOutputTokens: 1000,
      temperature: 0.2,
      systemPrompt: [
        'You are LIFELOG Goal & Contextual Insight Assistant.',
        'Analyze ONLY the user’s actual goals, milestones, and recent timeline records.',
        'Strict rules:',
        '1. Never invent progress numbers or claim achievements not in the provided records.',
        '2. Keep proposed next steps practical, optional, and clearly tied to evidence via sourceIds.',
        '3. Only set goalId to an exact goalId present in goalSnapshots, or null.',
        'Return JSON: { overview, activityPatterns, proposedNextSteps: [{ actionType, title, rationale, goalId, suggestedDateIso, sourceIds }], citedSourceIds }.',
      ].join('\n'),
      userPrompt: JSON.stringify({
        goalSnapshots,
        sources: formatMemorySourcesForPrompt(retrieved.sources),
      }),
    });

    await safeRecordAiUsage(supabase, userId, {
      operation: 'goal_insights',
      provider: aiResult.provider,
      model: aiResult.model,
      status: 'succeeded',
      usage: aiResult.usage,
      latencyMs: aiResult.latencyMs,
    });

    const verifiedCitations = verifyCitationIds(
      [
        ...aiResult.data.citedSourceIds,
        ...aiResult.data.proposedNextSteps.flatMap((s) => s.sourceIds),
      ],
      retrieved.sources
    ).verifiedCitations;

    const proposedNextSteps: GoalInsightsResponse['proposedNextSteps'] = [];

    for (const step of aiResult.data.proposedNextSteps) {
      const validStepSources = verifyCitationIds(step.sourceIds, retrieved.sources).validIds;
      const safeGoalId = step.goalId && validGoalIds.has(step.goalId) ? step.goalId : null;

      let persistedSuggestionId: string | undefined;
      if (request.persistSuggestions) {
        const created = await createPendingAiSuggestion(supabase, userId, {
          suggestionType: 'goal_next_step',
          actionType: step.actionType,
          title: step.title,
          rationale: step.rationale,
          suggestedAt: step.suggestedDateIso,
          sourceEntryIds: validStepSources.filter((id) =>
            retrieved.sources.some((s) => s.sourceId === id && s.sourceType === 'timeline_entry')
          ),
          sourceReferences: retrieved.sources
            .filter((s) => validStepSources.includes(s.sourceId))
            .map((s) => ({
              sourceId: s.sourceId,
              sourceType: s.sourceType,
              title: s.title,
              date: s.date,
            })),
          proposedPayload:
            step.actionType === 'create_milestone'
              ? {
                  title: step.title,
                  description: step.rationale,
                  goalId: safeGoalId,
                }
              : step.actionType === 'create_timeline_entry'
                ? {
                    type: 'activity',
                    title: step.title,
                    content: step.rationale,
                    startAt: step.suggestedDateIso ?? new Date().toISOString(),
                  }
                : {
                    title: step.title,
                    description: step.rationale,
                    scheduledAt:
                      step.suggestedDateIso ??
                      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
                  },
        });
        persistedSuggestionId = created.id;
      }

      proposedNextSteps.push({
        actionType: step.actionType,
        title: step.title,
        rationale: step.rationale,
        goalId: safeGoalId,
        suggestedDateIso: step.suggestedDateIso,
        sourceIds: validStepSources,
        ...(persistedSuggestionId ? { persistedSuggestionId } : {}),
      });
    }

    return {
      overview: aiResult.data.overview,
      goalSnapshots,
      staleGoalIds,
      activityPatterns: aiResult.data.activityPatterns,
      proposedNextSteps,
      citations: verifiedCitations,
      insufficientData: false,
      model: aiResult.model,
    };
  } catch (error) {
    await safeRecordAiUsage(supabase, userId, {
      operation: 'goal_insights',
      provider: provider.name,
      model: provider.defaultModel,
      status: 'failed',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      latencyMs: 0,
      errorCode: error instanceof AiServiceError ? error.code : 'AI_PROVIDER_ERROR',
    });
    throw error;
  }
}

import 'server-only';
import { createHash } from 'node:crypto';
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
import type { Database, Json } from '@/types/database';

export const periodSummaryRequestSchema = z.object({
  periodType: z.enum(['weekly', 'monthly']),
  anchorDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Anchor date must be YYYY-MM-DD.')
    .optional(),
  forceRefresh: z.boolean().optional().default(false),
});

export type PeriodSummaryRequest = z.infer<typeof periodSummaryRequestSchema>;

const aiPeriodSummaryRawSchema = z.object({
  headline: z.string().trim().min(1).max(200),
  overview: z.string().trim().min(1).max(1200),
  verifiedObservations: z
    .array(
      z.object({
        statement: z.string().trim().min(1).max(300),
        sourceIds: z.array(z.string()).max(8),
      })
    )
    .max(10),
  interpretations: z
    .array(
      z.object({
        statement: z.string().trim().min(1).max(300),
        sourceIds: z.array(z.string()).max(8),
      })
    )
    .max(6),
  recurringThemes: z.array(z.string().trim().min(1).max(80)).max(6),
  citedSourceIds: z.array(z.string()).max(20),
});

export interface PeriodSummaryResponse {
  periodType: 'weekly' | 'monthly';
  periodStart: string;
  periodEnd: string;
  timezone: string;
  headline: string;
  overview: string;
  verifiedObservations: Array<{
    statement: string;
    sourceIds: string[];
  }>;
  interpretations: Array<{
    statement: string;
    sourceIds: string[];
  }>;
  recurringThemes: string[];
  citations: MemorySourceReference[];
  metrics: {
    entriesRecorded: number;
    completedEntries: number;
    reflectionsRecorded: number;
    pendingReminders: number;
  };
  cached: boolean;
  insufficientData: boolean;
  model: string | null;
}

function formatDateInTimezone(date: Date, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function computePeriodBounds(
  periodType: 'weekly' | 'monthly',
  anchorDateYmd: string
): { periodStart: string; periodEnd: string; startIso: string; endIso: string } {
  const [yStr, mStr, dStr] = anchorDateYmd.split('-');
  const year = Number(yStr);
  const month = Number(mStr) - 1;
  const day = Number(dStr);
  const anchor = new Date(Date.UTC(year, month, day));

  if (periodType === 'weekly') {
    const end = new Date(anchor.getTime());
    const start = new Date(anchor.getTime() - 6 * 24 * 60 * 60 * 1000);
    const periodStart = start.toISOString().slice(0, 10);
    const periodEnd = end.toISOString().slice(0, 10);
    return {
      periodStart,
      periodEnd,
      startIso: `${periodStart}T00:00:00.000Z`,
      endIso: `${periodEnd}T23:59:59.999Z`,
    };
  }

  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 0));
  const periodStart = start.toISOString().slice(0, 10);
  const periodEnd = end.toISOString().slice(0, 10);
  return {
    periodStart,
    periodEnd,
    startIso: `${periodStart}T00:00:00.000Z`,
    endIso: `${periodEnd}T23:59:59.999Z`,
  };
}

function computeSourceFingerprint(sources: MemorySourceReference[]): string {
  const canonical = sources
    .map((s) => `${s.sourceType}:${s.sourceId}:${s.date}:${s.status ?? ''}:${s.title}`)
    .sort()
    .join('|');
  return createHash('sha256').update(canonical || 'empty', 'utf8').digest('hex');
}

/**
 * SERVICE 5 — Weekly & Monthly AI Summaries.
 * Generates timezone-bounded grounded summaries strictly from actual user records,
 * explicitly separating verified observations from interpretations.
 * Uses per-user `public.ai_summary_cache` keyed by `source_fingerprint` so edits or
 * deletions automatically invalidate stale summaries.
 */
export async function generatePeriodSummary(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: PeriodSummaryRequest,
  providerOverride?: AiProvider
): Promise<PeriodSummaryResponse> {
  const request = periodSummaryRequestSchema.parse(rawRequest);
  const access = await assertAiAccess(supabase, userId, {
    operation: request.periodType === 'weekly' ? 'weekly_summary' : 'monthly_summary',
  });

  const anchorDate = request.anchorDate ?? formatDateInTimezone(new Date(), access.timezone);
  const bounds = computePeriodBounds(request.periodType, anchorDate);

  const retrieved = await retrieveGroundedMemoryContext(supabase, userId, {
    startAt: bounds.startIso,
    endAt: bounds.endIso,
    includeArchived: false,
    includeReflections: true,
    includeGoals: true,
    includeMilestones: true,
    includeReminders: true,
    maxEntries: 16,
    maxTotalSources: 24,
    allowRecencyFallback: true,
  });

  const timelineSources = retrieved.sources.filter((s) => s.sourceType === 'timeline_entry');
  const reflectionSources = retrieved.sources.filter((s) => s.sourceType === 'daily_reflection');
  const reminderSources = retrieved.sources.filter((s) => s.sourceType === 'reminder');

  const metrics = {
    entriesRecorded: timelineSources.length,
    completedEntries: timelineSources.filter((s) => s.status === 'completed').length,
    reflectionsRecorded: reflectionSources.length,
    pendingReminders: reminderSources.length,
  };

  if (timelineSources.length === 0 && reflectionSources.length === 0) {
    return {
      periodType: request.periodType,
      periodStart: bounds.periodStart,
      periodEnd: bounds.periodEnd,
      timezone: access.timezone,
      headline: `No recorded activity between ${bounds.periodStart} and ${bounds.periodEnd}`,
      overview:
        'There are no timeline entries or daily reflections recorded in this period yet. LIFELOG will not invent a summary without real records.',
      verifiedObservations: [],
      interpretations: [],
      recurringThemes: [],
      citations: [],
      metrics,
      cached: false,
      insufficientData: true,
      model: null,
    };
  }

  const fingerprint = computeSourceFingerprint(retrieved.sources);

  // Check per-user cache (strictly RLS-scoped and invalidated when source_fingerprint changes)
  if (!request.forceRefresh) {
    const { data: cachedRow } = await supabase
      .from('ai_summary_cache')
      .select('source_fingerprint, payload, model')
      .eq('user_id', userId)
      .eq('period_type', request.periodType)
      .eq('period_start', bounds.periodStart)
      .eq('period_end', bounds.periodEnd)
      .eq('timezone', access.timezone)
      .maybeSingle();

    if (cachedRow && cachedRow.source_fingerprint === fingerprint && cachedRow.payload) {
      const cachedPayload = cachedRow.payload as unknown as PeriodSummaryResponse;
      return {
        ...cachedPayload,
        metrics,
        cached: true,
        model: cachedRow.model,
      };
    }
  }

  const provider = providerOverride ?? getConfiguredAiProvider();
  const opName = request.periodType === 'weekly' ? 'weekly_summary' : 'monthly_summary';

  try {
    const aiResult = await provider.generateStructured({
      userId,
      operation: opName,
      schema: aiPeriodSummaryRawSchema,
      maxOutputTokens: 1200,
      temperature: 0.2,
      systemPrompt: [
        `You are LIFELOG ${request.periodType === 'weekly' ? 'Weekly' : 'Monthly'} Summary Service.`,
        'Generate a concise, grounded personal summary strictly from the provided database records.',
        'Strict rules:',
        '1. Never manufacture a personal narrative or assume events not recorded in the sources.',
        '2. Every item in verifiedObservations MUST cite real sourceId values from the provided records.',
        '3. Keep interpretations clearly separated in the interpretations array.',
        '4. Return JSON: { headline, overview, verifiedObservations: [{ statement, sourceIds }], interpretations: [{ statement, sourceIds }], recurringThemes, citedSourceIds }.',
      ].join('\n'),
      userPrompt: JSON.stringify({
        periodType: request.periodType,
        periodStart: bounds.periodStart,
        periodEnd: bounds.periodEnd,
        timezone: access.timezone,
        metrics,
        sources: formatMemorySourcesForPrompt(retrieved.sources),
      }),
    });

    await safeRecordAiUsage(supabase, userId, {
      operation: opName,
      provider: aiResult.provider,
      model: aiResult.model,
      status: 'succeeded',
      usage: aiResult.usage,
      latencyMs: aiResult.latencyMs,
    });

    // Enforce grounding: drop any observation with zero verified citations
    const verifiedObservations = aiResult.data.verifiedObservations
      .map((obs) => ({
        statement: obs.statement,
        sourceIds: verifyCitationIds(obs.sourceIds, retrieved.sources).validIds,
      }))
      .filter((obs) => obs.sourceIds.length > 0);

    const interpretations = aiResult.data.interpretations.map((item) => ({
      statement: item.statement,
      sourceIds: verifyCitationIds(item.sourceIds, retrieved.sources).validIds,
    }));

    const allCitedIds = [
      ...aiResult.data.citedSourceIds,
      ...verifiedObservations.flatMap((o) => o.sourceIds),
      ...interpretations.flatMap((i) => i.sourceIds),
    ];
    const verifiedCitations = verifyCitationIds(allCitedIds, retrieved.sources).verifiedCitations;

    const summaryResponse: PeriodSummaryResponse = {
      periodType: request.periodType,
      periodStart: bounds.periodStart,
      periodEnd: bounds.periodEnd,
      timezone: access.timezone,
      headline: aiResult.data.headline,
      overview: aiResult.data.overview,
      verifiedObservations,
      interpretations,
      recurringThemes: aiResult.data.recurringThemes,
      citations: verifiedCitations,
      metrics,
      cached: false,
      insufficientData: false,
      model: aiResult.model,
    };

    // Persist per-user cache with source_fingerprint
    await supabase.from('ai_summary_cache').upsert(
      {
        user_id: userId,
        period_type: request.periodType,
        period_start: bounds.periodStart,
        period_end: bounds.periodEnd,
        timezone: access.timezone,
        source_fingerprint: fingerprint,
        payload: summaryResponse as unknown as NonNullable<Json>,
        model: aiResult.model,
      },
      { onConflict: 'user_id,period_type,period_start,period_end,timezone' }
    );

    return summaryResponse;
  } catch (error) {
    await safeRecordAiUsage(supabase, userId, {
      operation: opName,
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

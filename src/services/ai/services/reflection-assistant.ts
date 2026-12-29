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
import type { Database } from '@/types/database';

export const reflectionAssistRequestSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD.'),
  draftHighlight: z.string().max(1000).optional(),
  draftChallenge: z.string().max(1000).optional(),
  draftGratitude: z.string().max(1000).optional(),
  draftNotes: z.string().max(2000).optional(),
});

export type ReflectionAssistRequest = z.infer<typeof reflectionAssistRequestSchema>;

const aiReflectionRawSchema = z.object({
  summary: z.string().trim().min(1).max(700),
  themes: z.array(z.string().trim().min(1).max(80)).max(6),
  progressRecognized: z.array(z.string().trim().min(1).max(240)).max(5),
  recordedChallenges: z.array(z.string().trim().min(1).max(240)).max(5),
  suggestedQuestions: z.array(z.string().trim().min(1).max(220)).min(1).max(4),
  goalConnections: z
    .array(
      z.object({
        goalTitle: z.string().trim().min(1).max(160),
        connectionNote: z.string().trim().min(1).max(240),
        sourceIds: z.array(z.string()).max(6),
      })
    )
    .max(5),
  citedSourceIds: z.array(z.string()).max(16),
});

export interface ReflectionAssistResponse {
  date: string;
  summary: string;
  themes: string[];
  progressRecognized: string[];
  recordedChallenges: string[];
  suggestedQuestions: string[];
  goalConnections: Array<{
    goalTitle: string;
    connectionNote: string;
    sourceIds: string[];
  }>;
  citations: MemorySourceReference[];
  insufficientDailyRecords: boolean;
  model: string | null;
}

/**
 * SERVICE 4 — Daily Reflection Assistant.
 * Helps users reflect on actual daily timeline entries, recorded drafts, and active goals.
 * Strictly non-judgmental, never fabricates emotional states, never provides psychological
 * or medical diagnoses, and never overwrites the user's reflection.
 */
export async function assistDailyReflection(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: ReflectionAssistRequest,
  providerOverride?: AiProvider
): Promise<ReflectionAssistResponse> {
  const request = reflectionAssistRequestSchema.parse(rawRequest);
  await assertAiAccess(supabase, userId, { operation: 'reflection_assist' });

  const provider = providerOverride ?? getConfiguredAiProvider();

  const dayStart = `${request.date}T00:00:00.000Z`;
  const dayEnd = `${request.date}T23:59:59.999Z`;

  const retrieved = await retrieveGroundedMemoryContext(supabase, userId, {
    startAt: dayStart,
    endAt: dayEnd,
    includeArchived: false,
    includeReflections: true,
    includeGoals: true,
    maxEntries: 12,
    maxTotalSources: 18,
    allowRecencyFallback: true,
  });

  const hasDraftInput = Boolean(
    request.draftHighlight?.trim() ||
      request.draftChallenge?.trim() ||
      request.draftGratitude?.trim() ||
      request.draftNotes?.trim()
  );

  if (retrieved.sources.length === 0 && !hasDraftInput) {
    return {
      date: request.date,
      summary: `No timeline entries or reflection notes have been recorded yet for ${request.date}.`,
      themes: [],
      progressRecognized: [],
      recordedChallenges: [],
      suggestedQuestions: [
        'What is one meaningful moment from today that you want to remember later?',
        'Did anything take more energy or focus than expected today?',
        'What is one small step that would make tomorrow feel clearer?',
      ],
      goalConnections: [],
      citations: [],
      insufficientDailyRecords: true,
      model: null,
    };
  }

  try {
    const aiResult = await provider.generateStructured({
      userId,
      operation: 'reflection_assist',
      schema: aiReflectionRawSchema,
      maxOutputTokens: 900,
      temperature: 0.25,
      systemPrompt: [
        'You are LIFELOG Daily Reflection Assistant.',
        'Support thoughtful, grounded personal reflection using ONLY the user records and draft notes provided.',
        'Strict guardrails:',
        '1. Never invent events, emotions, or challenges not present in the provided text.',
        '2. Never provide psychological, psychiatric, or medical diagnoses or judgmental evaluations.',
        '3. Keep tone calm, respectful, neutral, and practical.',
        '4. Cite exact sourceId values from the provided records in citedSourceIds and goalConnections[].sourceIds.',
        'Return JSON matching: { summary, themes, progressRecognized, recordedChallenges, suggestedQuestions, goalConnections, citedSourceIds }.',
      ].join('\n'),
      userPrompt: JSON.stringify({
        reflectionDate: request.date,
        userDraftNotes: {
          highlight: request.draftHighlight?.trim() || null,
          challenge: request.draftChallenge?.trim() || null,
          gratitude: request.draftGratitude?.trim() || null,
          notes: request.draftNotes?.trim() || null,
        },
        recordedSources: formatMemorySourcesForPrompt(retrieved.sources),
      }),
    });

    await safeRecordAiUsage(supabase, userId, {
      operation: 'reflection_assist',
      provider: aiResult.provider,
      model: aiResult.model,
      status: 'succeeded',
      usage: aiResult.usage,
      latencyMs: aiResult.latencyMs,
    });

    const verifiedTop = verifyCitationIds(aiResult.data.citedSourceIds, retrieved.sources);
    const goalConnections = aiResult.data.goalConnections.map((conn) => ({
      goalTitle: conn.goalTitle,
      connectionNote: conn.connectionNote,
      sourceIds: verifyCitationIds(conn.sourceIds, retrieved.sources).validIds,
    }));

    return {
      date: request.date,
      summary: aiResult.data.summary,
      themes: aiResult.data.themes,
      progressRecognized: aiResult.data.progressRecognized,
      recordedChallenges: aiResult.data.recordedChallenges,
      suggestedQuestions: aiResult.data.suggestedQuestions,
      goalConnections,
      citations: verifiedTop.verifiedCitations,
      insufficientDailyRecords: retrieved.sources.length === 0,
      model: aiResult.model,
    };
  } catch (error) {
    await safeRecordAiUsage(supabase, userId, {
      operation: 'reflection_assist',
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

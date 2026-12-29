import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  formatMemorySourcesForPrompt,
  retrieveGroundedMemoryContext,
  type MemorySourceReference,
} from '@/lib/ai/memory-retrieval';
import { verifyGroundedResponse } from '@/services/ai/grounding';
import { assertAiAccess, safeRecordAiUsage } from '@/services/ai/guard';
import {
  AiServiceError,
  getConfiguredAiProvider,
  type AiProvider,
} from '@/services/ai/provider';
import type { Database } from '@/types/database';

export const memoryAssistantRequestSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a question about your memories.').max(600),
  startAt: z.string().datetime().nullable().optional(),
  endAt: z.string().datetime().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
  includeArchived: z.boolean().optional().default(false),
});

export type MemoryAssistantRequest = z.infer<typeof memoryAssistantRequestSchema>;

const aiMemoryAnswerRawSchema = z.object({
  answer: z.string().trim().min(1).max(2000),
  claims: z
    .array(
      z.object({
        statement: z.string().trim().min(1).max(400),
        epistemicLabel: z.enum([
          'verified_record',
          'reasonable_interpretation',
          'uncertain_inference',
          'missing_information',
        ]),
        sourceIds: z.array(z.string()).max(10),
      })
    )
    .max(12),
  citedSourceIds: z.array(z.string()).max(16),
  missingInformationNote: z.string().trim().max(400).nullable(),
});

export interface MemoryAssistantResponse {
  question: string;
  answer: string;
  insufficientEvidence: boolean;
  claims: Array<{
    statement: string;
    epistemicLabel:
      | 'verified_record'
      | 'reasonable_interpretation'
      | 'uncertain_inference'
      | 'missing_information';
    sourceIds: string[];
    downgradedFromVerified: boolean;
  }>;
  citations: MemorySourceReference[];
  missingInformationNote: string | null;
  contradictionNotes: string[];
  groundingAudit: {
    retrievedSourceCount: number;
    verifiedCitationCount: number;
    droppedHallucinatedSourceIds: string[];
    downgradedClaimCount: number;
    usedSemanticSearch: boolean;
    usedFullTextSearch: boolean;
  };
  model: string | null;
}

/**
 * SERVICE 2 — Personal Memory Assistant.
 * Answers personal history questions strictly grounded in user-owned retrieved records.
 * Never fabricates dates, events, goals, or experiences when retrieval returns no evidence.
 */
export async function askPersonalMemoryAssistant(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: MemoryAssistantRequest,
  providerOverride?: AiProvider
): Promise<MemoryAssistantResponse> {
  const request = memoryAssistantRequestSchema.parse(rawRequest);
  await assertAiAccess(supabase, userId, { operation: 'memory_assistant' });

  const provider = providerOverride ?? getConfiguredAiProvider();

  const retrieved = await retrieveGroundedMemoryContext(supabase, userId, {
    query: request.question,
    provider,
    startAt: request.startAt ?? null,
    endAt: request.endAt ?? null,
    tags: request.tags ?? null,
    includeArchived: request.includeArchived,
    includeReflections: true,
    includeGoals: true,
    includeMilestones: true,
    maxEntries: 12,
    maxTotalSources: 18,
    allowRecencyFallback: Boolean(request.startAt || request.endAt),
  });

  // Grounding safeguard: if zero records matched, refuse to invent history without spending LLM tokens
  if (retrieved.sources.length === 0) {
    return {
      question: request.question,
      answer:
        'I could not find any recorded entries, reflections, goals, or milestones in your LIFELOG matching this question.',
      insufficientEvidence: true,
      claims: [
        {
          statement: 'No matching personal records were found for this query and filter scope.',
          epistemicLabel: 'missing_information',
          sourceIds: [],
          downgradedFromVerified: false,
        },
      ],
      citations: [],
      missingInformationNote:
        'Try broadening the date range, enabling archived records, or capturing entries about this topic.',
      contradictionNotes: [],
      groundingAudit: {
        retrievedSourceCount: 0,
        verifiedCitationCount: 0,
        droppedHallucinatedSourceIds: [],
        downgradedClaimCount: 0,
        usedSemanticSearch: retrieved.usedSemanticSearch,
        usedFullTextSearch: retrieved.usedFullTextSearch,
      },
      model: null,
    };
  }

  try {
    const aiResult = await provider.generateStructured({
      userId,
      operation: 'memory_assistant',
      schema: aiMemoryAnswerRawSchema,
      maxOutputTokens: 1100,
      temperature: 0.15,
      systemPrompt: [
        'You are LIFELOG Personal Memory Assistant.',
        'Answer ONLY from the provided personal records. Never fabricate dates, people, events, goals, or memories.',
        'Every factual claim labeled "verified_record" MUST include exact sourceId values copied from the provided records.',
        'If the records do not answer the question completely, explicitly state what is missing using missingInformationNote and label claims appropriately ("verified_record", "reasonable_interpretation", "uncertain_inference", "missing_information").',
        'Return JSON: { answer, claims: [{ statement, epistemicLabel, sourceIds }], citedSourceIds, missingInformationNote }.',
      ].join('\n'),
      userPrompt: `Question: ${request.question}\n\nRetrieved Personal Records:\n${formatMemorySourcesForPrompt(retrieved.sources)}`,
    });

    await safeRecordAiUsage(supabase, userId, {
      operation: 'memory_assistant',
      provider: aiResult.provider,
      model: aiResult.model,
      status: 'succeeded',
      usage: aiResult.usage,
      latencyMs: aiResult.latencyMs,
    });

    const grounding = verifyGroundedResponse(
      aiResult.data.claims,
      aiResult.data.citedSourceIds,
      retrieved.sources
    );

    const safeAnswer = grounding.insufficientEvidence
      ? 'Your retrieved LIFELOG records do not contain enough verified evidence to establish a definitive answer to this question.'
      : aiResult.data.answer;

    return {
      question: request.question,
      answer: safeAnswer,
      insufficientEvidence: grounding.insufficientEvidence,
      claims: grounding.verifiedClaims,
      citations: grounding.verifiedCitations,
      missingInformationNote:
        aiResult.data.missingInformationNote ??
        (grounding.insufficientEvidence
          ? 'No cited records verified the claim in your personal timeline.'
          : null),
      contradictionNotes: grounding.contradictionNotes,
      groundingAudit: {
        retrievedSourceCount: retrieved.sources.length,
        verifiedCitationCount: grounding.verifiedCitations.length,
        droppedHallucinatedSourceIds: grounding.droppedHallucinatedSourceIds,
        downgradedClaimCount: grounding.downgradedClaimCount,
        usedSemanticSearch: retrieved.usedSemanticSearch,
        usedFullTextSearch: retrieved.usedFullTextSearch,
      },
      model: aiResult.model,
    };
  } catch (error) {
    await safeRecordAiUsage(supabase, userId, {
      operation: 'memory_assistant',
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

import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  parseCaptureDeterministically,
  type DeterministicCaptureResult,
} from '@/lib/capture/deterministic-parser';
import { assertAiAccess, safeRecordAiUsage } from '@/services/ai/guard';
import {
  getOptionalAiProvider,
  type AiProvider,
} from '@/services/ai/provider';
import type { Database } from '@/types/database';

export const captureParseRequestSchema = z.object({
  input: z.string().trim().min(1, 'Capture input is required.').max(1500),
  referenceNowIso: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  useAi: z.boolean().optional().default(true),
});

export type CaptureParseRequest = z.infer<typeof captureParseRequestSchema>;

const aiCaptureRefinementSchema = z.object({
  intent: z.enum(['reminder', 'activity', 'event', 'memory', 'goal', 'reflection', 'milestone']),
  title: z.string().trim().min(1).max(140),
  scheduledAtIso: z.string().datetime().nullable(),
  isAmbiguousDate: z.boolean(),
  clarificationQuestion: z.string().trim().max(240).nullable(),
  suggestedTags: z.array(z.string().trim().min(1).max(40)).max(6),
  shouldCreateReminder: z.boolean(),
});

export const captureParseResponseSchema = z.object({
  originalInput: z.string(),
  intent: z.enum(['reminder', 'activity', 'event', 'memory', 'goal', 'reflection', 'milestone']),
  title: z.string(),
  content: z.string(),
  scheduledAt: z.string().nullable(),
  hasExplicitDate: z.boolean(),
  hasExplicitTime: z.boolean(),
  isAmbiguousDate: z.boolean(),
  ambiguityReason: z.string().nullable(),
  clarificationQuestion: z.string().nullable(),
  suggestedTags: z.array(z.string()),
  shouldCreateReminder: z.boolean(),
  confidence: z.enum(['high', 'medium', 'low']),
  parserSource: z.enum(['deterministic', 'hybrid_ai']),
  requiresConfirmation: z.literal(true),
});

export type CaptureParseResponse = z.infer<typeof captureParseResponseSchema>;

function toResponse(
  base: DeterministicCaptureResult,
  overrides?: Partial<CaptureParseResponse>
): CaptureParseResponse {
  return {
    originalInput: base.originalInput,
    intent: overrides?.intent ?? base.intent,
    title: overrides?.title ?? base.title,
    content: base.originalInput, // Always preserve raw user input verbatim
    scheduledAt: overrides?.scheduledAt !== undefined ? overrides.scheduledAt : base.scheduledAt,
    hasExplicitDate: overrides?.hasExplicitDate ?? base.hasExplicitDate,
    hasExplicitTime: overrides?.hasExplicitTime ?? base.hasExplicitTime,
    isAmbiguousDate: overrides?.isAmbiguousDate ?? base.isAmbiguousDate,
    ambiguityReason:
      overrides?.ambiguityReason !== undefined ? overrides.ambiguityReason : base.ambiguityReason,
    clarificationQuestion:
      overrides?.clarificationQuestion !== undefined
        ? overrides.clarificationQuestion
        : base.isAmbiguousDate
          ? 'Which exact date and time would you like to schedule this for?'
          : null,
    suggestedTags: overrides?.suggestedTags ?? base.suggestedTags,
    shouldCreateReminder: overrides?.shouldCreateReminder ?? base.shouldCreateReminder,
    confidence: overrides?.confidence ?? base.confidence,
    parserSource: overrides?.parserSource ?? 'deterministic',
    requiresConfirmation: true,
  };
}

/**
 * SERVICE 1 — Intelligent Capture Parser.
 * Always runs deterministic parsing first. Only invokes the AI provider when
 * `useAi` is requested, the deterministic parse is ambiguous or low-confidence,
 * `user_settings.ai_enabled` is true, and a provider is configured.
 * Never executes mutations automatically and always preserves original user input.
 */
export async function parseIntelligentCapture(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawRequest: CaptureParseRequest,
  providerOverride?: AiProvider | null
): Promise<CaptureParseResponse> {
  const request = captureParseRequestSchema.parse(rawRequest);
  const referenceDate = request.referenceNowIso ? new Date(request.referenceNowIso) : new Date();
  const deterministic = parseCaptureDeterministically(request.input, referenceDate);

  // If deterministic parse is already high-confidence and unambiguous, or AI not requested,
  // avoid unnecessary AI latency & token cost.
  const shouldAttemptAi =
    request.useAi && (deterministic.isAmbiguousDate || deterministic.confidence !== 'high');

  if (!shouldAttemptAi) {
    return toResponse(deterministic);
  }

  // Enforce consent & quota strictly on the server; if AI is disabled or unconfigured,
  // gracefully fall back to deterministic parse instead of losing user input!
  let timezone = request.timezone ?? 'UTC';
  try {
    const access = await assertAiAccess(supabase, userId, { operation: 'capture_parse' });
    timezone = request.timezone ?? access.timezone;
  } catch {
    return toResponse(deterministic);
  }

  const provider =
    providerOverride !== undefined ? providerOverride : getOptionalAiProvider();
  if (!provider) {
    return toResponse(deterministic);
  }

  try {
    const result = await provider.generateStructured({
      userId,
      operation: 'capture_parse',
      schema: aiCaptureRefinementSchema,
      maxOutputTokens: 350,
      temperature: 0.1,
      systemPrompt: [
        'You are LIFELOG Intelligent Capture Parser.',
        'Convert a short personal capture into structured metadata.',
        'Rules:',
        '1. Never invent facts not stated in the input.',
        '2. If the date/time is ambiguous (e.g. "soon", "sometime next week"), set isAmbiguousDate=true, scheduledAtIso=null, and provide a concise clarificationQuestion.',
        '3. Return JSON matching: { intent, title, scheduledAtIso, isAmbiguousDate, clarificationQuestion, suggestedTags, shouldCreateReminder }.',
      ].join('\n'),
      userPrompt: JSON.stringify({
        rawInput: request.input,
        referenceNowIso: referenceDate.toISOString(),
        userTimezone: timezone,
        deterministicCandidate: {
          intent: deterministic.intent,
          title: deterministic.title,
          scheduledAt: deterministic.scheduledAt,
          isAmbiguousDate: deterministic.isAmbiguousDate,
          suggestedTags: deterministic.suggestedTags,
        },
      }),
    });

    await safeRecordAiUsage(supabase, userId, {
      operation: 'capture_parse',
      provider: result.provider,
      model: result.model,
      status: 'succeeded',
      usage: result.usage,
      latencyMs: result.latencyMs,
    });

    const mergedTags = Array.from(
      new Set([
        ...deterministic.suggestedTags,
        ...result.data.suggestedTags.map((t) => t.replace(/^#+/, '').toLowerCase()),
      ])
    ).slice(0, 6);

    return toResponse(deterministic, {
      intent: result.data.intent,
      title: result.data.title || deterministic.title,
      scheduledAt: result.data.isAmbiguousDate
        ? null
        : (result.data.scheduledAtIso ?? deterministic.scheduledAt),
      hasExplicitDate: Boolean(
        !result.data.isAmbiguousDate && (result.data.scheduledAtIso ?? deterministic.scheduledAt)
      ),
      isAmbiguousDate: result.data.isAmbiguousDate,
      clarificationQuestion: result.data.clarificationQuestion,
      suggestedTags: mergedTags,
      shouldCreateReminder: result.data.shouldCreateReminder,
      confidence: result.data.isAmbiguousDate ? 'medium' : 'high',
      parserSource: 'hybrid_ai',
    });
  } catch (error) {
    await safeRecordAiUsage(supabase, userId, {
      operation: 'capture_parse',
      provider: provider.name,
      model: provider.defaultModel,
      status: 'failed',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      latencyMs: 0,
      errorCode: error instanceof Error ? error.name : 'AI_PROVIDER_ERROR',
    });
    // Safe fallback: never lose user capture on AI error
    return toResponse(deterministic);
  }
}

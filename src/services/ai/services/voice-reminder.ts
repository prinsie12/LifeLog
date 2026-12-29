import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { parseCaptureDeterministically } from '@/lib/capture/deterministic-parser';
import { assertAiAccess, safeRecordAiUsage } from '@/services/ai/guard';
import {
  AiServiceError,
  getConfiguredAiProvider,
  type AiProvider,
} from '@/services/ai/provider';
import type { Database } from '@/types/database';

export const ALLOWED_VOICE_MIME_TYPES = new Set([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/aac',
]);

// ~6 MB raw audio -> ~8.2M base64 chars
export const MAX_VOICE_BASE64_LENGTH = 8_400_000;

export const voiceReminderRequestSchema = z.object({
  audioBase64: z
    .string()
    .trim()
    .min(64, 'Voice recording is too short. Please record a clear reminder.')
    .max(MAX_VOICE_BASE64_LENGTH, 'Voice recording exceeds the 6 MB limit (keep under 60 seconds).'),
  mimeType: z
    .string()
    .trim()
    .min(5)
    .max(120)
    .refine((raw) => {
      const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
      return ALLOWED_VOICE_MIME_TYPES.has(base);
    }, 'Unsupported audio format. Use M4A, MP4, MP3, WAV, WebM, or OGG.'),
  timezone: z.string().trim().min(1).max(100).optional(),
  translationMode: z
    .enum(['keep_original', 'translate_english'])
    .optional()
    .default('keep_original'),
  nowIso: z.string().datetime().optional(),
});

export type VoiceReminderRequest = z.infer<typeof voiceReminderRequestSchema>;

const aiVoiceExtractionSchema = z.object({
  originalTranscript: z.string().trim().min(1).max(1500),
  detectedLanguage: z.string().trim().min(1).max(60).default('unknown'),
  translatedText: z.string().trim().max(1500).nullable().optional().default(null),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(600).optional().default(''),
  scheduledAtIso: z.string().datetime().nullable().optional().default(null),
  recurrence: z.enum(['none', 'daily', 'weekly', 'monthly', 'custom']).optional().default('none'),
  customIntervalDays: z.number().int().min(1).max(365).nullable().optional().default(null),
  isAmbiguousDate: z.boolean().optional().default(false),
  clarificationQuestion: z.string().trim().max(240).nullable().optional().default(null),
});

export const voiceReminderResponseSchema = z.object({
  originalTranscript: z.string(),
  detectedLanguage: z.string(),
  translatedText: z.string().nullable(),
  translationMode: z.enum(['keep_original', 'translate_english']),
  title: z.string(),
  description: z.string(),
  scheduledAt: z.string().nullable(),
  recurrence: z.enum(['none', 'daily', 'weekly', 'monthly', 'custom']),
  customIntervalDays: z.number().int().min(1).max(365).nullable(),
  isAmbiguousDate: z.boolean(),
  clarificationQuestion: z.string().nullable(),
  provider: z.string(),
  model: z.string(),
  requiresConfirmation: z.literal(true),
});

export type VoiceReminderResponse = z.infer<typeof voiceReminderResponseSchema>;

export async function transcribeVoiceReminder(
  supabase: SupabaseClient<Database>,
  userId: string,
  request: VoiceReminderRequest,
  providerOverride?: AiProvider
): Promise<VoiceReminderResponse> {
  const access = await assertAiAccess(supabase, userId, {
    operation: 'voice_reminder',
    requiresAudioConsent: true,
  });

  const provider = providerOverride ?? getConfiguredAiProvider();
  if (!provider.transcribeAudioStructured) {
    throw new AiServiceError(
      'AI_UNAVAILABLE',
      'Configured AI provider does not support voice reminder transcription.'
    );
  }

  const cleanMime = request.mimeType.split(';')[0]?.trim().toLowerCase() || 'audio/mp4';
  const timeZone = request.timezone?.trim() || access.timezone || 'UTC';
  const referenceNowIso = request.nowIso ?? new Date().toISOString();
  const translateToEnglish = request.translationMode === 'translate_english';

  const systemPrompt = [
    'You are LIFELOG Voice Reminder Extractor.',
    'Transcribe the spoken reminder accurately in its original spoken language (including English, Tagalog/Filipino, Taglish, or any other language).',
    translateToEnglish
      ? 'Also translate the full spoken reminder clearly into natural English in translatedText, and write the reminder title and description in natural English.'
      : 'Keep title and description in the same language the user spoke, and set translatedText to null unless the speaker explicitly requested translation.',
    'Extract a concise actionable reminder title (without prefixes like "Remind me to" or "Paalala na"), optional helpful description/notes, exact UTC ISO scheduledAtIso interpreted in the user timezone relative to referenceNowIso, and recurrence ("none", "daily", "weekly", "monthly", or "custom" with customIntervalDays).',
    'Never invent events or dates not spoken. If no date or time was spoken or the timing is ambiguous, set scheduledAtIso to null, isAmbiguousDate to true, and provide a brief clarificationQuestion.',
    'Return ONLY JSON matching keys: originalTranscript, detectedLanguage, translatedText, title, description, scheduledAtIso, recurrence, customIntervalDays, isAmbiguousDate, clarificationQuestion.',
  ].join(' ');

  const userPrompt = JSON.stringify({
    referenceNowIso,
    userTimeZone: timeZone,
    translationMode: request.translationMode,
  });

  try {
    const result = await provider.transcribeAudioStructured({
      userId,
      operation: 'voice_reminder',
      audioBase64: request.audioBase64,
      mimeType: cleanMime,
      systemPrompt,
      userPrompt,
      schema: aiVoiceExtractionSchema,
      translateToEnglish,
      maxOutputTokens: 900,
      temperature: 0.1,
    });

    await safeRecordAiUsage(supabase, userId, {
      operation: 'voice_reminder',
      provider: result.provider,
      model: result.model,
      status: 'succeeded',
      usage: result.usage,
      latencyMs: result.latencyMs,
    });

    const data = result.data;
    let resolvedScheduledAt = data.scheduledAtIso ?? null;
    let isAmbiguousDate = data.isAmbiguousDate;
    let clarificationQuestion = data.clarificationQuestion ?? null;

    // Deterministic date safeguard if the model returned null on a clear phrase
    if (!resolvedScheduledAt) {
      const parseTarget = data.translatedText || data.originalTranscript;
      const fallback = parseCaptureDeterministically(parseTarget, new Date(referenceNowIso));
      if (fallback.scheduledAt) {
        resolvedScheduledAt = fallback.scheduledAt;
        isAmbiguousDate = fallback.isAmbiguousDate;
        if (!fallback.isAmbiguousDate) {
          clarificationQuestion = null;
        }
      }
    }

    const descriptionParts: string[] = [];
    if (data.description.trim()) {
      descriptionParts.push(data.description.trim());
    } else if (
      data.originalTranscript.trim().toLowerCase() !== data.title.trim().toLowerCase()
    ) {
      descriptionParts.push(data.originalTranscript.trim());
    }

    return voiceReminderResponseSchema.parse({
      originalTranscript: data.originalTranscript,
      detectedLanguage: data.detectedLanguage,
      translatedText: data.translatedText ?? null,
      translationMode: request.translationMode,
      title: data.title,
      description: descriptionParts.join('\n'),
      scheduledAt: resolvedScheduledAt,
      recurrence: data.recurrence,
      customIntervalDays: data.recurrence === 'custom' ? (data.customIntervalDays ?? 2) : null,
      isAmbiguousDate,
      clarificationQuestion,
      provider: result.provider,
      model: result.model,
      requiresConfirmation: true,
    });
  } catch (error) {
    const code = error instanceof AiServiceError ? error.code : 'AI_PROVIDER_ERROR';
    await safeRecordAiUsage(supabase, userId, {
      operation: 'voice_reminder',
      provider: provider.name,
      model: provider.defaultModel,
      status: 'failed',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      latencyMs: 0,
      errorCode: code,
    });
    throw error;
  }
}

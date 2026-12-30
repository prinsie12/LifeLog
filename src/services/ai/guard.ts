import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv } from '@/lib/env.server';
import { getSystemSettings } from '@/services/admin/system-settings';
import { AiServiceError, type AiOperation, type AiTokenUsage } from '@/services/ai/provider';
import type { Database } from '@/types/database';

export interface AiAccessContext {
  userId: string;
  aiEnabled: boolean;
  audioTranscriptionConsent: boolean;
  timezone: string;
  dailyLimit: number;
  usedToday: number;
}

export interface AssertAiAccessOptions {
  operation: AiOperation;
  requiresAudioConsent?: boolean;
  bypassQuotaCheck?: boolean;
  dailyLimitOverride?: number;
}

const DEFAULT_DAILY_AI_LIMIT = 120;

/**
 * Enforces server-side AI privacy consent (`user_settings.ai_enabled`,
 * `audio_transcription_consent`) and bounded per-user 24-hour request quotas.
 * Never trusts client flags; always reads via the authenticated user's RLS session.
 */
export async function assertAiAccess(
  supabase: SupabaseClient<Database>,
  userId: string,
  options: AssertAiAccessOptions
): Promise<AiAccessContext> {
  const env = getServerEnv();
  const sysSettings = await getSystemSettings();

  if (!sysSettings.aiGlobalEnabled) {
    throw new AiServiceError(
      'AI_DISABLED',
      'AI intelligence is temporarily paused by the platform administrator. Core LIFELOG features remain fully available.',
      { httpStatus: 503, retryable: false }
    );
  }

  if (options.operation === 'voice_reminder' && !sysSettings.voiceRemindersEnabled) {
    throw new AiServiceError(
      'AI_DISABLED',
      'Voice-to-Reminder transcription is temporarily paused by the platform administrator.',
      { httpStatus: 503, retryable: false }
    );
  }

  const dailyLimit =
    options.dailyLimitOverride ??
    sysSettings.aiDailyLimitDefault ??
    env.AI_DAILY_REQUEST_LIMIT ??
    DEFAULT_DAILY_AI_LIMIT;

  const [settingsRes, profileRes] = await Promise.all([
    supabase
      .from('user_settings')
      .select('ai_enabled, audio_transcription_consent')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('timezone')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (settingsRes.error) {
    throw new AiServiceError(
      'AI_PROVIDER_ERROR',
      'Could not verify user AI privacy settings.',
      { httpStatus: 500, retryable: false }
    );
  }

  const aiEnabled = settingsRes.data?.ai_enabled === true;
  const audioTranscriptionConsent = settingsRes.data?.audio_transcription_consent === true;
  const timezone = profileRes.data?.timezone || 'UTC';

  if (!aiEnabled) {
    await safeRecordAiUsage(supabase, userId, {
      operation: options.operation,
      provider: 'guard',
      model: 'none',
      status: 'blocked',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      latencyMs: 0,
      errorCode: 'AI_DISABLED',
    });
    throw new AiServiceError(
      'AI_DISABLED',
      'AI intelligence is disabled in your Settings. Enable AI assistance to use this feature.'
    );
  }

  if (options.requiresAudioConsent && !audioTranscriptionConsent) {
    await safeRecordAiUsage(supabase, userId, {
      operation: options.operation,
      provider: 'guard',
      model: 'none',
      status: 'blocked',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      latencyMs: 0,
      errorCode: 'AI_CONSENT_REQUIRED',
    });
    throw new AiServiceError(
      'AI_CONSENT_REQUIRED',
      'Audio transcription consent is required before AI can process voice recordings.'
    );
  }

  let usedToday = 0;
  if (!options.bypassQuotaCheck) {
    const windowStartIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error: countError } = await supabase
      .from('ai_usage_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'succeeded')
      .gte('created_at', windowStartIso);

    if (!countError && typeof count === 'number') {
      usedToday = count;
    }

    if (usedToday >= dailyLimit) {
      await safeRecordAiUsage(supabase, userId, {
        operation: options.operation,
        provider: 'guard',
        model: 'none',
        status: 'blocked',
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        latencyMs: 0,
        errorCode: 'AI_RATE_LIMITED',
      });
      throw new AiServiceError(
        'AI_RATE_LIMITED',
        `Daily AI request limit (${dailyLimit}) reached. Core LIFELOG features remain available.`
      );
    }
  }

  return {
    userId,
    aiEnabled,
    audioTranscriptionConsent,
    timezone,
    dailyLimit,
    usedToday,
  };
}

export interface RecordAiUsageInput {
  operation: AiOperation | string;
  provider: string;
  model: string;
  status: 'succeeded' | 'failed' | 'blocked';
  usage: AiTokenUsage;
  latencyMs: number;
  errorCode?: string | null;
}

/**
 * Persists strictly metadata-only usage telemetry (operation, provider, model, token counts,
 * latency, and error code). NEVER accepts or logs private user text, prompts, or responses.
 */
export async function safeRecordAiUsage(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: RecordAiUsageInput
): Promise<void> {
  try {
    await supabase.from('ai_usage_logs').insert({
      user_id: userId,
      operation: input.operation.slice(0, 80),
      provider: input.provider.slice(0, 40),
      model: input.model.slice(0, 120),
      status: input.status,
      prompt_tokens: Math.max(0, Math.round(input.usage.promptTokens)),
      completion_tokens: Math.max(0, Math.round(input.usage.completionTokens)),
      total_tokens: Math.max(0, Math.round(input.usage.totalTokens)),
      latency_ms: Math.max(0, Math.round(input.latencyMs)),
      error_code: input.errorCode ? input.errorCode.slice(0, 80) : null,
    });
  } catch {
    // Telemetry failure must never interrupt an authorized user flow or leak private context.
  }
}

export function serializeAiError(error: unknown): {
  status: number;
  body: { error: string; code: string; retryable: boolean };
} {
  if (error instanceof AiServiceError) {
    return {
      status: error.httpStatus,
      body: {
        error: error.message,
        code: error.code,
        retryable: error.retryable,
      },
    };
  }

  return {
    status: 500,
    body: {
      error: 'An unexpected server error occurred while processing the AI request.',
      code: 'AI_INTERNAL_ERROR',
      retryable: false,
    },
  };
}

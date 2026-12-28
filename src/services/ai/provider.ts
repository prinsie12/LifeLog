import 'server-only';
import type { z } from 'zod';
import { getServerEnv, type SupportedAiProvider } from '@/lib/env.server';

export interface AiStructuredGenerationInput<TSchema extends z.ZodType> {
  userId: string;
  operation:
    | 'memory_search'
    | 'memory_summary'
    | 'contextual_reminder'
    | 'weekly_reflection'
    | 'related_memory'
    | 'structured_capture';
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  maxOutputTokens?: number;
}

export interface AiStructuredGenerationResult<TData> {
  data: TData;
  provider: SupportedAiProvider;
  model: string;
}

/**
 * Replaceable server-side AI provider contract.
 * Concrete provider adapters (OpenAI / Anthropic / Google) will be wired in Phase 6.
 * Core LIFELOG functionality never depends on an active AI provider.
 */
export interface AiProvider {
  readonly name: SupportedAiProvider;
  generateStructured<TSchema extends z.ZodType>(
    input: AiStructuredGenerationInput<TSchema>
  ): Promise<AiStructuredGenerationResult<z.infer<TSchema>>>;
}

export class AiServiceError extends Error {
  readonly code: 'AI_DISABLED' | 'AI_NOT_CONFIGURED' | 'AI_INVALID_OUTPUT' | 'AI_PROVIDER_ERROR';

  constructor(
    code: 'AI_DISABLED' | 'AI_NOT_CONFIGURED' | 'AI_INVALID_OUTPUT' | 'AI_PROVIDER_ERROR',
    message: string
  ) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
  }
}

export function isAiProviderConfigured(
  source: Record<string, string | undefined> = process.env
): boolean {
  const env = getServerEnv(source);
  return Boolean(env.AI_PROVIDER && env.AI_API_KEY);
}

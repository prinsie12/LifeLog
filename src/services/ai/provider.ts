import 'server-only';
import type { z } from 'zod';
import { getServerEnv, type SupportedAiProvider } from '@/lib/env.server';

export type AiOperation =
  | 'capture_parse'
  | 'voice_reminder'
  | 'memory_search'
  | 'memory_assistant'
  | 'related_memory'
  | 'reflection_assist'
  | 'weekly_summary'
  | 'monthly_summary'
  | 'goal_insights'
  | 'embedding'
  | 'memory_summary'
  | 'contextual_reminder'
  | 'weekly_reflection'
  | 'structured_capture';

export interface AiTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AiStructuredGenerationInput<TSchema extends z.ZodType> {
  userId: string;
  operation: AiOperation;
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  maxOutputTokens?: number;
  temperature?: number;
  modelOverride?: string;
}

export interface AiStructuredGenerationResult<TData> {
  data: TData;
  provider: SupportedAiProvider;
  model: string;
  usage: AiTokenUsage;
  latencyMs: number;
}

export interface AiEmbeddingResult {
  vectors: number[][];
  provider: SupportedAiProvider;
  model: string;
  dimensions: number;
  usage: AiTokenUsage;
  latencyMs: number;
}

export type AiErrorCode =
  | 'AI_DISABLED'
  | 'AI_CONSENT_REQUIRED'
  | 'AI_NOT_CONFIGURED'
  | 'AI_INVALID_OUTPUT'
  | 'AI_PROVIDER_ERROR'
  | 'AI_RATE_LIMITED'
  | 'AI_TIMEOUT'
  | 'AI_UNAVAILABLE'
  | 'AI_EMBEDDING_UNSUPPORTED';

export class AiServiceError extends Error {
  readonly code: AiErrorCode;
  readonly retryable: boolean;
  readonly httpStatus: number;

  constructor(
    code: AiErrorCode,
    message: string,
    options?: { retryable?: boolean; httpStatus?: number }
  ) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
    this.retryable = options?.retryable ?? (code === 'AI_RATE_LIMITED' || code === 'AI_TIMEOUT' || code === 'AI_UNAVAILABLE');
    this.httpStatus = options?.httpStatus ?? defaultHttpStatusForCode(code);
  }
}

function defaultHttpStatusForCode(code: AiErrorCode): number {
  switch (code) {
    case 'AI_DISABLED':
    case 'AI_CONSENT_REQUIRED':
      return 403;
    case 'AI_NOT_CONFIGURED':
    case 'AI_UNAVAILABLE':
    case 'AI_EMBEDDING_UNSUPPORTED':
      return 503;
    case 'AI_RATE_LIMITED':
      return 429;
    case 'AI_TIMEOUT':
      return 504;
    case 'AI_INVALID_OUTPUT':
      return 502;
    case 'AI_PROVIDER_ERROR':
    default:
      return 502;
  }
}

export interface AiAudioStructuredInput<TSchema extends z.ZodType> {
  userId: string;
  operation: AiOperation;
  audioBase64: string;
  mimeType: string;
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  translateToEnglish?: boolean;
  maxOutputTokens?: number;
  temperature?: number;
  modelOverride?: string;
}

export interface AiProvider {
  readonly name: SupportedAiProvider;
  readonly defaultModel: string;
  readonly embeddingModel: string | null;
  readonly embeddingDimensions: number;
  generateStructured<TSchema extends z.ZodType>(
    input: AiStructuredGenerationInput<TSchema>
  ): Promise<AiStructuredGenerationResult<z.infer<TSchema>>>;
  transcribeAudioStructured?<TSchema extends z.ZodType>(
    input: AiAudioStructuredInput<TSchema>
  ): Promise<AiStructuredGenerationResult<z.infer<TSchema>>>;
  embedTexts(texts: string[]): Promise<AiEmbeddingResult>;
}

export type AiFetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpAiProviderConfig {
  provider: SupportedAiProvider;
  apiKey: string;
  model: string;
  embeddingModel?: string | null;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: AiFetchLike;
}

export const EMBEDDING_VECTOR_DIMENSIONS = 1536;

export function getDefaultChatModel(provider: SupportedAiProvider): string {
  switch (provider) {
    case 'google':
      return 'gemini-2.5-flash';
    case 'openai':
      return 'gpt-4o-mini';
    case 'anthropic':
      return 'claude-3-5-haiku-latest';
  }
}

export function getDefaultEmbeddingModel(provider: SupportedAiProvider): string | null {
  switch (provider) {
    case 'google':
      return 'gemini-embedding-001';
    case 'openai':
      return 'text-embedding-3-small';
    case 'anthropic':
      return null;
  }
}

export function isAiProviderConfigured(
  source: Record<string, string | undefined> = process.env
): boolean {
  const env = getServerEnv(source);
  return Boolean(env.AI_PROVIDER && env.AI_API_KEY);
}

/**
 * Extracts clean JSON from a provider response that may include markdown code fences.
 */
export function extractJsonPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new AiServiceError('AI_INVALID_OUTPUT', 'AI provider returned an empty response.');
  }

  let candidate = trimmed;
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced?.[1]) {
    candidate = fenced[1].trim();
  } else {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      candidate = trimmed.slice(firstBrace, lastBrace + 1);
    }
  }

  try {
    return JSON.parse(candidate);
  } catch {
    throw new AiServiceError(
      'AI_INVALID_OUTPUT',
      'AI provider response could not be parsed as valid JSON.'
    );
  }
}

function normalizeUsage(
  promptTokens?: number | null,
  completionTokens?: number | null,
  totalTokens?: number | null
): AiTokenUsage {
  const p = Math.max(0, Math.round(Number(promptTokens) || 0));
  const c = Math.max(0, Math.round(Number(completionTokens) || 0));
  const t = Math.max(p + c, Math.round(Number(totalTokens) || 0));
  return { promptTokens: p, completionTokens: c, totalTokens: t };
}

function classifyHttpError(status: number, provider: SupportedAiProvider): AiServiceError {
  if (status === 429) {
    return new AiServiceError(
      'AI_RATE_LIMITED',
      `AI provider (${provider}) rate-limited the request. Please try again shortly.`,
      { retryable: true, httpStatus: 429 }
    );
  }
  if (status === 401 || status === 403) {
    return new AiServiceError(
      'AI_PROVIDER_ERROR',
      `AI provider (${provider}) rejected the server credentials.`,
      { retryable: false, httpStatus: 502 }
    );
  }
  if (status === 503 || status === 502 || status === 504 || status >= 500) {
    return new AiServiceError(
      'AI_UNAVAILABLE',
      `AI provider (${provider}) is temporarily unavailable.`,
      { retryable: true, httpStatus: 503 }
    );
  }
  return new AiServiceError(
    'AI_PROVIDER_ERROR',
    `AI provider (${provider}) returned HTTP ${status}.`,
    { retryable: false, httpStatus: 502 }
  );
}

async function fetchWithTimeoutAndRetry(
  fetchImpl: AiFetchLike,
  url: string,
  init: RequestInit,
  provider: SupportedAiProvider,
  timeoutMs: number,
  maxRetries: number
): Promise<Response> {
  let lastError: AiServiceError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (response.ok) {
        return response;
      }

      const classified = classifyHttpError(response.status, provider);
      lastError = classified;

      if (!classified.retryable || attempt >= maxRetries) {
        throw classified;
      }
    } catch (error) {
      clearTimeout(timer);

      if (error instanceof AiServiceError) {
        lastError = error;
        if (!error.retryable || attempt >= maxRetries) {
          throw error;
        }
      } else if (error instanceof Error && error.name === 'AbortError') {
        lastError = new AiServiceError(
          'AI_TIMEOUT',
          `AI provider (${provider}) request timed out after ${timeoutMs}ms.`,
          { retryable: true, httpStatus: 504 }
        );
        if (attempt >= maxRetries) {
          throw lastError;
        }
      } else {
        lastError = new AiServiceError(
          'AI_UNAVAILABLE',
          `AI provider (${provider}) network error occurred.`,
          { retryable: true, httpStatus: 503 }
        );
        if (attempt >= maxRetries) {
          throw lastError;
        }
      }
    }

    // Bounded exponential backoff (150ms, 450ms) with light jitter
    const delayMs = Math.min(1500, 150 * Math.pow(3, attempt)) + Math.floor(Math.random() * 50);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  throw (
    lastError ??
    new AiServiceError('AI_PROVIDER_ERROR', `AI provider (${provider}) request failed.`)
  );
}

function normalizeEmbeddingVector(values: number[], targetDim: number): number[] {
  if (!Array.isArray(values) || values.length === 0) {
    throw new AiServiceError('AI_INVALID_OUTPUT', 'Embedding provider returned an empty vector.');
  }

  if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
    throw new AiServiceError(
      'AI_INVALID_OUTPUT',
      'Embedding provider returned non-numeric vector coordinates.'
    );
  }

  if (values.length === targetDim) {
    return values;
  }

  // Deterministically normalize dimension mismatch only if smaller (zero-pad) or truncate + L2 normalize
  const resized = new Array<number>(targetDim).fill(0);
  const copyLen = Math.min(values.length, targetDim);
  for (let i = 0; i < copyLen; i += 1) {
    resized[i] = values[i] ?? 0;
  }
  const norm = Math.sqrt(resized.reduce((acc, v) => acc + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < targetDim; i += 1) {
      resized[i] = (resized[i] ?? 0) / norm;
    }
  }
  return resized;
}

class HttpAiProvider implements AiProvider {
  readonly name: SupportedAiProvider;
  readonly defaultModel: string;
  readonly embeddingModel: string | null;
  readonly embeddingDimensions = EMBEDDING_VECTOR_DIMENSIONS;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: AiFetchLike;

  constructor(config: HttpAiProviderConfig) {
    this.name = config.provider;
    this.apiKey = config.apiKey;
    this.defaultModel = config.model;
    this.embeddingModel =
      config.embeddingModel !== undefined
        ? config.embeddingModel
        : getDefaultEmbeddingModel(config.provider);
    this.timeoutMs = config.timeoutMs ?? 25_000;
    this.maxRetries = config.maxRetries ?? 1;
    this.fetchImpl = config.fetchImpl ?? ((url, init) => fetch(url, init));
  }

  async generateStructured<TSchema extends z.ZodType>(
    input: AiStructuredGenerationInput<TSchema>
  ): Promise<AiStructuredGenerationResult<z.infer<TSchema>>> {
    const model = input.modelOverride?.trim() || this.defaultModel;
    const maxOutputTokens = Math.min(Math.max(input.maxOutputTokens ?? 1200, 128), 4096);
    const temperature = input.temperature ?? 0.2;
    const startedAt = Date.now();

    let rawText = '';
    let usage: AiTokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

    if (this.name === 'google') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: `${input.systemPrompt}\n\nRespond ONLY with valid JSON.` }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: input.userPrompt }],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature,
              maxOutputTokens,
            },
          }),
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const payload = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          totalTokenCount?: number;
        };
      };

      rawText = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      usage = normalizeUsage(
        payload.usageMetadata?.promptTokenCount,
        payload.usageMetadata?.candidatesTokenCount,
        payload.usageMetadata?.totalTokenCount
      );
    } else if (this.name === 'openai') {
      const response = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxOutputTokens,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `${input.systemPrompt}\n\nRespond ONLY with valid JSON.`,
              },
              {
                role: 'user',
                content: input.userPrompt,
              },
            ],
          }),
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      rawText = payload.choices?.[0]?.message?.content ?? '';
      usage = normalizeUsage(
        payload.usage?.prompt_tokens,
        payload.usage?.completion_tokens,
        payload.usage?.total_tokens
      );
    } else {
      // anthropic
      const response = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        'https://api.anthropic.com/v1/messages',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model,
            max_tokens: maxOutputTokens,
            temperature,
            system: `${input.systemPrompt}\n\nRespond ONLY with a valid JSON object matching the requested schema.`,
            messages: [
              {
                role: 'user',
                content: input.userPrompt,
              },
            ],
          }),
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const payload = (await response.json()) as {
        content?: Array<{ type?: string; text?: string }>;
        usage?: {
          input_tokens?: number;
          output_tokens?: number;
        };
      };

      rawText =
        payload.content
          ?.filter((item) => item.type === 'text')
          .map((item) => item.text ?? '')
          .join('') ?? '';
      usage = normalizeUsage(payload.usage?.input_tokens, payload.usage?.output_tokens);
    }

    const parsedJson = extractJsonPayload(rawText);
    const validated = input.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiServiceError(
        'AI_INVALID_OUTPUT',
        `AI provider response failed schema validation (${validated.error.issues
          .slice(0, 3)
          .map((i) => i.path.join('.') || 'root')
          .join(', ')}).`
      );
    }

    return {
      data: validated.data,
      provider: this.name,
      model,
      usage,
      latencyMs: Math.max(0, Date.now() - startedAt),
    };
  }

  async transcribeAudioStructured<TSchema extends z.ZodType>(
    input: AiAudioStructuredInput<TSchema>
  ): Promise<AiStructuredGenerationResult<z.infer<TSchema>>> {
    const model = input.modelOverride?.trim() || this.defaultModel;
    const maxOutputTokens = Math.min(Math.max(input.maxOutputTokens ?? 1000, 128), 2048);
    const temperature = input.temperature ?? 0.1;
    const startedAt = Date.now();
    const cleanMime = input.mimeType.split(';')[0]?.trim().toLowerCase() || 'audio/mp4';

    if (this.name === 'google') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: `${input.systemPrompt}\n\nRespond ONLY with valid JSON.` }],
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType: cleanMime,
                      data: input.audioBase64,
                    },
                  },
                  { text: input.userPrompt },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature,
              maxOutputTokens,
            },
          }),
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const payload = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          totalTokenCount?: number;
        };
      };

      const rawText =
        payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      const usage = normalizeUsage(
        payload.usageMetadata?.promptTokenCount,
        payload.usageMetadata?.candidatesTokenCount,
        payload.usageMetadata?.totalTokenCount
      );

      const parsedJson = extractJsonPayload(rawText);
      const validated = input.schema.safeParse(parsedJson);
      if (!validated.success) {
        throw new AiServiceError(
          'AI_INVALID_OUTPUT',
          `Voice reminder extraction failed schema validation (${validated.error.issues
            .slice(0, 3)
            .map((i) => i.path.join('.') || 'root')
            .join(', ')}).`
        );
      }

      return {
        data: validated.data,
        provider: this.name,
        model,
        usage,
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    }

    if (this.name === 'openai') {
      const audioBytes = Buffer.from(input.audioBase64, 'base64');
      const ext = cleanMime.includes('wav')
        ? 'wav'
        : cleanMime.includes('webm')
          ? 'webm'
          : cleanMime.includes('ogg')
            ? 'ogg'
            : cleanMime.includes('mpeg') || cleanMime.includes('mp3')
              ? 'mp3'
              : 'm4a';

      const form = new FormData();
      form.append('file', new Blob([audioBytes], { type: cleanMime }), `voice-reminder.${ext}`);
      form.append('model', 'whisper-1');

      const whisperUrl = input.translateToEnglish
        ? 'https://api.openai.com/v1/audio/translations'
        : 'https://api.openai.com/v1/audio/transcriptions';

      const whisperRes = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        whisperUrl,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: form,
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const whisperJson = (await whisperRes.json()) as { text?: string };
      const transcript = (whisperJson.text ?? '').trim();
      if (!transcript) {
        throw new AiServiceError(
          'AI_INVALID_OUTPUT',
          'Could not detect clear speech in the voice recording. Please try speaking closer to the microphone.'
        );
      }

      const structured = await this.generateStructured({
        userId: input.userId,
        operation: input.operation,
        systemPrompt: input.systemPrompt,
        userPrompt: `${input.userPrompt}\n\nTranscribed voice text:\n${JSON.stringify(transcript)}`,
        schema: input.schema,
        maxOutputTokens,
        temperature,
        modelOverride: model,
      });

      return {
        ...structured,
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    }

    throw new AiServiceError(
      'AI_UNAVAILABLE',
      `Voice-to-Reminder transcription requires AI_PROVIDER=google (Gemini) or AI_PROVIDER=openai (Whisper). Current provider "${this.name}" does not support direct audio input.`
    );
  }

  async embedTexts(texts: string[]): Promise<AiEmbeddingResult> {
    if (texts.length === 0) {
      return {
        vectors: [],
        provider: this.name,
        model: this.embeddingModel ?? 'none',
        dimensions: this.embeddingDimensions,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        latencyMs: 0,
      };
    }

    if (!this.embeddingModel) {
      throw new AiServiceError(
        'AI_EMBEDDING_UNSUPPORTED',
        `Provider ${this.name} does not expose a native embedding endpoint.`
      );
    }

    const startedAt = Date.now();

    if (this.name === 'google') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.embeddingModel)}:batchEmbedContents`;
      const response = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          body: JSON.stringify({
            requests: texts.map((text) => ({
              model: `models/${this.embeddingModel}`,
              content: { parts: [{ text }] },
              outputDimensionality: this.embeddingDimensions,
            })),
          }),
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const payload = (await response.json()) as {
        embeddings?: Array<{ values?: number[] }>;
      };

      const embeddings = payload.embeddings ?? [];
      if (embeddings.length !== texts.length) {
        throw new AiServiceError(
          'AI_INVALID_OUTPUT',
          'Embedding provider returned an unexpected number of vectors.'
        );
      }

      const vectors = embeddings.map((item) =>
        normalizeEmbeddingVector(item.values ?? [], this.embeddingDimensions)
      );

      const approxTokens = texts.reduce((acc, text) => acc + Math.ceil(text.length / 4), 0);

      return {
        vectors,
        provider: this.name,
        model: this.embeddingModel,
        dimensions: this.embeddingDimensions,
        usage: normalizeUsage(approxTokens, 0, approxTokens),
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    }

    if (this.name === 'openai') {
      const response = await fetchWithTimeoutAndRetry(
        this.fetchImpl,
        'https://api.openai.com/v1/embeddings',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model: this.embeddingModel,
            input: texts,
            dimensions: this.embeddingDimensions,
          }),
        },
        this.name,
        this.timeoutMs,
        this.maxRetries
      );

      const payload = (await response.json()) as {
        data?: Array<{ index?: number; embedding?: number[] }>;
        usage?: { prompt_tokens?: number; total_tokens?: number };
      };

      const rows = (payload.data ?? []).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      if (rows.length !== texts.length) {
        throw new AiServiceError(
          'AI_INVALID_OUTPUT',
          'Embedding provider returned an unexpected number of vectors.'
        );
      }

      const vectors = rows.map((row) =>
        normalizeEmbeddingVector(row.embedding ?? [], this.embeddingDimensions)
      );

      return {
        vectors,
        provider: this.name,
        model: this.embeddingModel,
        dimensions: this.embeddingDimensions,
        usage: normalizeUsage(payload.usage?.prompt_tokens, 0, payload.usage?.total_tokens),
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    }

    throw new AiServiceError(
      'AI_EMBEDDING_UNSUPPORTED',
      `Provider ${this.name} does not expose a native embedding endpoint.`
    );
  }
}

export function createAiProvider(config: HttpAiProviderConfig): AiProvider {
  return new HttpAiProvider(config);
}

/**
 * Resolves the configured server-side AI provider from environment variables.
 * Throws typed `AI_NOT_CONFIGURED` when credentials are absent so core LIFELOG
 * functionality continues safely without fabricating AI responses.
 */
export function getConfiguredAiProvider(
  source: Record<string, string | undefined> = process.env,
  fetchImpl?: AiFetchLike
): AiProvider {
  const env = getServerEnv(source);
  if (!env.AI_PROVIDER || !env.AI_API_KEY) {
    throw new AiServiceError(
      'AI_NOT_CONFIGURED',
      'AI intelligence is not configured on this server. Set AI_PROVIDER and AI_API_KEY server-side.'
    );
  }

  const model = env.AI_MODEL ?? env.AI_MODEL_DEFAULT ?? getDefaultChatModel(env.AI_PROVIDER);
  const embeddingModel = env.AI_EMBEDDING_MODEL ?? getDefaultEmbeddingModel(env.AI_PROVIDER);

  return createAiProvider({
    provider: env.AI_PROVIDER,
    apiKey: env.AI_API_KEY,
    model,
    embeddingModel,
    timeoutMs: env.AI_REQUEST_TIMEOUT_MS ?? 25_000,
    fetchImpl,
  });
}

export function getOptionalAiProvider(
  source: Record<string, string | undefined> = process.env,
  fetchImpl?: AiFetchLike
): AiProvider | null {
  if (!isAiProviderConfigured(source)) {
    return null;
  }
  return getConfiguredAiProvider(source, fetchImpl);
}

import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  AiServiceError,
  createAiProvider,
  EMBEDDING_VECTOR_DIMENSIONS,
  extractJsonPayload,
  getConfiguredAiProvider,
} from '@/services/ai/provider';

const sampleSchema = z.object({
  summary: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

describe('Stage N3 Server-Side AI Provider Abstraction', () => {
  it('throws AI_NOT_CONFIGURED when server credentials are missing', () => {
    expect(() => getConfiguredAiProvider({})).toThrowError(AiServiceError);
    try {
      getConfiguredAiProvider({});
    } catch (error) {
      expect(error).toBeInstanceOf(AiServiceError);
      expect((error as AiServiceError).code).toBe('AI_NOT_CONFIGURED');
      expect((error as AiServiceError).httpStatus).toBe(503);
    }
  });

  it('extracts valid JSON from plain and markdown-fenced outputs', () => {
    expect(extractJsonPayload('{"summary":"ok","confidence":0.9}')).toEqual({
      summary: 'ok',
      confidence: 0.9,
    });
    expect(extractJsonPayload('```json\n{"summary":"fenced","confidence":0.8}\n```')).toEqual({
      summary: 'fenced',
      confidence: 0.8,
    });
    expect(() => extractJsonPayload('not json at all')).toThrowError(AiServiceError);
  });

  it('parses structured JSON and token usage from Google Gemini responses', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '{"summary":"Grounded summary","confidence":0.95}' }],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 120,
            candidatesTokenCount: 35,
            totalTokenCount: 155,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const provider = createAiProvider({
      provider: 'google',
      apiKey: 'test-key-never-logged',
      model: 'gemini-2.5-flash',
      fetchImpl: fetchMock,
    });

    const result = await provider.generateStructured({
      userId: 'user-1',
      operation: 'memory_assistant',
      systemPrompt: 'System',
      userPrompt: 'User',
      schema: sampleSchema,
    });

    expect(result.data).toEqual({ summary: 'Grounded summary', confidence: 0.95 });
    expect(result.provider).toBe('google');
    expect(result.model).toBe('gemini-2.5-flash');
    expect(result.usage).toEqual({ promptTokens: 120, completionTokens: 35, totalTokens: 155 });
  });

  it('parses structured JSON from OpenAI and Anthropic providers', async () => {
    const openaiFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"summary":"OpenAI ok","confidence":0.88}' } }],
          usage: { prompt_tokens: 90, completion_tokens: 20, total_tokens: 110 },
        }),
        { status: 200 }
      )
    );

    const openai = createAiProvider({
      provider: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      fetchImpl: openaiFetch,
    });

    const openaiRes = await openai.generateStructured({
      userId: 'u1',
      operation: 'capture_parse',
      systemPrompt: 'Sys',
      userPrompt: 'Usr',
      schema: sampleSchema,
    });
    expect(openaiRes.data.summary).toBe('OpenAI ok');
    expect(openaiRes.usage.totalTokens).toBe(110);

    const anthropicFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: '{"summary":"Anthropic ok","confidence":0.91}' }],
          usage: { input_tokens: 75, output_tokens: 18 },
        }),
        { status: 200 }
      )
    );

    const anthropic = createAiProvider({
      provider: 'anthropic',
      apiKey: 'ant-test',
      model: 'claude-3-5-haiku-latest',
      fetchImpl: anthropicFetch,
    });

    const antRes = await anthropic.generateStructured({
      userId: 'u1',
      operation: 'reflection_assist',
      systemPrompt: 'Sys',
      userPrompt: 'Usr',
      schema: sampleSchema,
    });
    expect(antRes.data.summary).toBe('Anthropic ok');
    expect(antRes.usage.totalTokens).toBe(93);
  });

  it('rejects malformed schema output with AI_INVALID_OUTPUT', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"summary":"","confidence":5}' } }],
        }),
        { status: 200 }
      )
    );

    const provider = createAiProvider({
      provider: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      fetchImpl: fetchMock,
    });

    await expect(
      provider.generateStructured({
        userId: 'u1',
        operation: 'memory_assistant',
        systemPrompt: 'Sys',
        userPrompt: 'Usr',
        schema: sampleSchema,
      })
    ).rejects.toMatchObject({ code: 'AI_INVALID_OUTPUT', httpStatus: 502 });
  });

  it('retries transient HTTP 429 rate limits and recovers on subsequent success', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"summary":"Recovered","confidence":0.8}' } }],
          }),
          { status: 200 }
        )
      );

    const provider = createAiProvider({
      provider: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      maxRetries: 1,
      fetchImpl: fetchMock,
    });

    const result = await provider.generateStructured({
      userId: 'u1',
      operation: 'memory_assistant',
      systemPrompt: 'Sys',
      userPrompt: 'Usr',
      schema: sampleSchema,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.data.summary).toBe('Recovered');
  });

  it('normalizes HTTP 503 unavailability and AbortError timeouts cleanly', async () => {
    const unavailableFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('down', { status: 503 }));

    const unavailableProvider = createAiProvider({
      provider: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      maxRetries: 0,
      fetchImpl: unavailableFetch,
    });

    await expect(
      unavailableProvider.generateStructured({
        userId: 'u1',
        operation: 'memory_assistant',
        systemPrompt: 'Sys',
        userPrompt: 'Usr',
        schema: sampleSchema,
      })
    ).rejects.toMatchObject({ code: 'AI_UNAVAILABLE', httpStatus: 503 });

    const abortError = new Error('aborted');
    abortError.name = 'AbortError';
    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(abortError);

    const timeoutProvider = createAiProvider({
      provider: 'google',
      apiKey: 'test-key',
      model: 'gemini-2.5-flash',
      maxRetries: 0,
      timeoutMs: 1000,
      fetchImpl: timeoutFetch,
    });

    await expect(
      timeoutProvider.generateStructured({
        userId: 'u1',
        operation: 'memory_assistant',
        systemPrompt: 'Sys',
        userPrompt: 'Usr',
        schema: sampleSchema,
      })
    ).rejects.toMatchObject({ code: 'AI_TIMEOUT', httpStatus: 504 });
  });

  it('generates 1536-dim embeddings for OpenAI/Google and throws AI_EMBEDDING_UNSUPPORTED for Anthropic', async () => {
    const fakeVec = Array.from({ length: EMBEDDING_VECTOR_DIMENSIONS }, (_, i) =>
      i === 0 ? 1 : 0
    );

    const googleEmbedFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ embeddings: [{ values: fakeVec }] }), { status: 200 })
    );
    const google = createAiProvider({
      provider: 'google',
      apiKey: 'test-key',
      model: 'gemini-2.5-flash',
      fetchImpl: googleEmbedFetch,
    });

    const embedRes = await google.embedTexts(['Shipped Stage N3 semantic memory']);
    expect(embedRes.vectors).toHaveLength(1);
    expect(embedRes.vectors[0]).toHaveLength(EMBEDDING_VECTOR_DIMENSIONS);
    expect(embedRes.model).toBe('gemini-embedding-001');

    const anthropic = createAiProvider({
      provider: 'anthropic',
      apiKey: 'ant-key',
      model: 'claude-3-5-haiku-latest',
    });
    await expect(anthropic.embedTexts(['test'])).rejects.toMatchObject({
      code: 'AI_EMBEDDING_UNSUPPORTED',
    });
  });
});

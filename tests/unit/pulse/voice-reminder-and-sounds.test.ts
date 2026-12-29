import { describe, expect, it, vi } from 'vitest';
import {
  ALERT_DURATION_OPTIONS,
  ALERT_REPEAT_OPTIONS,
  ALLOWED_CUSTOM_SOUND_MIME_TYPES,
  formatAlertRepeatLabel,
  getPulseSoundLabel,
  MAX_CUSTOM_SOUND_BYTES,
  normalizeAlertDurationSeconds,
  normalizeAlertRepeatCount,
  normalizePulseAlertSound,
  PULSE_ALERT_SOUNDS,
} from '@/lib/pulse/alert-sounds';
import { AiServiceError, createAiProvider, type AiProvider } from '@/services/ai/provider';
import {
  transcribeVoiceReminder,
  voiceReminderRequestSchema,
} from '@/services/ai/services/voice-reminder';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

function createMockSupabase(options: {
  aiEnabled: boolean;
  audioConsent: boolean;
  timezone?: string;
}): SupabaseClient<Database> {
  const usageInsert = vi.fn().mockResolvedValue({ error: null });

  const from = vi.fn((table: string) => {
    if (table === 'user_settings') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                ai_enabled: options.aiEnabled,
                audio_transcription_consent: options.audioConsent,
              },
              error: null,
            }),
          }),
        }),
      };
    }
    if (table === 'profiles') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { timezone: options.timezone ?? 'Asia/Manila' },
              error: null,
            }),
          }),
        }),
      };
    }
    if (table === 'ai_usage_logs') {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              gte: async () => ({ count: 0, error: null }),
            }),
          }),
        }),
        insert: usageInsert,
      };
    }
    throw new Error(`Unexpected table ${table}`);
  });

  return { from } as unknown as SupabaseClient<Database>;
}

const SAMPLE_AUDIO_B64 = Buffer.from('A'.repeat(128)).toString('base64');

describe('LIFE PULSE 2.0 — Alert Sounds & Voice-to-Reminder', () => {
  it('normalizes valid alert sound IDs and safely defaults unknown values', () => {
    expect(PULSE_ALERT_SOUNDS.length).toBeGreaterThanOrEqual(7);
    expect(normalizePulseAlertSound('pixel_ping')).toBe('pixel_ping');
    expect(normalizePulseAlertSound('gentle_chime')).toBe('gentle_chime');
    expect(normalizePulseAlertSound('silent')).toBe('silent');
    expect(normalizePulseAlertSound('nonexistent')).toBe('default');
    expect(normalizePulseAlertSound(null)).toBe('default');
    expect(getPulseSoundLabel('pixel_ping')).toBe('Pixel Ping');
    expect(ALLOWED_CUSTOM_SOUND_MIME_TYPES.has('audio/wav')).toBe(true);
    expect(ALLOWED_CUSTOM_SOUND_MIME_TYPES.has('application/javascript')).toBe(false);
    expect(MAX_CUSTOM_SOUND_BYTES).toBe(1_500_000);
    expect(ALERT_REPEAT_OPTIONS.map((o) => o.value)).toEqual([1, 2, 3, 5, 0]);
    expect(ALERT_DURATION_OPTIONS.map((o) => o.value)).toEqual([5, 10, 15, 30, 60]);
    expect(normalizeAlertRepeatCount(0)).toBe(0);
    expect(normalizeAlertRepeatCount(99)).toBe(10);
    expect(normalizeAlertRepeatCount(-3)).toBe(1);
    expect(formatAlertRepeatLabel(0)).toBe('Loop');
    expect(formatAlertRepeatLabel(3)).toBe('3×');
    expect(normalizeAlertDurationSeconds(1)).toBe(3);
    expect(normalizeAlertDurationSeconds(120)).toBe(60);
    expect(normalizeAlertDurationSeconds(15)).toBe(15);
  });

  it('validates Voice-to-Reminder request payloads strictly', () => {
    const valid = voiceReminderRequestSchema.safeParse({
      audioBase64: SAMPLE_AUDIO_B64,
      mimeType: 'audio/webm;codecs=opus',
      timezone: 'Asia/Manila',
      translationMode: 'translate_english',
    });
    expect(valid.success).toBe(true);

    const badMime = voiceReminderRequestSchema.safeParse({
      audioBase64: SAMPLE_AUDIO_B64,
      mimeType: 'text/plain',
    });
    expect(badMime.success).toBe(false);

    const tooShort = voiceReminderRequestSchema.safeParse({
      audioBase64: 'abc',
      mimeType: 'audio/mp4',
    });
    expect(tooShort.success).toBe(false);
  });

  it('enforces explicit audio transcription consent before invoking any AI provider', async () => {
    const supabase = createMockSupabase({ aiEnabled: true, audioConsent: false });
    const mockProvider: AiProvider = {
      name: 'google',
      defaultModel: 'gemini-2.5-flash',
      embeddingModel: null,
      embeddingDimensions: 1536,
      generateStructured: vi.fn(),
      transcribeAudioStructured: vi.fn(),
      embedTexts: vi.fn(),
    };

    await expect(
      transcribeVoiceReminder(
        supabase,
        'user-1',
        {
          audioBase64: SAMPLE_AUDIO_B64,
          mimeType: 'audio/mp4',
          translationMode: 'keep_original',
        },
        mockProvider
      )
    ).rejects.toMatchObject({
      code: 'AI_CONSENT_REQUIRED',
      httpStatus: 403,
    });

    expect(mockProvider.transcribeAudioStructured).not.toHaveBeenCalled();
  });

  it('blocks Voice-to-Reminder when AI assistance is disabled in Settings', async () => {
    const supabase = createMockSupabase({ aiEnabled: false, audioConsent: true });
    await expect(
      transcribeVoiceReminder(supabase, 'user-1', {
        audioBase64: SAMPLE_AUDIO_B64,
        mimeType: 'audio/mp4',
        translationMode: 'keep_original',
      })
    ).rejects.toMatchObject({
      code: 'AI_DISABLED',
      httpStatus: 403,
    });
  });

  it('transcribes, translates, and applies deterministic date fallback when scheduledAtIso is null', async () => {
    const supabase = createMockSupabase({ aiEnabled: true, audioConsent: true, timezone: 'Asia/Manila' });
    const mockProvider: AiProvider = {
      name: 'google',
      defaultModel: 'gemini-2.5-flash',
      embeddingModel: null,
      embeddingDimensions: 1536,
      generateStructured: vi.fn(),
      embedTexts: vi.fn(),
      transcribeAudioStructured: vi.fn().mockResolvedValue({
        data: {
          originalTranscript: 'Paalala bukas ng 9am na magbayad ng kuryente',
          detectedLanguage: 'tl',
          translatedText: 'Remind me tomorrow at 9am to pay the electricity bill',
          title: 'Pay the electricity bill',
          description: 'Original: Paalala bukas ng 9am na magbayad ng kuryente',
          scheduledAtIso: null,
          recurrence: 'monthly',
          customIntervalDays: null,
          isAmbiguousDate: false,
          clarificationQuestion: null,
        },
        provider: 'google',
        model: 'gemini-2.5-flash',
        usage: { promptTokens: 210, completionTokens: 64, totalTokens: 274 },
        latencyMs: 320,
      }),
    };

    const res = await transcribeVoiceReminder(
      supabase,
      'user-1',
      {
        audioBase64: SAMPLE_AUDIO_B64,
        mimeType: 'audio/mp4',
        timezone: 'Asia/Manila',
        translationMode: 'translate_english',
        nowIso: '2026-12-29T10:00:00.000Z',
      },
      mockProvider
    );

    expect(res.requiresConfirmation).toBe(true);
    expect(res.title).toBe('Pay the electricity bill');
    expect(res.detectedLanguage).toBe('tl');
    expect(res.translatedText).toContain('pay the electricity bill');
    expect(res.recurrence).toBe('monthly');
    // Deterministic date safeguard filled tomorrow 9am from translatedText!
    expect(res.scheduledAt).toBeTruthy();
  });

  it('calls Google Gemini multimodal inlineData endpoint cleanly via HttpAiProvider', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    originalTranscript: 'Remind me at 6pm to call Mom',
                    detectedLanguage: 'en',
                    translatedText: null,
                    title: 'Call Mom',
                    description: '',
                    scheduledAtIso: '2026-12-29T10:00:00.000Z',
                    recurrence: 'none',
                    customIntervalDays: null,
                    isAmbiguousDate: false,
                    clarificationQuestion: null,
                  }),
                },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 40, totalTokenCount: 140 },
      }),
    });

    const provider = createAiProvider({
      provider: 'google',
      apiKey: 'test-key-never-logged',
      model: 'gemini-2.5-flash',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const supabase = createMockSupabase({ aiEnabled: true, audioConsent: true });
    const out = await transcribeVoiceReminder(
      supabase,
      'user-1',
      {
        audioBase64: SAMPLE_AUDIO_B64,
        mimeType: 'audio/mp4',
        translationMode: 'keep_original',
      },
      provider
    );

    expect(out.title).toBe('Call Mom');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toContain('gemini-2.5-flash:generateContent');
    const parsedBody = JSON.parse(String(init.body)) as {
      contents: Array<{ parts: Array<{ inlineData?: { mimeType: string; data: string } }> }>;
    };
    expect(parsedBody.contents[0]?.parts[0]?.inlineData?.mimeType).toBe('audio/mp4');
  });

  it('calls OpenAI Whisper translation + structured extraction cleanly via HttpAiProvider', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ text: 'Remind me daily at 7am to stretch' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  originalTranscript: 'Remind me daily at 7am to stretch',
                  detectedLanguage: 'en',
                  translatedText: 'Remind me daily at 7am to stretch',
                  title: 'Morning stretch',
                  description: '',
                  scheduledAtIso: '2026-12-30T23:00:00.000Z',
                  recurrence: 'daily',
                  customIntervalDays: null,
                  isAmbiguousDate: false,
                  clarificationQuestion: null,
                }),
              },
            },
          ],
          usage: { prompt_tokens: 90, completion_tokens: 45, total_tokens: 135 },
        }),
      });

    const provider = createAiProvider({
      provider: 'openai',
      apiKey: 'sk-test-never-logged',
      model: 'gpt-4o-mini',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const supabase = createMockSupabase({ aiEnabled: true, audioConsent: true });
    const out = await transcribeVoiceReminder(
      supabase,
      'user-1',
      {
        audioBase64: SAMPLE_AUDIO_B64,
        mimeType: 'audio/webm;codecs=opus',
        translationMode: 'translate_english',
      },
      provider
    );

    expect(out.title).toBe('Morning stretch');
    expect(out.recurrence).toBe('daily');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/audio/translations');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/v1/chat/completions');
  });

  it('throws typed AI_UNAVAILABLE for unsupported audio provider (anthropic)', async () => {
    const provider = createAiProvider({
      provider: 'anthropic',
      apiKey: 'test-key',
      model: 'claude-3-5-haiku-latest',
    });
    const supabase = createMockSupabase({ aiEnabled: true, audioConsent: true });
    await expect(
      transcribeVoiceReminder(
        supabase,
        'user-1',
        {
          audioBase64: SAMPLE_AUDIO_B64,
          mimeType: 'audio/mp4',
          translationMode: 'keep_original',
        },
        provider
      )
    ).rejects.toBeInstanceOf(AiServiceError);
  });
});

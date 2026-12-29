import { mobileSupabase } from './supabase';

function resolveApiBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const redirect = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL?.trim();
  if (redirect) {
    try {
      return new URL(redirect).origin;
    } catch {
      return '';
    }
  }
  return '';
}

export const MOBILE_AI_API_BASE = resolveApiBaseUrl();

async function getBearerAccessToken(): Promise<string | null> {
  if (!mobileSupabase) return null;
  const { data } = await mobileSupabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export interface MobileApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  code?: string;
}

/**
 * Shared Mobile -> LIFELOG Next.js Server AI client.
 * Mobile NEVER instantiates an AI provider or holds AI API keys; it authenticates
 * against the exact same `/api/ai/*` endpoints as Web using its Supabase Bearer JWT.
 */
async function callServerAi<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}
): Promise<MobileApiResult<T>> {
  if (!MOBILE_AI_API_BASE) {
    return {
      ok: false,
      status: 0,
      error: 'LIFELOG API URL is not configured (set EXPO_PUBLIC_API_URL).',
      code: 'API_URL_MISSING',
    };
  }

  const token = await getBearerAccessToken();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Sign in with your LIFELOG cloud account to use AI services.',
      code: 'UNAUTHORIZED',
    };
  }

  try {
    const response = await fetch(`${MOBILE_AI_API_BASE}${path}`, {
      method: options.method ?? 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });

    const json = (await response.json().catch(() => ({}))) as T & {
      error?: string;
      code?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: json.error ?? `Request failed (HTTP ${response.status}).`,
        code: json.code,
      };
    }

    return { ok: true, status: response.status, data: json };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Offline or unable to reach the LIFELOG AI server. Core offline features remain available.',
      code: 'NETWORK_ERROR',
    };
  }
}

export interface MobileRelatedMemoryItem {
  entryId: string;
  title: string;
  type: string;
  startAt: string;
  explanation: string;
  signals: string[];
}

export function callMobileCaptureParse(input: string, timezone?: string) {
  return callServerAi<{
    originalInput: string;
    intent: 'reminder' | 'activity' | 'event' | 'memory' | 'goal' | 'reflection' | 'milestone';
    title: string;
    scheduledAt: string | null;
    isAmbiguousDate: boolean;
    ambiguityReason: string | null;
    clarificationQuestion: string | null;
    suggestedTags: string[];
    shouldCreateReminder: boolean;
    parserSource: 'deterministic' | 'hybrid_ai';
  }>('/api/ai/capture-parse', {
    method: 'POST',
    body: { input, referenceNowIso: new Date().toISOString(), timezone, useAi: true },
  });
}

export function callMobileRelatedMemories(entryId: string, limit = 5) {
  return callServerAi<{ related: MobileRelatedMemoryItem[] }>(
    `/api/ai/related-memories?entryId=${encodeURIComponent(entryId)}&limit=${limit}`,
    { method: 'GET' }
  );
}

export function callMobileDismissRelatedMemory(sourceEntryId: string, targetEntryId: string) {
  return callServerAi<{ dismissed: boolean }>('/api/ai/related-memories/dismiss', {
    method: 'POST',
    body: { sourceEntryId, targetEntryId },
  });
}

export function callMobileMemoryAssistant(question: string, includeArchived = false) {
  return callServerAi<{
    answer: string;
    insufficientEvidence: boolean;
    citations: Array<{ sourceId: string; sourceType: string; title: string; date: string }>;
    missingInformationNote: string | null;
  }>('/api/ai/memory-assistant', {
    method: 'POST',
    body: { question, includeArchived },
  });
}

export function callMobileReflectionAssist(input: {
  date: string;
  draftHighlight?: string;
  draftGratitude?: string;
  draftNotes?: string;
}) {
  return callServerAi<{
    summary: string;
    themes: string[];
    suggestedQuestions: string[];
  }>('/api/ai/reflection-assist', {
    method: 'POST',
    body: input,
  });
}

export function callMobilePeriodSummary(periodType: 'weekly' | 'monthly', forceRefresh = false) {
  return callServerAi<{
    periodStart: string;
    periodEnd: string;
    headline: string;
    overview: string;
    verifiedObservations: Array<{ statement: string; sourceIds: string[] }>;
    interpretations: Array<{ statement: string; sourceIds: string[] }>;
    citations: Array<{ sourceId: string; sourceType: string; title: string; date: string }>;
    cached: boolean;
  }>('/api/ai/summaries', {
    method: 'POST',
    body: { periodType, forceRefresh },
  });
}

export function callMobileGoalInsights(persistSuggestions = false) {
  return callServerAi<{
    overview: string;
    goalSnapshots: Array<{
      goalId: string;
      title: string;
      progressPercent: number;
      isStale: boolean;
    }>;
    proposedNextSteps: Array<{
      actionType: string;
      title: string;
      rationale: string;
      persistedSuggestionId?: string;
    }>;
  }>('/api/ai/goal-insights', {
    method: 'POST',
    body: { persistSuggestions },
  });
}

export function callMobileSyncEmbeddings(maxEntries = 25) {
  return callServerAi<{ embedded: number; skippedUnchanged: number; failed: number }>(
    '/api/ai/embeddings/sync',
    {
      method: 'POST',
      body: { maxEntries },
    }
  );
}

export function callMobileDecideSuggestion(suggestionId: string, decision: 'approve' | 'reject') {
  return callServerAi<{
    suggestionId: string;
    executionStatus: 'applied' | 'rejected' | 'failed';
    actionType: string;
  }>(`/api/ai/suggestions/${encodeURIComponent(suggestionId)}/decision`, {
    method: 'POST',
    body: { decision },
  });
}

export interface MobileVoiceReminderResult {
  originalTranscript: string;
  detectedLanguage: string;
  translatedText: string | null;
  translationMode: 'keep_original' | 'translate_english';
  title: string;
  description: string;
  scheduledAt: string | null;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
  customIntervalDays: number | null;
  isAmbiguousDate: boolean;
  clarificationQuestion: string | null;
  provider: string;
  model: string;
}

export function callMobileVoiceReminder(input: {
  audioBase64: string;
  mimeType: string;
  timezone: string;
  translationMode: 'keep_original' | 'translate_english';
}) {
  return callServerAi<MobileVoiceReminderResult>('/api/ai/voice-reminder', {
    method: 'POST',
    body: {
      ...input,
      nowIso: new Date().toISOString(),
    },
  });
}

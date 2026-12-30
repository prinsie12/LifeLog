import 'server-only';
import { z } from 'zod';
import { getSupabasePublicConfig } from '@/lib/env';

const aiProviderSchema = z.enum(['openai', 'anthropic', 'google']);

const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  TRIGGER_PROJECT_ID: z.string().min(1).optional(),
  TRIGGER_SECRET_KEY: z.string().min(1).optional(),
  VAPID_PRIVATE_KEY: z.string().min(1).optional(),
  VAPID_SUBJECT: z.string().min(1).optional(),
  AI_PROVIDER: aiProviderSchema.optional(),
  AI_API_KEY: z.string().min(1).optional(),
  AI_MODEL: z.string().min(1).optional(),
  AI_MODEL_DEFAULT: z.string().min(1).optional(),
  AI_EMBEDDING_MODEL: z.string().min(1).optional(),
  AI_DAILY_REQUEST_LIMIT: z.coerce.number().int().min(1).max(10000).optional(),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).optional(),
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  SENTRY_DSN: z.url().optional(),
  ADMIN_EMAIL_ALLOWLIST: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type SupportedAiProvider = z.infer<typeof aiProviderSchema>;

function emptyToUndefined(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getServerEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SECRET_KEY: emptyToUndefined(source.SUPABASE_SECRET_KEY),
    TRIGGER_PROJECT_ID: emptyToUndefined(source.TRIGGER_PROJECT_ID),
    TRIGGER_SECRET_KEY: emptyToUndefined(source.TRIGGER_SECRET_KEY),
    VAPID_PRIVATE_KEY: emptyToUndefined(source.VAPID_PRIVATE_KEY),
    VAPID_SUBJECT: emptyToUndefined(source.VAPID_SUBJECT),
    AI_PROVIDER: emptyToUndefined(source.AI_PROVIDER),
    AI_API_KEY: emptyToUndefined(source.AI_API_KEY),
    AI_MODEL: emptyToUndefined(source.AI_MODEL),
    AI_MODEL_DEFAULT: emptyToUndefined(source.AI_MODEL_DEFAULT),
    AI_EMBEDDING_MODEL: emptyToUndefined(source.AI_EMBEDDING_MODEL),
    AI_DAILY_REQUEST_LIMIT: emptyToUndefined(source.AI_DAILY_REQUEST_LIMIT),
    AI_REQUEST_TIMEOUT_MS: emptyToUndefined(source.AI_REQUEST_TIMEOUT_MS),
    UPSTASH_REDIS_REST_URL: emptyToUndefined(source.UPSTASH_REDIS_REST_URL),
    UPSTASH_REDIS_REST_TOKEN: emptyToUndefined(source.UPSTASH_REDIS_REST_TOKEN),
    SENTRY_DSN: emptyToUndefined(source.SENTRY_DSN),
    ADMIN_EMAIL_ALLOWLIST: emptyToUndefined(source.ADMIN_EMAIL_ALLOWLIST),
  });

  if (!parsed.success) {
    throw new Error(
      `Invalid server environment configuration: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ')}`
    );
  }

  return parsed.data;
}

export interface SupabaseAdminConfig {
  url: string;
  secretKey: string;
}

export function requireSupabaseAdminConfig(
  source: Record<string, string | undefined> = process.env
): SupabaseAdminConfig {
  const publicConfig = getSupabasePublicConfig(source);
  const serverEnv = getServerEnv(source);

  if (!publicConfig?.url || !serverEnv.SUPABASE_SECRET_KEY) {
    throw new Error(
      'Supabase admin client is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY on the server.'
    );
  }

  return {
    url: publicConfig.url,
    secretKey: serverEnv.SUPABASE_SECRET_KEY,
  };
}

export interface IntegrationReadiness {
  supabaseClient: boolean;
  supabaseAdmin: boolean;
  backgroundJobs: boolean;
  webPush: boolean;
  aiProvider: boolean;
  rateLimiting: boolean;
  errorMonitoring: boolean;
}

/**
 * Returns strictly boolean readiness flags for external integrations.
 * Never returns raw environment values or partial secrets.
 */
export function getIntegrationReadiness(
  source: Record<string, string | undefined> = process.env
): IntegrationReadiness {
  const supabasePublic = getSupabasePublicConfig(source);
  const serverEnv = getServerEnv(source);
  const vapidPublicKey = emptyToUndefined(source.NEXT_PUBLIC_VAPID_PUBLIC_KEY);

  return {
    supabaseClient: supabasePublic !== null,
    supabaseAdmin: supabasePublic !== null && Boolean(serverEnv.SUPABASE_SECRET_KEY),
    backgroundJobs: Boolean(serverEnv.TRIGGER_PROJECT_ID && serverEnv.TRIGGER_SECRET_KEY),
    webPush: Boolean(vapidPublicKey && serverEnv.VAPID_PRIVATE_KEY && serverEnv.VAPID_SUBJECT),
    aiProvider: Boolean(serverEnv.AI_PROVIDER && serverEnv.AI_API_KEY),
    rateLimiting: Boolean(
      serverEnv.UPSTASH_REDIS_REST_URL && serverEnv.UPSTASH_REDIS_REST_TOKEN
    ),
    errorMonitoring: Boolean(serverEnv.SENTRY_DSN),
  };
}

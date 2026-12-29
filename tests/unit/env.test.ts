import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getPublicEnv,
  getSupabasePublicConfig,
  requireSupabasePublicConfig,
} from '@/lib/env';
import {
  getIntegrationReadiness,
  getServerEnv,
  requireSupabaseAdminConfig,
} from '@/lib/env.server';

describe('Environment validation & integration readiness', () => {
  it('returns null Supabase public config when env vars are unset or blank', () => {
    expect(getSupabasePublicConfig({})).toBeNull();
    expect(
      getSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: '   ',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      })
    ).toBeNull();
  });

  it('rejects malformed URLs in public environment configuration', () => {
    expect(() =>
      getPublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-valid-url',
      })
    ).toThrow(/Invalid public environment configuration/);
  });

  it('throws descriptive error when requiring missing Supabase public config', () => {
    expect(() => requireSupabasePublicConfig({})).toThrow(
      /Supabase client is not configured/
    );
  });

  it('parses valid public Supabase configuration', () => {
    const config = requireSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
    });

    expect(config).toEqual({
      url: 'https://example.supabase.co',
      publishableKey: 'sb_publishable_test_key',
    });
  });

  it('rejects unsupported AI_PROVIDER values on the server', () => {
    expect(() =>
      getServerEnv({
        AI_PROVIDER: 'unsupported-provider',
      })
    ).toThrow(/Invalid server environment configuration/);
  });

  it('requires both URL and server secret key for Supabase admin client', () => {
    expect(() =>
      requireSupabaseAdminConfig({
        NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      })
    ).toThrow(/Supabase admin client is not configured/);
  });

  it('reports strictly boolean integration readiness without leaking secret values', () => {
    const readiness = getIntegrationReadiness({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      SUPABASE_SECRET_KEY: 'sb_secret_private_value',
      AI_PROVIDER: 'openai',
      AI_API_KEY: 'sk-secret-value',
    });

    expect(readiness).toEqual({
      supabaseClient: true,
      supabaseAdmin: true,
      backgroundJobs: false,
      webPush: false,
      aiProvider: true,
      rateLimiting: false,
      errorMonitoring: false,
    });

    const serialized = JSON.stringify(readiness);
    expect(serialized).not.toContain('sb_secret_private_value');
    expect(serialized).not.toContain('sk-secret-value');
  });

  it('BUG-000 regression: reads NEXT_PUBLIC_* via static literal process.env accesses for Next.js client bundle inlining', () => {
    const envSource = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/env.ts'), 'utf8');
    expect(envSource).toContain('process.env.NEXT_PUBLIC_SUPABASE_URL');
    expect(envSource).toContain('process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    expect(envSource).toContain('process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY');
    expect(envSource).not.toMatch(/getPublicEnv\([^)]*=\s*process\.env/);
    expect(envSource).not.toMatch(/getSupabasePublicConfig\([^)]*=\s*process\.env/);
    expect(envSource).not.toMatch(/requireSupabasePublicConfig\([^)]*=\s*process\.env/);
  });
});

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { updateSession } from '@/lib/supabase/proxy';

describe('Next.js proxy fail-closed session guard', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });

  afterEach(() => {
    if (originalUrl !== undefined) {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    } else {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    }

    if (originalKey !== undefined) {
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
    } else {
      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    }
  });

  it('returns 503 for protected API routes when Supabase is not configured', async () => {
    const request = new NextRequest('http://localhost:3000/api/entries');
    const response = await updateSession(request);

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('redirects protected page routes to setup state when Supabase is not configured', async () => {
    const request = new NextRequest('http://localhost:3000/home');
    const response = await updateSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost:3000/?setup=supabase');
  });

  it('allows local frontend preview in development while keeping API routes fail-closed', async () => {
    const env = process.env as Record<string, string | undefined>;
    const previousNodeEnv = env.NODE_ENV;
    env.NODE_ENV = 'development';
    try {
      const pageResponse = await updateSession(new NextRequest('http://localhost:3000/timeline'));
      expect(pageResponse.status).toBe(200);

      const apiResponse = await updateSession(new NextRequest('http://localhost:3000/api/entries'));
      expect(apiResponse.status).toBe(503);
    } finally {
      env.NODE_ENV = previousNodeEnv;
    }
  });

  it('allows public root and health endpoints when Supabase is not configured', async () => {
    const rootResponse = await updateSession(new NextRequest('http://localhost:3000/'));
    expect(rootResponse.status).toBe(200);

    const healthResponse = await updateSession(
      new NextRequest('http://localhost:3000/api/health')
    );
    expect(healthResponse.status).toBe(200);
  });
});

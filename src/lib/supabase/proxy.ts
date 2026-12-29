import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/env';
import {
  buildLoginRedirectUrl,
  isAuthPageRoute,
  isProtectedApiRoute,
  isProtectedPageRoute,
} from '@/lib/security/routes';
import type { Database } from '@/types/database';

/**
 * Local frontend preview mode is strictly restricted to local development when
 * Supabase credentials have not yet been connected. Production and protected API
 * routes always fail closed.
 */
export function isLocalFrontendPreviewAllowed(): boolean {
  return process.env.NODE_ENV === 'development' && !getSupabasePublicConfig();
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const supabaseConfig = getSupabasePublicConfig();

  if (!supabaseConfig) {
    // Protected backend API routes always fail closed without Supabase.
    if (isProtectedApiRoute(pathname)) {
      return NextResponse.json(
        {
          error: 'Authentication service is not configured.',
          code: 'SUPABASE_NOT_CONFIGURED',
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // In local development, allow exploring frontend workspace views with browser-only storage.
    if (isProtectedPageRoute(pathname) && !isLocalFrontendPreviewAllowed()) {
      const setupUrl = new URL('/', request.url);
      setupUrl.searchParams.set('setup', 'supabase');
      return NextResponse.redirect(setupUrl);
    }

    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient<Database>(
    supabaseConfig.url,
    supabaseConfig.publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
          // Apply Cache-Control / Expires / Pragma headers to prevent CDN session leakage.
          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        },
      },
    }
  );

  // IMPORTANT: Do not run code between createServerClient and supabase.auth.getClaims().
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const hasBearerAuthHeader = /^Bearer\s+\S+/i.test(
    request.headers.get('authorization')?.trim() ?? ''
  );
  const allowsBearerApiPassThrough =
    hasBearerAuthHeader &&
    (pathname === '/api/ai' || pathname.startsWith('/api/ai/'));

  if (!claims && isProtectedApiRoute(pathname) && !allowsBearerApiPassThrough) {
    return NextResponse.json(
      { error: 'Authentication required.', code: 'UNAUTHORIZED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!claims && isProtectedPageRoute(pathname)) {
    const loginUrl = buildLoginRedirectUrl(request.nextUrl, pathname, search);
    return NextResponse.redirect(loginUrl);
  }

  if (claims && isAuthPageRoute(pathname)) {
    const homeUrl = new URL('/home', request.url);
    return NextResponse.redirect(homeUrl);
  }

  return supabaseResponse;
}

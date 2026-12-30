export const PROTECTED_PAGE_PREFIXES = [
  '/onboarding',
  '/home',
  '/timeline',
  '/pulse',
  '/vault',
  '/calendar',
  '/insights',
  '/settings',
  '/admin',
] as const;

export const AUTH_PAGE_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/verify-email',
] as const;

export const PUBLIC_API_PREFIXES = ['/api/health', '/api/auth'] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function isProtectedPageRoute(pathname: string): boolean {
  return matchesPrefix(pathname, PROTECTED_PAGE_PREFIXES);
}

export function isAuthPageRoute(pathname: string): boolean {
  return matchesPrefix(pathname, AUTH_PAGE_PREFIXES);
}

export function isProtectedApiRoute(pathname: string): boolean {
  if (!pathname.startsWith('/api')) {
    return false;
  }
  return !matchesPrefix(pathname, PUBLIC_API_PREFIXES);
}

/**
 * Ensures post-login redirect targets are always safe relative paths on the same origin.
 * Prevents open-redirect vulnerabilities (e.g. //evil.com or https://evil.com).
 */
export function sanitizeNextPath(rawPath: string | null | undefined): string {
  if (!rawPath) return '/home';
  if (!rawPath.startsWith('/') || rawPath.startsWith('//') || rawPath.includes('\\')) {
    return '/home';
  }
  return rawPath;
}

export function buildLoginRedirectUrl(requestUrl: URL, pathname: string, search: string): URL {
  const redirectUrl = new URL('/login', requestUrl.origin);
  const safeNext = sanitizeNextPath(`${pathname}${search}`);
  if (safeNext !== '/home') {
    redirectUrl.searchParams.set('next', safeNext);
  }
  return redirectUrl;
}

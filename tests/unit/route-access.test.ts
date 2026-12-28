import { describe, expect, it } from 'vitest';
import {
  buildLoginRedirectUrl,
  isAuthPageRoute,
  isProtectedApiRoute,
  isProtectedPageRoute,
  sanitizeNextPath,
} from '@/lib/security/routes';

describe('Route protection & redirect sanitization', () => {
  it('classifies onboarding and all seven LIFELOG module routes as protected pages', () => {
    const protectedPaths = [
      '/onboarding',
      '/home',
      '/timeline',
      '/timeline/entry-123',
      '/pulse',
      '/vault',
      '/vault/collections/travel',
      '/calendar',
      '/insights',
      '/settings',
      '/settings/privacy',
    ];

    for (const path of protectedPaths) {
      expect(isProtectedPageRoute(path)).toBe(true);
    }

    expect(isProtectedPageRoute('/')).toBe(false);
    expect(isProtectedPageRoute('/login')).toBe(false);
    expect(isProtectedPageRoute('/auth/callback')).toBe(false);
    expect(isProtectedPageRoute('/timeline-public')).toBe(false);
  });

  it('classifies auth pages accurately without blocking password recovery sessions', () => {
    expect(isAuthPageRoute('/login')).toBe(true);
    expect(isAuthPageRoute('/signup')).toBe(true);
    expect(isAuthPageRoute('/forgot-password')).toBe(true);
    expect(isAuthPageRoute('/verify-email')).toBe(true);
    // /reset-password requires an active recovery session and must not redirect authenticated users away
    expect(isAuthPageRoute('/reset-password')).toBe(false);
    expect(isAuthPageRoute('/home')).toBe(false);
  });

  it('fails closed on all API routes except explicitly public ones', () => {
    expect(isProtectedApiRoute('/api/health')).toBe(false);
    expect(isProtectedApiRoute('/api/auth/callback')).toBe(false);
    expect(isProtectedApiRoute('/api/entries')).toBe(true);
    expect(isProtectedApiRoute('/api/reminders')).toBe(true);
    expect(isProtectedApiRoute('/api/ai/suggestions')).toBe(true);
    expect(isProtectedApiRoute('/api/export')).toBe(true);
    expect(isProtectedApiRoute('/home')).toBe(false);
  });

  it('prevents open-redirect payloads in next path sanitization', () => {
    expect(sanitizeNextPath('/timeline?view=month')).toBe('/timeline?view=month');
    expect(sanitizeNextPath('//evil.example/phish')).toBe('/home');
    expect(sanitizeNextPath('https://evil.example/phish')).toBe('/home');
    expect(sanitizeNextPath('/\\evil.example')).toBe('/home');
    expect(sanitizeNextPath(null)).toBe('/home');
  });

  it('builds safe same-origin login redirect URLs preserving target path', () => {
    const url = buildLoginRedirectUrl(
      new URL('https://lifelog.example/timeline?view=year'),
      '/timeline',
      '?view=year'
    );

    expect(url.origin).toBe('https://lifelog.example');
    expect(url.pathname).toBe('/login');
    expect(url.searchParams.get('next')).toBe('/timeline?view=year');
  });
});

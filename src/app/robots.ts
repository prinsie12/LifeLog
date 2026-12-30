import type { MetadataRoute } from 'next';

function getSiteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through
    }
  }
  return 'http://localhost:3000';
}

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/welcome', '/privacy', '/terms'],
        disallow: [
          '/admin',
          '/api',
          '/auth',
          '/home',
          '/timeline',
          '/pulse',
          '/vault',
          '/calendar',
          '/insights',
          '/settings',
          '/onboarding',
          '/reset-password',
          '/verify-email',
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}

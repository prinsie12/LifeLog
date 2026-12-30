import { getAuthenticatedAccountContext } from '@/features/auth/server';
import { LandingPageView } from '@/features/website/components/landing-page-view';
import type { WebsiteSessionState } from '@/features/website/components/website-header';
import { getIntegrationReadiness } from '@/lib/env.server';
import { isAdminUser } from '@/lib/security/admin-auth';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const dynamic = 'force-dynamic';

interface LandingPageProps {
  searchParams: Promise<{ setup?: string }>;
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const readiness = getIntegrationReadiness();
  let sessionState: WebsiteSessionState = 'signedOut';
  let isAdmin = false;

  if (readiness.supabaseClient) {
    const context = await getAuthenticatedAccountContext();
    if (context) {
      sessionState = context.profile.onboarding_completed_at ? 'ready' : 'needsOnboarding';
      isAdmin = isAdminUser(context.user);
    }
  }

  const params = await searchParams;

  return (
    <LandingPageView
      sessionState={sessionState}
      isAdmin={isAdmin}
      supabaseMissingNotice={params.setup === 'supabase'}
      localPreviewAvailable={isLocalFrontendPreviewAllowed()}
    />
  );
}

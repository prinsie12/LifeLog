import { redirect } from 'next/navigation';
import { getAuthenticatedAccountContext } from '@/features/auth/server';
import { WelcomeIntroductionFlow } from '@/features/onboarding/components/welcome-introduction-flow';
import { getIntegrationReadiness } from '@/lib/env.server';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const dynamic = 'force-dynamic';

interface LandingPageProps {
  searchParams: Promise<{ setup?: string }>;
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const readiness = getIntegrationReadiness();

  if (readiness.supabaseClient) {
    const context = await getAuthenticatedAccountContext();
    if (context) {
      if (!context.profile.onboarding_completed_at) {
        redirect('/onboarding');
      }
      redirect('/home');
    }
  }

  const params = await searchParams;

  return (
    <WelcomeIntroductionFlow
      supabaseMissingNotice={params.setup === 'supabase'}
      localPreviewAvailable={isLocalFrontendPreviewAllowed()}
    />
  );
}

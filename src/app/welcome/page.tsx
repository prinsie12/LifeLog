import { redirect } from 'next/navigation';
import { getAuthenticatedAccountContext } from '@/features/auth/server';
import { WelcomeIntroductionFlow } from '@/features/onboarding/components/welcome-introduction-flow';
import { getIntegrationReadiness } from '@/lib/env.server';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const dynamic = 'force-dynamic';

export default async function WelcomePage() {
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

  return <WelcomeIntroductionFlow localPreviewAvailable={isLocalFrontendPreviewAllowed()} />;
}

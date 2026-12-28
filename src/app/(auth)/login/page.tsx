import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/components/login-form';
import { sanitizeNextPath } from '@/lib/security/routes';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const metadata: Metadata = {
  title: 'Sign in',
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string; verified?: string; deleted?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = params.next ? sanitizeNextPath(params.next) : undefined;
  const initialError =
    params.error === 'verification_failed'
      ? 'That verification or recovery link is invalid or expired. If you already verified your email, sign in below or request a new link.'
      : undefined;
  const initialNotice =
    params.verified === '1'
      ? 'Your email address is verified. Sign in with your password to enter LIFELOG.'
      : params.deleted === '1'
        ? 'Your LIFELOG account and private data have been permanently deleted.'
        : undefined;

  return (
    <LoginForm
      nextPath={nextPath}
      initialError={initialError}
      initialNotice={initialNotice}
      localPreviewMode={isLocalFrontendPreviewAllowed()}
    />
  );
}

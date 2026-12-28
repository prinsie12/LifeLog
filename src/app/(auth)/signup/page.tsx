import type { Metadata } from 'next';
import { SignUpForm } from '@/features/auth/components/signup-form';
import { isLocalFrontendPreviewAllowed } from '@/lib/supabase/proxy';

export const metadata: Metadata = {
  title: 'Create account',
};

export default function SignUpPage() {
  return <SignUpForm localPreviewMode={isLocalFrontendPreviewAllowed()} />;
}

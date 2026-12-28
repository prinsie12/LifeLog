import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';
import { getCurrentUser } from '@/features/auth/server';

export const metadata: Metadata = {
  title: 'Reset password',
};

export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage() {
  const user = await getCurrentUser();
  return <ResetPasswordForm hasValidSession={user !== null} />;
}

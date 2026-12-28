'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { resendVerificationAction, type ActionResult } from '@/features/auth/actions';
import {
  resendVerificationSchema,
  type ResendVerificationInput,
} from '@/features/auth/schemas';

interface VerifyEmailPanelProps {
  initialEmail?: string;
}

export function VerifyEmailPanel({ initialEmail }: VerifyEmailPanelProps) {
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResendVerificationInput>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: {
      email: initialEmail ?? '',
    },
  });

  const onSubmit = (values: ResendVerificationInput) => {
    setServerState(null);
    startTransition(async () => {
      const result = await resendVerificationAction(values);
      setServerState(result);
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-surface text-accent">
          <MailCheck className="size-5" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Verify your email</h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          {initialEmail ? (
            <>
              We sent a verification link to{' '}
              <span className="font-medium text-ink">{initialEmail}</span>. Open the link to
              confirm your address and continue to profile setup.
            </>
          ) : (
            'Check your inbox for your LIFELOG verification link to activate your account and complete setup.'
          )}
        </p>
      </div>

      {serverState?.ok && serverState.message && (
        <Alert variant="success">{serverState.message}</Alert>
      )}
      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-4 rounded-lg border border-line bg-surface p-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="resend-email" required>
            Need another verification link?
          </Label>
          <Input
            id="resend-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            hasError={Boolean(errors.email)}
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>
        <Button type="submit" variant="outline" className="w-full" disabled={isPending}>
          {isPending ? 'Sending...' : 'Resend verification email'}
        </Button>
      </form>

      <p className="text-center text-sm text-ink-secondary">
        Already verified?{' '}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Return to sign in
        </Link>
      </p>
    </div>
  );
}

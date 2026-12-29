'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { AtSign, MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    <div className="space-y-5">
      <div className="space-y-2 text-center">
        <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-canvas text-ink">
          <MailCheck className="size-5" aria-hidden="true" />
        </div>
        <h1 className="text-[17px] font-semibold tracking-tight text-ink">
          Verify your email address.
        </h1>
        <p className="text-xs leading-relaxed text-ink-secondary">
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

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-2.5">
        <div className="space-y-1">
          <label htmlFor="resend-email" className="sr-only">
            Email
          </label>
          <div className="relative">
            <AtSign
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="resend-email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email address"
              hasError={Boolean(errors.email)}
              className="h-10 rounded-lg pl-9"
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>
        <Button
          type="submit"
          variant="outline"
          className="h-10 w-full rounded-lg bg-canvas font-medium"
          disabled={isPending}
        >
          {isPending ? 'Sending...' : 'Resend verification email'}
        </Button>
      </form>

      <p className="text-center text-xs text-ink-secondary">
        Already verified?{' '}
        <Link
          href="/login"
          className="font-medium text-ink underline underline-offset-2 hover:text-ink-secondary transition-colors"
        >
          Return to sign in
        </Link>
      </p>
    </div>
  );
}

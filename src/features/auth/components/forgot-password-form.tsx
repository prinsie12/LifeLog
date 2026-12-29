'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { AtSign } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { forgotPasswordAction, type ActionResult } from '@/features/auth/actions';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@/features/auth/schemas';

export function ForgotPasswordForm() {
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = (values: ForgotPasswordInput) => {
    setServerState(null);
    startTransition(async () => {
      const result = await forgotPasswordAction(values);
      setServerState(result);
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5 text-center">
        <h1 className="text-[17px] font-semibold tracking-tight text-ink">
          Reset your lifelog password.
        </h1>
        <p className="text-xs text-ink-secondary">
          Enter your email address and we will send a secure recovery link.
        </p>
      </div>

      {serverState?.ok && serverState.message && (
        <Alert variant="success">{serverState.message}</Alert>
      )}
      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-2.5">
        <div className="space-y-1">
          <label htmlFor="forgot-email" className="sr-only">
            Email
          </label>
          <div className="relative">
            <AtSign
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="forgot-email"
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
          className="h-10 w-full rounded-lg font-medium"
          disabled={isPending}
        >
          {isPending ? 'Sending recovery link...' : 'Send recovery link'}
        </Button>
      </form>

      <p className="text-center text-xs text-ink-secondary">
        Remembered your password?{' '}
        <Link
          href="/login"
          className="font-medium text-ink underline underline-offset-2 hover:text-ink-secondary transition-colors"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { resetPasswordAction, type ActionResult } from '@/features/auth/actions';
import { resetPasswordSchema, type ResetPasswordInput } from '@/features/auth/schemas';

interface ResetPasswordFormProps {
  hasValidSession: boolean;
}

export function ResetPasswordForm({ hasValidSession }: ResetPasswordFormProps) {
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = (values: ResetPasswordInput) => {
    setServerState(null);
    startTransition(async () => {
      const result = await resetPasswordAction(values);
      setServerState(result);
      if (result.ok) {
        reset();
      }
    });
  };

  if (!hasValidSession) {
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Recovery link required
          </h1>
          <p className="text-sm text-ink-secondary">
            Open the password recovery link sent to your email to choose a new password.
          </p>
        </div>
        <Alert variant="warning">
          No active recovery session was found. Links expire automatically for your security.
        </Alert>
        <Link
          href="/forgot-password"
          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover transition-colors"
        >
          Request a new recovery link
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Choose a new password</h1>
        <p className="text-sm text-ink-secondary">
          Select a strong password for your LIFELOG account.
        </p>
      </div>

      {serverState?.ok && serverState.message && (
        <Alert variant="success">
          <p>{serverState.message}</p>
          <p className="mt-2">
            <Link href="/home" className="font-medium underline">
              Continue to LIFELOG
            </Link>
          </p>
        </Alert>
      )}
      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reset-password" required>
            New password
          </Label>
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 10 characters with a letter and number"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
          {errors.password && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reset-confirm" required>
            Confirm new password
          </Label>
          <Input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            hasError={Boolean(errors.confirmPassword)}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? 'Updating password...' : 'Update password'}
        </Button>
      </form>
    </div>
  );
}

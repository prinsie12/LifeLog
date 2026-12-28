'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  loginAction,
  resendVerificationAction,
  type ActionResult,
} from '@/features/auth/actions';
import { loginSchema, type LoginInput } from '@/features/auth/schemas';
import { saveLocalPreviewAccount } from '@/lib/workspace/local-auth';

interface LoginFormProps {
  nextPath?: string;
  initialError?: string;
  initialNotice?: string;
  localPreviewMode?: boolean;
}

export function LoginForm({
  nextPath,
  initialError,
  initialNotice,
  localPreviewMode = false,
}: LoginFormProps) {
  const router = useRouter();
  const [serverState, setServerState] = React.useState<ActionResult | null>(
    initialError ? { ok: false, error: initialError } : null
  );
  const [resendState, setResendState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [isResending, startResendTransition] = React.useTransition();

  // Strip one-time status params (?deleted=1, ?verified=1) so reload never shows a stale banner
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('deleted') && !params.has('verified')) return;
    params.delete('deleted');
    params.delete('verified');
    const cleanSearch = params.toString();
    const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, []);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      next: nextPath,
    },
  });

  const onSubmit = (values: LoginInput) => {
    setServerState(null);
    setResendState(null);

    if (localPreviewMode) {
      saveLocalPreviewAccount({ email: values.email });
      router.push(nextPath ?? '/home');
      return;
    }

    startTransition(async () => {
      const result = await loginAction(values);
      if (result) {
        setServerState(result);
      }
    });
  };

  const handleResend = () => {
    const email = getValues('email');
    startResendTransition(async () => {
      const result = await resendVerificationAction({ email });
      setResendState(result);
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Sign in to LIFELOG</h1>
        <p className="text-sm text-ink-secondary">
          Access your private timeline, memories, and daily plans.
        </p>
      </div>

      {localPreviewMode && (
        <Alert variant="info" title="Local Frontend Preview">
          <p>
            No backend connected yet — sign in with any email and password to explore the full UI
            locally, or{' '}
            <Link href="/home" className="font-medium underline">
              enter directly
            </Link>
            .
          </p>
        </Alert>
      )}

      {initialNotice && !serverState?.error && (
        <Alert variant="success">{initialNotice}</Alert>
      )}

      {serverState?.error && (
        <Alert variant="error">
          <p>{serverState.error}</p>
          {serverState.code === 'EMAIL_NOT_CONFIRMED' && (
            <div className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isResending}
                onClick={handleResend}
              >
                {isResending ? 'Sending link...' : 'Resend verification email'}
              </Button>
            </div>
          )}
        </Alert>
      )}

      {resendState?.ok && resendState.message && (
        <Alert variant="success">{resendState.message}</Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <input type="hidden" {...register('next')} />

        <div className="space-y-1.5">
          <Label htmlFor="login-email" required>
            Email
          </Label>
          <Input
            id="login-email"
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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password" required>
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-accent hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
          {errors.password && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <p className="text-center text-sm text-ink-secondary">
        New to LIFELOG?{' '}
        <Link href="/signup" className="font-medium text-accent hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}

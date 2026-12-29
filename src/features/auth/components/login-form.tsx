'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AtSign, Lock } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { LifelogMark } from '@/components/brand/lifelog-logo';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  loginAction,
  resendVerificationAction,
  type ActionResult,
} from '@/features/auth/actions';
import {
  AuthPrivacyNotice,
  SocialAuthButtons,
} from '@/features/auth/components/social-auth-buttons';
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
    <div className="space-y-5">
      <div className="flex flex-col items-center space-y-3 text-center">
        <LifelogMark className="size-12" />
        <h1 className="text-[17px] font-semibold tracking-tight text-ink">
          Sign in or create your lifelog account.
        </h1>
      </div>

      {localPreviewMode && (
        <Alert variant="info" title="Local Frontend Preview">
          <p>
            No backend connected yet — sign in with any email and password to explore locally, or{' '}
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

      <SocialAuthButtons nextPath={nextPath} localPreviewMode={localPreviewMode} />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-2.5">
        <input type="hidden" {...register('next')} />

        <div className="space-y-1">
          <label htmlFor="login-email" className="sr-only">
            Email
          </label>
          <div className="relative">
            <AtSign
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="login-email"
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

        <div className="space-y-1">
          <label htmlFor="login-password" className="sr-only">
            Password
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              hasError={Boolean(errors.password)}
              className="h-10 rounded-lg pl-9 pr-16"
              {...register('password')}
            />
            <Link
              href="/forgot-password"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted hover:text-ink transition-colors"
            >
              Forgot?
            </Link>
          </div>
          {errors.password && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="mt-1 h-10 w-full rounded-lg font-medium"
          disabled={isPending}
        >
          {isPending ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <div className="space-y-2 pt-0.5">
        <p className="text-center text-xs text-ink-secondary">
          New to LIFELOG?{' '}
          <Link
            href="/signup"
            className="font-medium text-ink underline underline-offset-2 hover:text-ink-secondary transition-colors"
          >
            Create an account
          </Link>
        </p>
        <AuthPrivacyNotice />
      </div>
    </div>
  );
}

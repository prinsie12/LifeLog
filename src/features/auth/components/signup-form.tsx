'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AtSign, Eye, EyeOff, Lock, UserRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { LifelogMark } from '@/components/brand/lifelog-logo';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { signUpAction, type ActionResult } from '@/features/auth/actions';
import {
  AuthPrivacyNotice,
  SocialAuthButtons,
} from '@/features/auth/components/social-auth-buttons';
import { signUpSchema, type SignUpInput } from '@/features/auth/schemas';
import { saveLocalPreviewAccount } from '@/lib/workspace/local-auth';

interface SignUpFormProps {
  localPreviewMode?: boolean;
}

export function SignUpForm({ localPreviewMode = false }: SignUpFormProps) {
  const router = useRouter();
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      displayName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = (values: SignUpInput) => {
    setServerState(null);

    if (localPreviewMode) {
      saveLocalPreviewAccount({
        email: values.email,
        displayName: values.displayName || values.email.split('@')[0],
      });
      router.push('/onboarding');
      return;
    }

    startTransition(async () => {
      const result = await signUpAction(values);
      if (result) {
        setServerState(result);
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center space-y-2.5 text-center">
        <LifelogMark className="size-12" />
        <div className="space-y-1">
          <h1 className="text-[17px] font-semibold tracking-tight text-ink">
            Create your account.
          </h1>
          <p className="text-xs text-ink-secondary">Start your LIFELOG journey.</p>
        </div>
      </div>

      {localPreviewMode && (
        <Alert variant="info" title="Local Frontend Preview">
          No backend connected yet — creating an account saves locally in this browser and opens
          Profile Setup.
        </Alert>
      )}

      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}

      <SocialAuthButtons localPreviewMode={localPreviewMode} />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-2.5">
        <div className="space-y-1">
          <label htmlFor="signup-name" className="sr-only">
            Display name
          </label>
          <div className="relative">
            <UserRound
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="signup-name"
              type="text"
              autoComplete="name"
              placeholder="Display name (optional)"
              hasError={Boolean(errors.displayName)}
              className="h-10 rounded-lg pl-9"
              {...register('displayName')}
            />
          </div>
          {errors.displayName && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.displayName.message}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="signup-email" className="sr-only">
            Email
          </label>
          <div className="relative">
            <AtSign
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="signup-email"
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
          <label htmlFor="signup-password" className="sr-only">
            Password
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Password (10+ chars, letter & number)"
              hasError={Boolean(errors.password)}
              className="h-10 rounded-lg pl-9 pr-10"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="signup-confirm" className="sr-only">
            Confirm password
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <Input
              id="signup-confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Confirm your password"
              hasError={Boolean(errors.confirmPassword)}
              className="h-10 rounded-lg pl-9 pr-10"
              {...register('confirmPassword')}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
            >
              {showConfirm ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="mt-1 h-10 w-full rounded-lg font-medium"
          disabled={isPending}
        >
          {isPending ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>

      <div className="space-y-2 pt-0.5">
        <p className="text-center text-xs text-ink-secondary">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-medium text-ink underline underline-offset-2 hover:text-ink-secondary transition-colors"
          >
            Sign In
          </Link>
        </p>
        <AuthPrivacyNotice />
      </div>
    </div>
  );
}

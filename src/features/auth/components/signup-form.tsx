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
import { signUpAction, type ActionResult } from '@/features/auth/actions';
import { signUpSchema, type SignUpInput } from '@/features/auth/schemas';
import { saveLocalPreviewAccount } from '@/lib/workspace/local-auth';

interface SignUpFormProps {
  localPreviewMode?: boolean;
}

export function SignUpForm({ localPreviewMode = false }: SignUpFormProps) {
  const router = useRouter();
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [isPending, startTransition] = React.useTransition();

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
      saveLocalPreviewAccount({ email: values.email, displayName: values.displayName });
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
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Create your LIFELOG</h1>
        <p className="text-sm text-ink-secondary">
          {localPreviewMode
            ? 'Set up a local frontend profile and step through onboarding to inspect the UI.'
            : 'Start your private chronological timeline. Email verification is required.'}
        </p>
      </div>

      {localPreviewMode && (
        <Alert variant="info" title="Local Frontend Preview">
          No backend connected yet — creating an account saves locally in this browser and opens the
          Profile Setup onboarding flow.
        </Alert>
      )}

      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="signup-name" required>
            Display name
          </Label>
          <Input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="How LIFELOG should greet you"
            hasError={Boolean(errors.displayName)}
            {...register('displayName')}
          />
          {errors.displayName && (
            <p className="text-xs text-status-danger" role="alert">
              {errors.displayName.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-email" required>
            Email
          </Label>
          <Input
            id="signup-email"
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
          <Label htmlFor="signup-password" required>
            Password
          </Label>
          <Input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 10 characters with a letter and number"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
          {errors.password ? (
            <p className="text-xs text-status-danger" role="alert">
              {errors.password.message}
            </p>
          ) : (
            <p className="text-xs text-ink-muted">
              Minimum 10 characters, including at least one letter and one number.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="signup-confirm" required>
            Confirm password
          </Label>
          <Input
            id="signup-confirm"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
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
          {isPending ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

      <p className="text-center text-sm text-ink-secondary">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

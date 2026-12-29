'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { AtSign, Check, Copy, MailCheck, RefreshCw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  checkEmailVerificationStatusAction,
  resendVerificationAction,
  type ActionResult,
} from '@/features/auth/actions';
import {
  resendVerificationSchema,
  type ResendVerificationInput,
} from '@/features/auth/schemas';

interface VerifyEmailPanelProps {
  initialEmail?: string;
}

export function VerifyEmailPanel({ initialEmail }: VerifyEmailPanelProps) {
  const router = useRouter();
  const [serverState, setServerState] = React.useState<ActionResult | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [isChecking, startCheckingTransition] = React.useTransition();

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ResendVerificationInput>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: {
      email: initialEmail ?? '',
    },
  });

  const handleCopyEmail = async () => {
    const value = (initialEmail || getValues('email') || '').trim();
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable; ignore safely
    }
  };

  const onSubmit = (values: ResendVerificationInput) => {
    setServerState(null);
    setStatusMessage(null);
    startTransition(async () => {
      const result = await resendVerificationAction(values);
      setServerState(result);
    });
  };

  const handleCheckVerified = () => {
    setServerState(null);
    setStatusMessage(null);
    startCheckingTransition(async () => {
      const result = await checkEmailVerificationStatusAction();
      if (result.verified) {
        if (result.onboardingCompleted) {
          router.push('/home');
        } else {
          router.push('/auth/confirmed?verified=1&next=/onboarding');
        }
        return;
      }
      setStatusMessage(result.message);
    });
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2.5 text-center">
        <div className="mx-auto inline-flex size-14 items-center justify-center rounded-full border border-line-strong bg-surface-muted text-ink">
          <MailCheck className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-ink">Verify your email</h1>
        <p className="text-xs leading-relaxed text-ink-secondary">
          We&apos;ve sent a verification link to your email address.
        </p>
      </div>

      {initialEmail && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3.5 py-2.5">
          <span className="truncate font-mono text-xs font-medium text-ink">{initialEmail}</span>
          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            aria-label="Copy registered email"
            className="inline-flex shrink-0 items-center gap-1 rounded border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="size-3" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      )}

      <p className="text-center text-xs text-ink-muted">
        Check your inbox and open the link to continue.
      </p>

      {serverState?.ok && serverState.message && (
        <Alert variant="success">{serverState.message}</Alert>
      )}
      {serverState?.error && <Alert variant="error">{serverState.error}</Alert>}
      {statusMessage && <Alert variant="info">{statusMessage}</Alert>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-2.5">
        {!initialEmail && (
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
        )}

        <Button
          type="submit"
          variant="outline"
          className="h-10 w-full rounded-lg bg-canvas font-medium"
          disabled={isPending}
        >
          {isPending ? 'Sending...' : 'Resend Email'}
        </Button>

        <Button
          type="button"
          variant="primary"
          className="h-10 w-full rounded-lg font-medium"
          disabled={isChecking}
          onClick={handleCheckVerified}
        >
          <RefreshCw
            className={isChecking ? 'size-3.5 animate-spin' : 'size-3.5'}
            aria-hidden="true"
          />
          <span>{isChecking ? 'Checking status...' : "I've verified my email"}</span>
        </Button>
      </form>

      <p className="text-center text-xs text-ink-secondary">
        Already confirmed on another device?{' '}
        <Link
          href="/login"
          className="font-medium text-ink underline underline-offset-2 hover:text-ink-secondary transition-colors"
        >
          Sign In
        </Link>
      </p>
    </div>
  );
}

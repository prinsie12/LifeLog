'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRight, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StepEmblem } from '@/features/onboarding/components/onboarding-illustrations';
import { sanitizeNextPath } from '@/lib/security/routes';

function readHashError(): string | null {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash) return null;
  const params = new URLSearchParams(rawHash);
  const errorDesc = params.get('error_description') || params.get('error');
  return errorDesc ? errorDesc.replace(/\+/g, ' ') : null;
}

const emptySubscribe = () => () => {};

function AuthConfirmedContent() {
  const searchParams = useSearchParams();
  const initialHashError = React.useSyncExternalStore(
    emptySubscribe,
    readHashError,
    () => null
  );
  const [capturedError] = React.useState<string | null>(initialHashError);
  const hashError = capturedError ?? initialHashError;

  const isBackendVerified = searchParams.get('verified') === '1';
  const safeNext = sanitizeNextPath(searchParams.get('next'));
  const continueHref = isBackendVerified ? safeNext : '/login?verified=1';

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-5 py-12">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-line bg-canvas p-7 sm:p-9 text-center">
        {hashError ? (
          <div className="space-y-3">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-status-danger-border bg-status-danger-bg text-status-danger">
              <AlertTriangle className="size-7" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-ink">
              Link expired or already used
            </h1>
            <p className="text-xs leading-relaxed text-ink-secondary">
              {hashError}. If you already confirmed your email earlier, you can sign in right away
              with your password.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <StepEmblem kind="verified" />
            <h1 className="text-2xl font-bold tracking-tight text-ink">Email verified!</h1>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Your account is now ready to set up.
            </p>
          </div>
        )}

        <div className="space-y-3 pt-2">
          <Link href={continueHref} className="block">
            <Button type="button" size="lg" className="h-11 w-full rounded-lg font-medium">
              <span>{hashError ? 'Return to Sign In' : 'Continue'}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </Link>

          <div className="flex items-start gap-2.5 rounded-lg border border-line bg-surface p-3.5 text-left text-xs text-ink-secondary">
            <Smartphone className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <p>
              Using <span className="font-medium text-ink">Expo Go</span>? Switch back to the
              LIFELOG app and sign in with your email and password to continue setup.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function AuthConfirmedPage() {
  return (
    <React.Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-surface px-5 py-12" />
      }
    >
      <AuthConfirmedContent />
    </React.Suspense>
  );
}

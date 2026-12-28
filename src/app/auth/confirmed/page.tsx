'use client';

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertTriangle, ArrowRight, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';

function readHashError(): string | null {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash.replace(/^#/, '');
  if (!rawHash) return null;
  const params = new URLSearchParams(rawHash);
  const errorDesc = params.get('error_description') || params.get('error');
  return errorDesc ? errorDesc.replace(/\+/g, ' ') : null;
}

const emptySubscribe = () => () => {};

export default function AuthConfirmedPage() {
  const initialHashError = React.useSyncExternalStore(
    emptySubscribe,
    readHashError,
    () => null
  );
  const [capturedError] = React.useState<string | null>(initialHashError);
  const hashError = capturedError ?? initialHashError;

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    // Clear sensitive hash fragments from browser address bar & history
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-line bg-surface p-6 sm:p-8">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            {hashError ? '01 — VERIFICATION NOTICE' : '01 — EMAIL VERIFIED'}
          </p>
          <div className="flex items-center gap-2.5">
            {hashError ? (
              <AlertTriangle className="size-5 shrink-0 text-status-danger" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-5 shrink-0 text-ink" aria-hidden="true" />
            )}
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {hashError ? 'Link expired or already used' : 'Your LIFELOG account is verified'}
            </h1>
          </div>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {hashError
              ? `${hashError}. If you already confirmed your email earlier, you can sign in right away with your password.`
              : 'Your email address is confirmed. You can switch back to the LIFELOG app on your phone and sign in, or continue in this browser.'}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <Link href="/login?verified=1" className="block">
            <Button type="button" className="w-full">
              Sign in on Web
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </Link>

          <div className="flex items-start gap-2.5 rounded-lg border border-line bg-canvas p-3.5 text-xs text-ink-secondary">
            <Smartphone className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <p>
              Using <span className="font-medium text-ink">Expo Go</span>? Simply switch back to
              the LIFELOG app and tap <span className="font-medium text-ink">Sign in</span> with
              your email and password.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

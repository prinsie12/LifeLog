'use client';

import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { cn } from '@/lib/utilities/cn';

export function ToastViewport() {
  const { toasts, dismissToast } = useWorkspace();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 lg:bottom-6 lg:right-6"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={cn(
            'flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm bg-surface-elevated',
            toast.variant === 'success' && 'border-status-success-border text-ink',
            toast.variant === 'info' && 'border-line-strong text-ink',
            toast.variant === 'error' && 'border-status-danger-border text-status-danger'
          )}
        >
          {toast.variant === 'success' && (
            <CheckCircle2 className="size-4 shrink-0 text-status-success" aria-hidden="true" />
          )}
          {toast.variant === 'info' && (
            <Info className="size-4 shrink-0 text-accent" aria-hidden="true" />
          )}
          {toast.variant === 'error' && (
            <AlertCircle className="size-4 shrink-0 text-status-danger" aria-hidden="true" />
          )}
          <span className="flex-1 text-xs font-medium">{toast.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

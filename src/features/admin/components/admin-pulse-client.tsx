'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Play, RefreshCw, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function AdminPulseClient({ inactivePushCount }: { inactivePushCount: number }) {
  const router = useRouter();
  const [busyAction, setBusyAction] = React.useState<'trigger' | 'cleanup' | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleManualTrigger = async () => {
    setFeedback(null);
    setBusyAction('trigger');
    try {
      const response = await fetch('/api/admin/pulse/trigger', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const json = (await response.json().catch(() => ({}))) as {
        error?: string;
        result?: {
          claimedCount?: number;
          processedCount?: number;
          deferredCount?: number;
          failedCount?: number;
        };
      };

      if (!response.ok) {
        setFeedback({
          variant: 'error',
          text: json.error ?? 'Failed to invoke lifelog-pulse worker.',
        });
        return;
      }

      const r = json.result ?? {};
      setFeedback({
        variant: 'success',
        text: `LIFE PULSE worker completed: ${r.claimedCount ?? 0} claimed, ${r.processedCount ?? 0} processed, ${r.deferredCount ?? 0} deferred, ${r.failedCount ?? 0} failed.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: 'error',
        text: 'Network error while invoking LIFE PULSE worker.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCleanupSubscriptions = async () => {
    setFeedback(null);
    setBusyAction('cleanup');
    try {
      const response = await fetch('/api/admin/pulse/cleanup-push', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const json = (await response.json().catch(() => ({}))) as {
        error?: string;
        removedCount?: number;
      };

      if (!response.ok) {
        setFeedback({
          variant: 'error',
          text: json.error ?? 'Failed to clean up inactive push subscriptions.',
        });
        return;
      }

      setFeedback({
        variant: 'success',
        text: `Removed ${json.removedCount ?? 0} inactive push subscription record(s).`,
      });
      router.refresh();
    } catch {
      setFeedback({
        variant: 'error',
        text: 'Network error while cleaning up push subscriptions.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-ink">Manual Worker &amp; Push Maintenance</p>
          <p className="text-xs text-ink-secondary">
            Trigger an immediate batch of the cloud LIFE PULSE worker or purge expired Web Push
            endpoints. Every execution is logged to the admin audit trail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={busyAction !== null}
            onClick={() => void handleManualTrigger()}
          >
            {busyAction === 'trigger' ? (
              <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="size-3.5" aria-hidden="true" />
            )}
            <span>Run LIFE PULSE Now</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busyAction !== null || inactivePushCount === 0}
            onClick={() => void handleCleanupSubscriptions()}
          >
            {busyAction === 'cleanup' ? (
              <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="size-3.5" aria-hidden="true" />
            )}
            <span>Cleanup Expired Push ({inactivePushCount})</span>
          </Button>
        </div>
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.text}</Alert>}
    </div>
  );
}

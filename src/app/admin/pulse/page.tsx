import { Badge } from '@/components/ui/badge';
import { AdminPulseClient } from '@/features/admin/components/admin-pulse-client';
import { getAdminPulseMonitorData } from '@/services/admin/metrics';

export const dynamic = 'force-dynamic';

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

function formatDurationMs(startedAt: string, finishedAt: string | null): string {
  if (!finishedAt) return 'running';
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function outcomeLabel(key: string): string {
  return key.replace(/_/g, ' ');
}

export default async function AdminPulseMonitorPage() {
  const data = await getAdminPulseMonitorData();
  const outcomeEntries = Object.entries(data.deliveryBreakdown7d).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      <header className="space-y-1 border-b border-line pb-5">
        <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
          03 — LIFE PULSE Worker &amp; Push Monitor
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Scheduler &amp; Delivery Health
        </h1>
        <p className="text-sm text-ink-secondary">
          Durable background reminder execution telemetry, 7-day delivery outcomes, and Web Push
          subscription health. Reminder titles and user content are never queried.
        </p>
      </header>

      {/* Top KPI Cards */}
      <section aria-label="LIFE PULSE summary metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Scheduled Reminders
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {data.activeScheduledReminders}
          </p>
          <p className="text-xs text-ink-secondary">Waiting for next execution window</p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Snoozed Reminders
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">{data.snoozedReminders}</p>
          <p className="text-xs text-ink-secondary">Deferred by user snooze action</p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Web Push Endpoints
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {data.pushSubscriptions.active}
          </p>
          <p className="text-xs text-ink-secondary">
            Active · {data.pushSubscriptions.inactive} inactive / expired
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            7-Day Delivery Logs
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">{data.totalDeliveries7d}</p>
          <p className="text-xs text-ink-secondary">Recorded across in-app &amp; Web Push</p>
        </div>
      </section>

      {/* Manual Controls */}
      <AdminPulseClient inactivePushCount={data.pushSubscriptions.inactive} />

      {/* 7-Day Delivery Breakdown */}
      <section aria-labelledby="delivery-breakdown-heading" className="space-y-3">
        <h2
          id="delivery-breakdown-heading"
          className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
        >
          7-Day Delivery Outcome Breakdown
        </h2>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {outcomeEntries.map(([outcome, count]) => (
            <div key={outcome} className="rounded-xl border border-line bg-surface p-3.5 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted truncate">
                {outcomeLabel(outcome)}
              </p>
              <p className="text-xl font-bold tracking-tight text-ink">{count}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Scheduler Runs Table */}
      <section aria-labelledby="scheduler-runs-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="scheduler-runs-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
          >
            Recent Scheduler Runs (Latest {data.runs.length})
          </h2>
          <span className="font-mono text-[11px] text-ink-muted">pulse_scheduler_runs</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-canvas font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Started (UTC)</th>
                <th className="px-4 py-3">Trigger</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Claimed</th>
                <th className="px-4 py-3 text-right">Processed</th>
                <th className="px-4 py-3 text-right">Deferred</th>
                <th className="px-4 py-3 text-right">Retried</th>
                <th className="px-4 py-3 text-right">Failed</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-4 py-3">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.runs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-ink-muted">
                    No scheduler runs recorded yet. Use &ldquo;Run LIFE PULSE Now&rdquo; above or
                    wait for pg_cron.
                  </td>
                </tr>
              ) : (
                data.runs.map((run) => (
                  <tr key={run.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 font-mono text-[11px] text-ink whitespace-nowrap">
                      {formatUtcTimestamp(run.startedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                      {run.triggerSource}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          run.status === 'failed'
                            ? 'danger'
                            : run.status === 'completed' || run.status === 'succeeded'
                              ? 'success'
                              : 'neutral'
                        }
                      >
                        {run.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink">
                      {run.claimedCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink">
                      {run.processedCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-secondary">
                      {run.deferredCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-secondary">
                      {run.retriedCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-secondary">
                      {run.failedCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-muted whitespace-nowrap">
                      {formatDurationMs(run.startedAt, run.finishedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-muted max-w-xs truncate">
                      {run.errorMessage ?? '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

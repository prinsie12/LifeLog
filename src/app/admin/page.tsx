import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getAdminOverviewData } from '@/services/admin/metrics';

export const dynamic = 'force-dynamic';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUtcTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export default async function AdminOverviewPage() {
  const data = await getAdminOverviewData();
  const { kpis, health, systemSettings, recentRuns, recentAudits } = data;

  const healthItems = [
    {
      label: 'PostgreSQL & RLS',
      ok: health.postgresOk,
      detail: health.postgresOk ? 'Connected & healthy' : 'Query error detected',
    },
    {
      label: 'LIFE PULSE Scheduler',
      ok: Boolean(health.lastPulseRunAt && health.lastPulseStatus !== 'failed'),
      detail: health.lastPulseRunAt
        ? `Last run: ${formatUtcTimestamp(health.lastPulseRunAt)}`
        : 'No scheduler runs recorded yet',
    },
    {
      label: 'Web Push (VAPID)',
      ok: health.vapidConfigured,
      detail: health.vapidConfigured ? 'Keys configured server-side' : 'VAPID keys missing',
    },
    {
      label: 'AI Provider',
      ok: health.aiProviderConfigured,
      detail: health.aiProviderConfigured
        ? `${health.aiProviderName} · ${health.aiModelName}`
        : 'Not configured (core app unaffected)',
    },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            01 — Operations Overview
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            LIFELOG System Operations
          </h1>
          <p className="text-sm text-ink-secondary">
            Live infrastructure health, aggregate usage counts, and audited operational controls.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink-secondary">
          <ShieldCheck className="size-3.5 text-ink" aria-hidden="true" />
          <span>Privacy Firewall Active</span>
        </div>
      </header>

      {/* Primary KPI Grid */}
      <section aria-label="Key metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Accounts
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">{kpis.totalUsers}</p>
          <p className="text-xs text-ink-secondary">
            {kpis.verifiedUsers} verified · {kpis.onboardedUsers} onboarded · {kpis.adminUsers}{' '}
            admin
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Active Reminders
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">{kpis.activeReminders}</p>
          <p className="text-xs text-ink-secondary">Scheduled &amp; snoozed in LIFE PULSE</p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Private Storage
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {formatBytes(kpis.totalStorageBytes)}
          </p>
          <p className="text-xs text-ink-secondary">
            Across {kpis.totalEntriesCount} timeline entries
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            AI Requests (24h)
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">{kpis.aiRequests24h}</p>
          <p className="text-xs text-ink-secondary">
            {kpis.aiTokens24h.toLocaleString()} tokens · Limit {systemSettings.aiDailyLimitDefault}/day
          </p>
        </div>
      </section>

      {/* Infrastructure Health Strip */}
      <section aria-labelledby="health-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="health-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
          >
            02 — Infrastructure Health
          </h2>
          <Link
            href="/admin/settings"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline"
          >
            Platform controls
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {healthItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-line bg-surface p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">{item.label}</p>
                {item.ok ? (
                  <CheckCircle2 className="size-4 shrink-0 text-ink" aria-hidden="true" />
                ) : (
                  <XCircle className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                )}
              </div>
              <p className="font-mono text-[11px] text-ink-secondary break-words">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Two-Column Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent LIFE PULSE Worker Runs */}
        <section aria-labelledby="recent-pulse-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="recent-pulse-heading"
              className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
            >
              03 — Recent LIFE PULSE Runs
            </h2>
            <Link
              href="/admin/pulse"
              className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline"
            >
              Full monitor
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {recentRuns.length === 0 ? (
              <p className="p-5 text-xs text-ink-muted">No scheduler runs recorded yet.</p>
            ) : (
              recentRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge variant={run.status === 'failed' ? 'danger' : 'neutral'}>
                        {run.status}
                      </Badge>
                      <span className="font-mono text-[11px] text-ink-secondary">
                        {run.triggerSource}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-ink-muted">
                      {formatUtcTimestamp(run.startedAt)}
                    </p>
                  </div>
                  <div className="text-right font-mono text-[11px] text-ink-secondary shrink-0">
                    <p>
                      {run.processedCount}/{run.claimedCount} proc
                    </p>
                    <p className="text-ink-muted">
                      {run.deferredCount} def · {run.failedCount} fail
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Admin Audit Log */}
        <section aria-labelledby="recent-audit-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="recent-audit-heading"
              className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
            >
              04 — Recent Admin Audit Events
            </h2>
            <Link
              href="/admin/settings"
              className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline"
            >
              Full audit log
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {recentAudits.length === 0 ? (
              <p className="p-5 text-xs text-ink-muted">
                No admin actions recorded yet. Every mutating operation logs here automatically.
              </p>
            ) : (
              recentAudits.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-mono text-xs font-semibold text-ink">{log.action}</p>
                    <p className="truncate text-[11px] text-ink-muted">
                      by {log.adminEmail}
                      {log.targetEmail ? ` → ${log.targetEmail}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] text-ink-muted">
                    {formatUtcTimestamp(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

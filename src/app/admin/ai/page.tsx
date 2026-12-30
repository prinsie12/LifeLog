import Link from 'next/link';
import { CheckCircle2, Cpu, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utilities/cn';
import { getAdminAiOpsData } from '@/services/admin/metrics';

export const dynamic = 'force-dynamic';

const WINDOW_OPTIONS: Array<{ days: 1 | 7 | 30; label: string }> = [
  { days: 1, label: '24 Hours' },
  { days: 7, label: '7 Days' },
  { days: 30, label: '30 Days' },
];

function parseWindowDays(raw: string | undefined): 1 | 7 | 30 {
  if (raw === '1') return 1;
  if (raw === '30') return 30;
  return 7;
}

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

export default async function AdminAiOpsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const params = await searchParams;
  const windowDays = parseWindowDays(params.days);
  const data = await getAdminAiOpsData(windowDays);

  const nonSuccessCount = data.totals.failed + data.totals.blocked;
  const successRate =
    data.totals.requests > 0
      ? Math.round((data.totals.succeeded / data.totals.requests) * 100)
      : 100;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            04 — AI Operations &amp; Cost Monitor
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            AI Telemetry &amp; Token Usage
          </h1>
          <p className="text-sm text-ink-secondary">
            Aggregate token volume, latency, and error codes from <code className="font-mono text-xs">ai_usage_logs</code>.
            User prompts, voice audio, and personal memories are never stored or visible here.
          </p>
        </div>

        <nav aria-label="Time window" className="inline-flex rounded-lg border border-line bg-surface p-1">
          {WINDOW_OPTIONS.map((opt) => {
            const active = opt.days === windowDays;
            return (
              <Link
                key={opt.days}
                href={`/admin/ai?days=${opt.days}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                )}
              >
                {opt.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Provider Configuration Strip */}
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink">
            <Cpu className="size-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-ink">Server-Side AI Provider</p>
              {data.providerStatus.configured ? (
                <Badge variant="success">Configured</Badge>
              ) : (
                <Badge variant="warning">Unconfigured</Badge>
              )}
            </div>
            <p className="font-mono text-xs text-ink-secondary">
              {data.providerStatus.configured
                ? `${data.providerStatus.provider ?? 'provider'} · ${data.providerStatus.model ?? 'default model'}`
                : 'Set AI_PROVIDER and AI_API_KEY in server environment variables to enable AI services.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[11px] text-ink-muted">
          {data.providerStatus.configured ? (
            <CheckCircle2 className="size-4 text-ink" aria-hidden="true" />
          ) : (
            <XCircle className="size-4 text-ink-muted" aria-hidden="true" />
          )}
          <span>Server-only credentials · Never sent to clients</span>
        </div>
      </section>

      {/* Summary KPI Grid */}
      <section aria-label="AI usage summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Requests ({windowDays}d)
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {data.totals.requests.toLocaleString()}
          </p>
          <p className="text-xs text-ink-secondary">
            {data.totals.succeeded} ok · {data.totals.blocked} blocked · {data.totals.failed} failed
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Total Tokens
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {data.totals.totalTokens.toLocaleString()}
          </p>
          <p className="text-xs text-ink-secondary">
            {data.totals.promptTokens.toLocaleString()} in ·{' '}
            {data.totals.completionTokens.toLocaleString()} out
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Average Latency
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {data.totals.avgLatencyMs} ms
          </p>
          <p className="text-xs text-ink-secondary">End-to-end provider response time</p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4 space-y-1">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            Success Rate
          </p>
          <p className="text-2xl font-bold tracking-tight text-ink">{successRate}%</p>
          <p className="text-xs text-ink-secondary">
            {nonSuccessCount} non-success event(s) in window
          </p>
        </div>
      </section>

      {/* Breakdown Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="by-operation-heading" className="space-y-3">
          <h2
            id="by-operation-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
          >
            Usage by Operation
          </h2>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvas font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Operation</th>
                  <th className="px-4 py-3 text-right">Req</th>
                  <th className="px-4 py-3 text-right">Tokens</th>
                  <th className="px-4 py-3 text-right">Avg ms</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.byOperation.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                      No AI operations recorded in the last {windowDays} day(s).
                    </td>
                  </tr>
                ) : (
                  data.byOperation.map((row) => (
                    <tr key={row.operation} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 font-mono text-[11px] font-medium text-ink">
                        {row.operation}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-secondary">
                        {row.requests}
                        {row.failed > 0 ? ` (${row.failed} err)` : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-ink">
                        {row.totalTokens.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-muted">
                        {row.avgLatencyMs}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="by-model-heading" className="space-y-3">
          <h2
            id="by-model-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
          >
            Usage by Provider &amp; Model
          </h2>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvas font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Req</th>
                  <th className="px-4 py-3 text-right">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.byModel.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                      No model usage recorded in this window.
                    </td>
                  </tr>
                ) : (
                  data.byModel.map((row) => (
                    <tr
                      key={`${row.provider}::${row.model}`}
                      className="hover:bg-surface-muted/40"
                    >
                      <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                        {row.provider}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] font-medium text-ink">
                        {row.model}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-secondary">
                        {row.requests}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-ink">
                        {row.totalTokens.toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Recent Errors & Quota Blocks */}
      <section aria-labelledby="ai-errors-heading" className="space-y-3">
        <h2
          id="ai-errors-heading"
          className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
        >
          Recent Errors &amp; Policy Blocks (Non-Content Metadata)
        </h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-canvas font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Timestamp (UTC)</th>
                <th className="px-4 py-3">Operation</th>
                <th className="px-4 py-3">Provider / Model</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Error Code</th>
                <th className="px-4 py-3 text-right">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.recentErrors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-ink-muted">
                    No failed or blocked AI requests recorded in the last {windowDays} day(s).
                  </td>
                </tr>
              ) : (
                data.recentErrors.map((err) => (
                  <tr key={err.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 font-mono text-[11px] text-ink whitespace-nowrap">
                      {formatUtcTimestamp(err.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink">{err.operation}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                      {err.provider} · {err.model}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={err.status === 'blocked' ? 'warning' : 'danger'}>
                        {err.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                      {err.errorCode ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-muted">
                      {err.latencyMs} ms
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

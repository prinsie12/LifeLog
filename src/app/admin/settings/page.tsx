import { Badge } from '@/components/ui/badge';
import { AdminSettingsClient } from '@/features/admin/components/admin-settings-client';
import { getAdminAuditLogs } from '@/services/admin/metrics';
import { getSystemSettings } from '@/services/admin/system-settings';

export const dynamic = 'force-dynamic';

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

function summarizeMetadata(meta: Record<string, unknown>): string {
  const entries = Object.entries(meta);
  if (entries.length === 0) return '—';
  return entries
    .map(([k, v]) => `${k}=${typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

export default async function AdminSettingsPage() {
  const [settings, auditLogs] = await Promise.all([getSystemSettings(), getAdminAuditLogs(50)]);

  return (
    <div className="space-y-8">
      <header className="space-y-1 border-b border-line pb-5">
        <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
          05 — Platform Controls &amp; Audit Trail
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          System Settings &amp; Immutable Audit Log
        </h1>
        <p className="text-sm text-ink-secondary">
          Configure server-enforced kill-switches, registration access, and AI daily quotas. All
          mutating admin operations are appended to <code className="font-mono text-xs">admin_audit_logs</code>.
        </p>
      </header>

      <section aria-labelledby="platform-controls-heading" className="space-y-3">
        <h2
          id="platform-controls-heading"
          className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
        >
          Live Platform Controls
        </h2>
        <AdminSettingsClient initialSettings={settings} />
      </section>

      <section aria-labelledby="audit-log-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="audit-log-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted"
          >
            Immutable Admin Audit Log (Latest {auditLogs.length})
          </h2>
          <Badge variant="neutral">Append-only · Server writes only</Badge>
        </div>

        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-canvas font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Timestamp (UTC)</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Target Account</th>
                <th className="px-4 py-3">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                    No admin actions recorded yet. Changes saved above or in Users / LIFE PULSE will
                    appear here automatically.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 font-mono text-[11px] text-ink whitespace-nowrap">
                      {formatUtcTimestamp(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-ink whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                      {log.adminEmail}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                      {log.targetEmail ?? '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ink-muted max-w-md truncate">
                      {summarizeMetadata(log.metadata)}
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

import { ShieldCheck } from 'lucide-react';
import { AdminUsersClient } from '@/features/admin/components/admin-users-client';
import { requireAdminPageSession } from '@/lib/security/admin-auth';
import { listAdminUsers } from '@/services/admin/users';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const [admin, users] = await Promise.all([requireAdminPageSession(), listAdminUsers()]);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-ink-muted">Admin</span>
          <span className="text-ink-muted" aria-hidden="true">
            &rsaquo;
          </span>
          <h1 className="font-semibold tracking-tight text-ink">Users Monitoring</h1>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-secondary">
          <ShieldCheck className="size-3.5 text-ink" aria-hidden="true" />
          <span>Aggregate usage counts only · Private memories hidden</span>
        </div>
      </header>

      <AdminUsersClient initialUsers={users} currentAdminId={admin.id} />
    </div>
  );
}

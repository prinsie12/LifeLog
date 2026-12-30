import { AdminUsersClient } from '@/features/admin/components/admin-users-client';
import { requireAdminPageSession } from '@/lib/security/admin-auth';
import { listAdminUsers } from '@/services/admin/users';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const [admin, users] = await Promise.all([requireAdminPageSession(), listAdminUsers()]);

  return (
    <div className="space-y-6">
      <header className="space-y-1 border-b border-line pb-5">
        <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
          02 — User Support Directory
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Accounts &amp; Access</h1>
        <p className="text-sm text-ink-secondary">
          Manage verification, suspension, and admin privileges. Personal memories, notes, and media
          files remain strictly private and invisible here.
        </p>
      </header>

      <AdminUsersClient initialUsers={users} currentAdminId={admin.id} />
    </div>
  );
}

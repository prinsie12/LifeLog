import { AdminShell } from '@/features/admin/components/admin-shell';
import { requireAdminPageSession } from '@/lib/security/admin-auth';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const admin = await requireAdminPageSession();
  return <AdminShell adminEmail={admin.email}>{children}</AdminShell>;
}

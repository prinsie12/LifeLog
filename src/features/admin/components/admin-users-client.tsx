'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Mail, Search, Shield, ShieldOff, UserCheck, UserX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AdminUserAction, AdminUserDirectoryItem } from '@/services/admin/users';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminUsersClient({
  initialUsers,
  currentAdminId,
}: {
  initialUsers: AdminUserDirectoryItem[];
  currentAdminId: string;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialUsers;
    return initialUsers.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
  }, [initialUsers, query]);

  const runAction = async (targetUserId: string, action: AdminUserAction) => {
    setFeedback(null);
    setBusyId(`${targetUserId}:${action}`);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(targetUserId)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        setFeedback({ variant: 'error', text: json.error ?? 'Admin action failed.' });
        return;
      }
      setFeedback({ variant: 'success', text: json.message ?? 'Action completed.' });
      router.refresh();
    } catch {
      setFeedback({ variant: 'error', text: 'Network error while executing admin action.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, or user ID..."
            className="pl-9"
          />
        </div>
        <p className="font-mono text-xs text-ink-muted">
          Showing {filtered.length} of {initialUsers.length} accounts (aggregate counts only)
        </p>
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.text}</Alert>}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-line bg-canvas font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="px-4 py-3">Account</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Usage (Counts Only)</th>
              <th className="px-4 py-3">Timezone / Last Sign-In</th>
              <th className="px-4 py-3 text-right">Support Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                  No accounts match your search.
                </td>
              </tr>
            ) : (
              filtered.map((user) => {
                const isSelf = user.id === currentAdminId;
                return (
                  <tr key={user.id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3.5 align-top">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-ink">{user.displayName}</p>
                          {user.role === 'admin' && <Badge variant="accent">Admin</Badge>}
                          {isSelf && <Badge variant="neutral">You</Badge>}
                        </div>
                        <p className="font-mono text-[11px] text-ink-secondary">{user.email}</p>
                        <p className="font-mono text-[10px] text-ink-muted">{user.id}</p>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                          {user.emailVerified ? 'Verified' : 'Unverified'}
                        </Badge>
                        <Badge variant={user.onboardingCompleted ? 'neutral' : 'warning'}>
                          {user.onboardingCompleted ? 'Onboarded' : 'Pending setup'}
                        </Badge>
                        {user.suspended && <Badge variant="danger">Suspended</Badge>}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top font-mono text-[11px] text-ink-secondary">
                      <p>{user.entriesCount} entries</p>
                      <p>{user.remindersCount} reminders</p>
                      <p className="text-ink-muted">
                        {user.attachmentsCount} files · {formatBytes(user.storageBytes)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 align-top font-mono text-[11px] text-ink-secondary">
                      <p>{user.timezone}</p>
                      <p className="text-ink-muted">
                        {user.lastSignInAt
                          ? user.lastSignInAt.replace('T', ' ').slice(0, 16) + 'Z'
                          : 'Never signed in'}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {!user.emailVerified && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => void runAction(user.id, 'resend_verification')}
                          >
                            <Mail className="size-3.5" aria-hidden="true" />
                            Resend
                          </Button>
                        )}

                        {!isSelf && (
                          <>
                            <Button
                              type="button"
                              variant={user.suspended ? 'outline' : 'destructive'}
                              size="sm"
                              disabled={busyId !== null}
                              onClick={() =>
                                void runAction(user.id, user.suspended ? 'unsuspend' : 'suspend')
                              }
                            >
                              {user.suspended ? (
                                <UserCheck className="size-3.5" aria-hidden="true" />
                              ) : (
                                <UserX className="size-3.5" aria-hidden="true" />
                              )}
                              {user.suspended ? 'Unsuspend' : 'Suspend'}
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busyId !== null}
                              onClick={() =>
                                void runAction(
                                  user.id,
                                  user.role === 'admin' ? 'revoke_admin' : 'grant_admin'
                                )
                              }
                            >
                              {user.role === 'admin' ? (
                                <ShieldOff className="size-3.5" aria-hidden="true" />
                              ) : (
                                <Shield className="size-3.5" aria-hidden="true" />
                              )}
                              {user.role === 'admin' ? 'Revoke Admin' : 'Make Admin'}
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Ban,
  CheckCircle2,
  Clock3,
  Globe,
  Mail,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  User,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { AdminUserAction, AdminUserDirectoryItem } from '@/services/admin/users';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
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

  const summary = React.useMemo(() => {
    const total = initialUsers.length;
    const admins = initialUsers.filter((u) => u.role === 'admin').length;
    const activeVerified = initialUsers.filter((u) => u.emailVerified && !u.suspended).length;
    const pendingOrSuspended = initialUsers.filter((u) => !u.emailVerified || u.suspended).length;
    return { total, admins, activeVerified, pendingOrSuspended };
  }, [initialUsers]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialUsers;
    return initialUsers.filter((u) => {
      const statusText = u.suspended
        ? 'suspended'
        : u.emailVerified
          ? u.onboardingCompleted
            ? 'active verified'
            : 'verified setup'
          : 'pending unverified';
      return (
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.timezone.toLowerCase().includes(q) ||
        statusText.includes(q)
      );
    });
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
    <div className="space-y-3.5">
      {/* Top 3 Compact Horizontal KPI Tiles */}
      <section aria-label="User directory metrics" className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-xl border border-line bg-surface px-4 py-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink">
            <Users className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-muted">Total Accounts</p>
            <p className="text-base font-bold tracking-tight text-ink tabular-nums">
              {summary.total.toLocaleString()}
              <span className="ml-2 text-xs font-normal text-ink-muted">
                · {summary.admins} admin
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-xl border border-line bg-surface px-4 py-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-status-success-border bg-status-success-bg text-status-success">
            <CheckCircle2 className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-muted">Verified &amp; Active</p>
            <p className="text-base font-bold tracking-tight text-ink tabular-nums">
              {summary.activeVerified.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-xl border border-line bg-surface px-4 py-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-status-warning-border bg-status-warning-bg text-status-warning">
            <Clock3 className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-muted">Pending / Suspended</p>
            <p className="text-base font-bold tracking-tight text-ink tabular-nums">
              {summary.pendingOrSuspended.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      {/* Full-Width Search Bar */}
      <div className="relative w-full">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search users by name, email, role, timezone, status..."
          aria-label="Search users"
          className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-24 text-sm text-ink placeholder:text-ink-muted transition-colors focus:border-line-strong focus:outline-none"
        />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="rounded p-0.5 text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            {filtered.length}/{initialUsers.length}
          </span>
        </div>
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.text}</Alert>}

      {/* Full-Width Spacious Data Table */}
      <div className="flex min-h-[calc(100dvh-290px)] flex-col overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-surface-muted/40 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Timezone</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3 text-right">Usage</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-ink-muted">
                    No user accounts match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((user) => {
                  const isSelf = user.id === currentAdminId;

                  return (
                    <tr
                      key={user.id}
                      className="transition-colors hover:bg-surface-muted/40"
                    >
                      {/* USER */}
                      <td className="px-5 py-3.5 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink-secondary">
                            <User className="size-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-semibold text-ink">
                                {user.displayName}
                              </span>
                              {isSelf && (
                                <span className="rounded-md border border-line bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-ink-muted">{user.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* ROLE */}
                      <td className="px-5 py-3.5 align-middle whitespace-nowrap">
                        {user.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                            <ShieldCheck className="size-3.5 text-ink" aria-hidden="true" />
                            Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                            <User className="size-3.5 text-ink-muted" aria-hidden="true" />
                            Member
                          </span>
                        )}
                      </td>

                      {/* TIMEZONE */}
                      <td className="px-5 py-3.5 align-middle whitespace-nowrap text-ink-secondary">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="size-3.5 text-ink-muted" aria-hidden="true" />
                          {user.timezone}
                        </span>
                      </td>

                      {/* JOINED / LAST SIGN-IN */}
                      <td className="px-5 py-3.5 align-middle whitespace-nowrap">
                        <p className="text-ink-secondary">{formatShortDate(user.createdAt)}</p>
                        <p className="text-[11px] text-ink-muted">
                          {user.lastSignInAt
                            ? `Active ${formatShortDate(user.lastSignInAt)}`
                            : 'Never signed in'}
                        </p>
                      </td>

                      {/* USAGE (Right-aligned two-line summary) */}
                      <td className="px-5 py-3.5 align-middle whitespace-nowrap text-right tabular-nums">
                        <p className="font-semibold text-ink">
                          {user.entriesCount} entries · {user.remindersCount} rem
                        </p>
                        <p className="text-[11.5px] font-medium text-ink-secondary">
                          {user.attachmentsCount} files · {formatBytes(user.storageBytes)}
                        </p>
                      </td>

                      {/* STATUS (Clean pill badge) */}
                      <td className="px-5 py-3.5 align-middle whitespace-nowrap">
                        {user.suspended ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-status-danger-border bg-status-danger-bg px-2.5 py-0.5 text-xs font-medium text-status-danger">
                            <Ban className="size-3" aria-hidden="true" />
                            Suspended
                          </span>
                        ) : !user.emailVerified ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-status-warning-border bg-status-warning-bg px-2.5 py-0.5 text-xs font-medium text-status-warning">
                            <Clock3 className="size-3" aria-hidden="true" />
                            Pending
                          </span>
                        ) : user.onboardingCompleted ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2.5 py-0.5 text-xs font-medium text-status-success">
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                            <CheckCircle2 className="size-3" aria-hidden="true" />
                            Verified
                          </span>
                        )}
                      </td>

                      {/* ACTIONS */}
                      <td className="px-5 py-3.5 align-middle whitespace-nowrap text-right">
                        {isSelf ? (
                          <span className="font-mono text-[11px] text-ink-muted">
                            Current session
                          </span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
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
                              {user.role === 'admin' ? 'Revoke' : 'Make Admin'}
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

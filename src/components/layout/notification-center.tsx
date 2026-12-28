'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, X } from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { formatTimeInTimeZone } from '@/lib/dates/timeline-dates';
import { cn } from '@/lib/utilities/cn';

export function NotificationCenter() {
  const {
    state,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
  } = useWorkspace();
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const visibleNotifications = state.notifications.filter((n) => !n.dismissedAt);
  const unreadCount = visibleNotifications.filter((n) => !n.readAt).length;

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-semibold text-accent-foreground">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification center"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg border border-line-strong bg-surface-elevated z-40 overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-ink">Notifications</p>
              {unreadCount > 0 && (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent-soft-foreground">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-line">
            {visibleNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-ink">All caught up</p>
                <p className="mt-1 text-xs text-ink-muted">
                  Scheduled reminders and LIFE PULSE alerts appear here.
                </p>
              </div>
            ) : (
              visibleNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className={cn(
                    'flex items-start gap-3 px-4 py-3 transition-colors',
                    !notif.readAt ? 'bg-accent-soft/35' : 'bg-surface-elevated'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                      !notif.readAt ? 'bg-accent' : 'bg-line-strong'
                    )}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-medium text-ink">{notif.title}</p>
                    {notif.body && (
                      <p className="text-xs text-ink-secondary line-clamp-2">{notif.body}</p>
                    )}
                    <div className="flex items-center gap-3 pt-0.5">
                      <span className="font-mono text-[11px] text-ink-muted">
                        {formatTimeInTimeZone(notif.createdAt, state.profile.timezone)}
                      </span>
                      {notif.actionUrl && (
                        <Link
                          href={notif.actionUrl}
                          onClick={() => {
                            markNotificationRead(notif.id);
                            setOpen(false);
                          }}
                          className="text-[11px] font-medium text-accent hover:underline"
                        >
                          Open
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {!notif.readAt && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(notif.id)}
                        aria-label="Mark notification read"
                        className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dismissNotification(notif.id)}
                      aria-label="Dismiss notification"
                      className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

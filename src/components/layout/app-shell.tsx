'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Archive,
  BarChart3,
  Bell,
  Calendar,
  Clock3,
  Home,
  LogOut,
  Plus,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { DailyReflectionModal } from '@/components/capture/daily-reflection-modal';
import { QuickCaptureModal } from '@/components/capture/quick-capture-modal';
import { LifelogMark } from '@/components/brand/lifelog-logo';
import { NotificationCenter } from '@/components/layout/notification-center';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { ToastViewport } from '@/components/layout/toast-viewport';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { EntryDetailDrawer } from '@/components/timeline/entry-detail-drawer';
import { PixelPulseAlert } from '@/components/reminders/pixel-pulse-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { signOutAction } from '@/features/auth/actions';
import { cn } from '@/lib/utilities/cn';

interface NavItem {
  label: string;
  href: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', href: '/home', Icon: Home },
  { label: 'Timeline', href: '/timeline', Icon: Clock3 },
  { label: 'Life Pulse', href: '/pulse', Icon: Bell },
  { label: 'Memory Vault', href: '/vault', Icon: Archive },
  { label: 'Calendar', href: '/calendar', Icon: Calendar },
  { label: 'Life Insights', href: '/insights', Icon: BarChart3 },
  { label: 'Settings', href: '/settings', Icon: Settings },
];

const MOBILE_NAV_ITEMS: readonly NavItem[] = [
  NAV_ITEMS[0]!,
  NAV_ITEMS[1]!,
  NAV_ITEMS[2]!,
  NAV_ITEMS[3]!,
  NAV_ITEMS[4]!,
];

interface AppShellProps {
  children: React.ReactNode;
  isAdmin?: boolean;
}

export function AppShell({ children, isAdmin = false }: AppShellProps) {
  const pathname = usePathname();
  const { mode, state, openQuickCapture } = useWorkspace();

  const activeRemindersCount = state.reminders.filter(
    (r) => r.status === 'scheduled' || r.status === 'snoozed'
  ).length;
  const pendingSuggestionsCount = state.settings.aiEnabled
    ? state.suggestions.filter((s) => s.status === 'pending').length
    : 0;
  const pulseBadgeCount = activeRemindersCount + pendingSuggestionsCount;

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Persistent Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-line lg:bg-surface lg:fixed lg:inset-y-0"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <Link href="/home" className="flex items-center gap-2.5 focus-visible:rounded-md">
            <LifelogMark className="size-8" />
            <div>
              <p className="text-sm font-semibold tracking-wider text-ink">LIFELOG</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Personal Index
              </p>
            </div>
          </Link>
        </div>

        <div className="px-4 pt-4">
          <Button
            type="button"
            variant="primary"
            className="w-full justify-start"
            onClick={() => openQuickCapture()}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Quick Capture</span>
            <span className="ml-auto font-mono text-[10px] opacity-80">Ctrl K</span>
          </Button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map(({ label, href, Icon }) => {
            const isActive = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate">{label}</span>
                {href === '/pulse' && pulseBadgeCount > 0 && (
                  <span
                    className={cn(
                      'rounded px-1.5 py-0.5 font-mono text-[10px]',
                      isActive
                        ? 'bg-accent-foreground/15 text-accent-foreground'
                        : 'bg-canvas border border-line text-ink-secondary'
                    )}
                  >
                    {pulseBadgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-line p-4 space-y-3">
          {mode === 'local-preview' && (
            <Badge variant="accent" className="w-full justify-center py-1 text-[11px]">
              Local Frontend Mode
            </Badge>
          )}
          <div className="space-y-0.5">
            <p className="truncate text-sm font-medium text-ink">{state.profile.displayName}</p>
            <p className="truncate font-mono text-[11px] text-ink-muted">
              {state.profile.timezone}
            </p>
          </div>
          {isAdmin && mode === 'supabase' && (
            <Link
              href="/admin"
              className="inline-flex h-8 w-full items-center gap-2 rounded-md border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              <span>Admin Ops</span>
            </Link>
          )}
          {mode === 'supabase' ? (
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm" className="w-full justify-start">
                <LogOut className="size-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </Button>
            </form>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-8 w-full items-center gap-2 rounded-md border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span>Return to sign in</span>
            </Link>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col lg:pl-64">
        {/* Top utility bar (Desktop + Compact Mobile Header) */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/95 backdrop-blur-xs px-4 py-3 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <Link href="/home" className="flex items-center gap-2">
              <LifelogMark className="size-7" />
              <span className="text-sm font-semibold tracking-tight text-ink">LIFELOG</span>
            </Link>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-ink-muted">
            {mode === 'local-preview' ? (
              <span>
                Frontend workspace · Saved locally in this browser until Supabase is connected
              </span>
            ) : (
              <span>Private personal intelligence workspace</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
            <NotificationCenter />
            {isAdmin && mode === 'supabase' && (
              <Link
                href="/admin"
                aria-label="Admin Ops"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors lg:hidden"
              >
                <ShieldCheck className="size-4" aria-hidden="true" />
              </Link>
            )}
            <Link
              href="/settings"
              aria-label="Settings"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors lg:hidden"
            >
              <Settings className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Floating Quick Capture Button */}
      <button
        type="button"
        onClick={() => openQuickCapture()}
        aria-label="Quick Capture"
        className="fixed bottom-24 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground hover:bg-accent-hover transition-colors lg:hidden cursor-pointer"
      >
        <Plus className="size-5" aria-hidden="true" />
      </button>

      {/* Mobile Floating Monochrome Frosted Glass Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-3 bottom-3 z-20 rounded-2xl border border-line-strong bg-canvas/90 backdrop-blur-md p-1.5 lg:hidden"
      >
        <ul className="grid grid-cols-5 gap-1">
          {MOBILE_NAV_ITEMS.map(({ label, href, Icon }) => {
            const isActive = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 font-mono text-[9.5px] uppercase tracking-wider font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-ink-secondary hover:text-ink'
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span className="truncate">{label.split(' ')[0]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Global Overlays */}
      <PixelPulseAlert />
      <QuickCaptureModal />
      <DailyReflectionModal />
      <EntryDetailDrawer />
      <ToastViewport />
    </div>
  );
}

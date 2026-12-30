'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Bell,
  Cpu,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { LifelogMark } from '@/components/brand/lifelog-logo';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { cn } from '@/lib/utilities/cn';

const ADMIN_NAV = [
  { label: 'Overview', href: '/admin', Icon: LayoutDashboard, exact: true },
  { label: 'Users', href: '/admin/users', Icon: Users, exact: false },
  { label: 'LIFE PULSE', href: '/admin/pulse', Icon: Bell, exact: false },
  { label: 'AI Ops', href: '/admin/ai', Icon: Cpu, exact: false },
  { label: 'Controls & Audit', href: '/admin/settings', Icon: SlidersHorizontal, exact: false },
] as const;

export function AdminShell({
  adminEmail,
  children,
}: {
  adminEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Admin Sidebar */}
      <aside
        aria-label="Admin navigation"
        className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-line lg:bg-surface lg:fixed lg:inset-y-0"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <Link href="/admin" className="flex items-center gap-2.5 focus-visible:rounded-md">
            <LifelogMark className="size-8" />
            <div>
              <p className="text-sm font-semibold tracking-wider text-ink">LIFELOG</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Admin Ops
              </p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {ADMIN_NAV.map(({ label, href, Icon, exact }) => {
            const isActive = exact
              ? pathname === href
              : pathname === href || pathname.startsWith(`${href}/`);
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
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-line p-4 space-y-3">
          <div className="flex items-center gap-2 rounded-md border border-line bg-canvas px-2.5 py-2 text-[11px] text-ink-secondary">
            <ShieldCheck className="size-3.5 shrink-0 text-ink" aria-hidden="true" />
            <span className="truncate font-mono">{adminEmail}</span>
          </div>
          <Link
            href="/home"
            className="inline-flex h-8 w-full items-center gap-2 rounded-md border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to LIFELOG</span>
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/95 backdrop-blur-xs px-4 py-3 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <Link href="/admin" className="flex items-center gap-2">
              <LifelogMark className="size-7" />
              <span className="text-sm font-semibold tracking-tight text-ink">Admin Ops</span>
            </Link>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-ink-muted">
            <Activity className="size-3.5" aria-hidden="true" />
            <span>Privacy-first operational telemetry · Private user content is never exposed</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/home"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-muted lg:hidden"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              App
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Mobile Horizontal Tab Strip */}
        <nav
          aria-label="Admin sections"
          className="flex items-center gap-1 overflow-x-auto border-b border-line bg-surface px-4 py-2 lg:hidden"
        >
          {ADMIN_NAV.map(({ label, href, exact }) => {
            const isActive = exact
              ? pathname === href
              : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

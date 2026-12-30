'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { LifelogLogo } from '@/components/brand/lifelog-logo';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { signOutAction } from '@/features/auth/actions';

export type WebsiteSessionState = 'signedOut' | 'needsOnboarding' | 'ready';

const NAV_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'LIFE PULSE', href: '/#life-pulse' },
  { label: 'Platforms', href: '/#platforms' },
  { label: 'Privacy', href: '/#privacy' },
  { label: 'FAQ', href: '/#faq' },
] as const;

export function WebsiteHeader({
  sessionState = 'signedOut',
  isAdmin = false,
}: {
  sessionState?: WebsiteSessionState;
  isAdmin?: boolean;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const appHref = sessionState === 'needsOnboarding' ? '/onboarding' : '/home';
  const appLabel = sessionState === 'needsOnboarding' ? 'Continue Setup' : 'Open LIFELOG';

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line/80 bg-canvas/70 backdrop-blur-md px-6 sm:px-10 lg:px-16">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="LIFELOG Home"
          className="inline-flex items-center gap-2 focus-visible:rounded-md"
        >
          <LifelogLogo className="h-7" />
        </Link>

        <nav
          aria-label="Primary website navigation"
          className="hidden items-center gap-7 lg:flex"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-ink-secondary transition-colors hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeToggle compact />

          {sessionState === 'signedOut' ? (
            <>
              <Link
                href="/login"
                className="inline-flex h-9 items-center justify-center rounded-md border border-line bg-transparent px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted/60"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover"
              >
                <span>Sign Up</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <>
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  <span>Admin Ops</span>
                </Link>
              )}
              <Link
                href={appHref}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover"
              >
                <span>{appLabel}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink cursor-pointer"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </form>
            </>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="website-mobile-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-surface text-ink hover:bg-surface-muted cursor-pointer"
          >
            {mobileOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="website-mobile-menu"
          className="-mx-6 border-t border-line bg-canvas/95 backdrop-blur-md px-6 py-4 sm:-mx-10 sm:px-10 lg:hidden"
        >
          <nav aria-label="Mobile website navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
            {sessionState === 'signedOut' ? (
              <>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover"
                >
                  <span>Sign Up</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 w-full items-center justify-center rounded-md border border-line bg-canvas px-4 text-sm font-medium text-ink hover:bg-surface-muted"
                >
                  Sign In
                </Link>
              </>
            ) : (
              <>
                <Link
                  href={appHref}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover"
                >
                  <span>{appLabel}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-line bg-canvas px-4 text-sm font-medium text-ink hover:bg-surface-muted"
                  >
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    <span>Admin Ops</span>
                  </Link>
                )}
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-line bg-canvas px-4 text-sm font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink cursor-pointer"
                  >
                    <LogOut className="size-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

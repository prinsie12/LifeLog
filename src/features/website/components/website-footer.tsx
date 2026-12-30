import Link from 'next/link';
import { LifelogLogo } from '@/components/brand/lifelog-logo';

export function WebsiteFooter() {
  return (
    <footer className="w-full border-t border-line bg-canvas px-6 py-10 sm:px-10 lg:px-16">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <Link href="/" className="inline-flex items-center">
            <LifelogLogo className="h-6" />
          </Link>
          <p className="text-xs text-ink-muted">Your Life, Remembered.</p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-secondary"
        >
          <Link href="/#features" className="hover:text-ink transition-colors">
            Modules
          </Link>
          <Link href="/#life-pulse" className="hover:text-ink transition-colors">
            LIFE PULSE
          </Link>
          <Link href="/#platforms" className="hover:text-ink transition-colors">
            Platforms
          </Link>
          <Link href="/privacy" className="hover:text-ink transition-colors">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-ink transition-colors">
            Terms
          </Link>
          <Link href="/login" className="hover:text-ink transition-colors">
            Sign In
          </Link>
          <Link href="/signup" className="font-medium text-ink hover:underline">
            Sign Up
          </Link>
        </nav>

        <p className="font-mono text-[11px] text-ink-muted">
          © {new Date().getFullYear()} LIFELOG
        </p>
      </div>
    </footer>
  );
}

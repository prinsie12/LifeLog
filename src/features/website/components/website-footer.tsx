import Link from 'next/link';
import { LifelogLogo } from '@/components/brand/lifelog-logo';

export function WebsiteFooter() {
  return (
    <footer className="w-full border-t border-line bg-surface">
      <div className="grid w-full gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:px-12">
        <div className="space-y-3">
          <Link href="/" className="inline-flex items-center">
            <LifelogLogo className="h-7" />
          </Link>
          <p className="max-w-sm text-sm leading-relaxed text-ink-secondary">
            Your Life, Remembered. A private personal timeline uniting chronological memories,
            daily activities, durable LIFE PULSE reminders, and optional grounded AI.
          </p>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
            Private by architecture · Web PWA &amp; Mobile
          </p>
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
            Product
          </p>
          <ul className="space-y-2 text-sm text-ink-secondary">
            <li>
              <Link href="/#features" className="hover:text-ink transition-colors">
                Living Timeline
              </Link>
            </li>
            <li>
              <Link href="/#life-pulse" className="hover:text-ink transition-colors">
                LIFE PULSE 2.0
              </Link>
            </li>
            <li>
              <Link href="/#platforms" className="hover:text-ink transition-colors">
                Web PWA &amp; Mobile
              </Link>
            </li>
            <li>
              <Link href="/#faq" className="hover:text-ink transition-colors">
                FAQ
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
            Get Started
          </p>
          <ul className="space-y-2 text-sm text-ink-secondary">
            <li>
              <Link href="/signup" className="hover:text-ink transition-colors">
                Create Account
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-ink transition-colors">
                Sign In
              </Link>
            </li>
            <li>
              <Link href="/welcome" className="hover:text-ink transition-colors">
                Interactive Tour
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
            Trust &amp; Legal
          </p>
          <ul className="space-y-2 text-sm text-ink-secondary">
            <li>
              <Link href="/privacy" className="hover:text-ink transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-ink transition-colors">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/#privacy" className="hover:text-ink transition-colors">
                Security Architecture
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 text-xs text-ink-muted sm:px-8 lg:px-12">
        <p>© {new Date().getFullYear()} LIFELOG. Your personal history belongs strictly to you.</p>
        <p className="font-mono text-[11px]">PostgreSQL RLS · Private Storage · Zero Tracking Ads</p>
      </div>
    </footer>
  );
}

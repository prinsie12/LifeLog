import Link from 'next/link';
import { ThemeToggle } from '@/components/layout/theme-toggle';

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3 focus-visible:rounded-md">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface"
            >
              <span className="h-3.5 w-0.5 rounded-full bg-accent" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-ink">LIFELOG</p>
              <p className="text-xs text-ink-muted">Your Life, Remembered.</p>
            </div>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md space-y-6">{children}</div>
      </main>

      <footer className="border-t border-line py-4">
        <p className="text-center text-xs text-ink-muted">
          Private by default · Row-level isolated personal timeline
        </p>
      </footer>
    </div>
  );
}

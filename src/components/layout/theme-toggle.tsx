'use client';

import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utilities/cn';

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
] as const;

const emptySubscribe = () => () => {};

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (compact) {
    const isDark = mounted ? resolvedTheme === 'dark' : false;
    const nextTheme = isDark ? 'light' : 'dark';

    return (
      <button
        type="button"
        onClick={() => setTheme(nextTheme)}
        aria-label={mounted ? `Switch to ${nextTheme} mode` : 'Toggle color theme'}
        title={mounted ? `Switch to ${nextTheme} mode` : 'Toggle color theme'}
        className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-transparent text-ink-secondary transition-colors hover:bg-surface-muted/70 hover:text-ink cursor-pointer"
      >
        <Moon className="size-4 block dark:hidden" aria-hidden="true" />
        <Sun className="size-4 hidden dark:block" aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="inline-flex items-center rounded-md border border-line bg-surface p-0.5"
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const isActive = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-pressed={isActive}
            aria-label={`Use ${label.toLowerCase()} theme`}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
              isActive
                ? 'bg-surface-elevated text-ink ring-1 ring-line'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

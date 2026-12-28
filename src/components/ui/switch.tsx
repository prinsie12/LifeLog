'use client';

import * as React from 'react';
import { cn } from '@/lib/utilities/cn';

export interface SwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  className?: string;
}

export function Switch({
  id,
  checked,
  onCheckedChange,
  disabled = false,
  className,
  ...ariaProps
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked
          ? 'border-accent bg-accent'
          : 'border-line-strong bg-surface-muted',
        className
      )}
      {...ariaProps}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none block h-3.5 w-3.5 rounded-full transition-transform',
          checked
            ? 'translate-x-4 bg-accent-foreground'
            : 'translate-x-0.5 bg-ink-muted'
        )}
      />
    </button>
  );
}

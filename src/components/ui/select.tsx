import * as React from 'react';
import { cn } from '@/lib/utilities/cn';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select({ className, hasError = false, children, ...props }, ref) {
    return (
      <select
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          'flex h-10 w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          hasError
            ? 'border-status-danger'
            : 'border-line hover:border-line-strong',
          className
        )}
        {...props}
      >
        {children}
      </select>
    );
  }
);

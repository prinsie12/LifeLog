import * as React from 'react';
import { cn } from '@/lib/utilities/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ className, type = 'text', hasError = false, ...props }, ref) {
    return (
      <input
        ref={ref}
        type={type}
        aria-invalid={hasError || undefined}
        className={cn(
          'flex h-10 w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink transition-colors',
          'placeholder:text-ink-muted',
          'disabled:cursor-not-allowed disabled:opacity-50',
          hasError
            ? 'border-status-danger focus-visible:outline-status-danger'
            : 'border-line hover:border-line-strong',
          className
        )}
        {...props}
      />
    );
  }
);

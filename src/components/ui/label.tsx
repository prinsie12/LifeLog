import * as React from 'react';
import { cn } from '@/lib/utilities/cn';

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  function Label({ className, children, required = false, ...props }, ref) {
    return (
      <label
        ref={ref}
        className={cn(
          'inline-flex items-center gap-1 text-sm font-medium text-ink leading-none',
          className
        )}
        {...props}
      >
        <span>{children}</span>
        {required && (
          <span aria-hidden="true" className="text-status-danger">
            *
          </span>
        )}
      </label>
    );
  }
);

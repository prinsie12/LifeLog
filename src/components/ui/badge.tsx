import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utilities/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-wider transition-colors',
  {
    variants: {
      variant: {
        neutral: 'border-line bg-surface text-ink-secondary',
        accent: 'border-accent bg-accent text-accent-foreground',
        success: 'border-line-strong bg-surface-muted text-ink',
        warning: 'border-line-strong bg-surface-muted text-ink-secondary',
        danger: 'border-line-strong bg-surface-muted text-ink',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}

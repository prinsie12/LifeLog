import * as React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utilities/cn';

const alertVariants = cva(
  'flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-sm leading-relaxed',
  {
    variants: {
      variant: {
        info: 'border-status-info-border bg-status-info-bg text-status-info',
        success: 'border-status-success-border bg-status-success-bg text-status-success',
        warning: 'border-status-warning-border bg-status-warning-bg text-status-warning',
        error: 'border-status-danger-border bg-status-danger-bg text-status-danger',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  }
);

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  error: AlertCircle,
} as const;

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  title?: string;
}

export function Alert({
  className,
  variant = 'info',
  title,
  children,
  ...props
}: AlertProps) {
  const resolvedVariant = variant ?? 'info';
  const Icon = ICONS[resolvedVariant];

  return (
    <div
      role={resolvedVariant === 'error' ? 'alert' : 'status'}
      className={cn(alertVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-chip border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-primary/20 bg-primary-container text-on-primary-container',
        neutral: 'border-outline-variant bg-surface-container text-on-surface-variant',
        secondary: 'border-outline-variant bg-secondary-container text-on-secondary-container',
        success: 'border-success/25 bg-success-container text-on-success-container',
        warning: 'border-warning/25 bg-warning-container text-on-warning-container',
        error: 'border-destructive/25 bg-error-container text-on-error-container',
        info: 'border-info/25 bg-info-container text-on-info-container',
        outline: 'border-outline bg-transparent text-muted-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };

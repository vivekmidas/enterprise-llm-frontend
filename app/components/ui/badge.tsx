import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex cursor-default items-center gap-1 rounded-chip px-2.5 py-0.5 text-xs font-medium whitespace-nowrap select-none',
  {
    variants: {
      variant: {
        default: 'bg-primary-container text-on-primary-container',
        neutral: 'bg-surface-container text-on-surface-variant',
        secondary: 'bg-secondary-container text-on-secondary-container',
        success: 'bg-success-container text-on-success-container',
        warning: 'bg-warning-container text-on-warning-container',
        error: 'bg-error-container text-on-error-container',
        info: 'bg-info-container text-on-info-container',
        outline: 'border border-outline bg-transparent text-muted-foreground',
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

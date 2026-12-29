'use client';

import * as React from 'react';
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-button border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // MD3 Filled (Primary)
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
        // MD3 Tonal
        tonal:
          'bg-primary-container text-on-primary-container shadow-xs hover:bg-primary-container/80',
        // MD3 Outlined
        outline:
          'border-outline bg-card text-card-foreground shadow-xs hover:bg-surface-container hover:border-foreground/30',
        // MD3 Secondary
        secondary:
          'bg-secondary-container text-on-secondary-container border-outline-variant shadow-xs hover:bg-surface-container-high',
        // MD3 Text / Ghost
        ghost: 'text-foreground hover:bg-muted',
        // Semantic Warning (e.g., validation / caution actions)
        warning:
          'border-warning/30 bg-warning-container text-on-warning-container shadow-xs hover:bg-warning-container/80',
        // MD3 Error / Destructive
        destructive:
          'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/30',
        'destructive-tonal':
          'bg-error-container text-on-error-container shadow-xs hover:bg-destructive/15 focus-visible:ring-destructive/30',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 gap-2 px-4',
        xs: "h-7 gap-1 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1.5 px-3.5 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-10 gap-2 px-5 text-sm',
        icon: 'size-9 rounded-icon-button',
        'icon-xs': "size-7 rounded-icon-button [&_svg:not([class*='size-'])]:size-3.5",
        'icon-sm': "size-8 rounded-icon-button [&_svg:not([class*='size-'])]:size-4",
        'icon-lg': 'size-10 rounded-icon-button',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ButtonPrimitive.Props,
    VariantProps<typeof buttonVariants> {
  /** Shows a spinner and disables interaction while an async action is in flight. */
  loading?: boolean;
}

function Button({
  className,
  variant = 'default',
  size = 'default',
  type = 'button',
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
      {children}
    </ButtonPrimitive>
  );
}

export interface IconButtonProps
  extends Omit<ButtonProps, 'size' | 'aria-label'> {
  /** Required accessible name for icon-only buttons (WCAG 2.2 AA). */
  'aria-label': string;
  size?: 'icon-xs' | 'icon-sm' | 'icon' | 'icon-lg';
}

function IconButton({ size = 'icon-sm', ...props }: IconButtonProps) {
  return <Button size={size} {...props} />;
}

export { Button, IconButton, buttonVariants };

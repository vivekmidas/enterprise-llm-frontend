'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SnackbarSeverity = 'success' | 'error' | 'warning' | 'info';

export interface SnackbarProps {
  open: boolean;
  message: React.ReactNode;
  severity?: SnackbarSeverity;
  onClose: () => void;
  /** Auto-dismiss timeout in ms; set to null to persist until dismissed. */
  autoHideDuration?: number | null;
  position?: 'top-center' | 'bottom-right';
  actionLabel?: string;
  actionHref?: string;
  className?: string;
}

const SEVERITY_CONFIG: Record<
  SnackbarSeverity,
  {
    icon: React.ComponentType<{ className?: string }>;
    classes: string;
    iconClass: string;
    barClass: string;
    role: 'alert' | 'status';
  }
> = {
  error: {
    icon: AlertCircle,
    classes: 'bg-card text-card-foreground border-border border-l-2 border-l-red-500',
    iconClass: 'text-red-500',
    barClass: 'bg-red-500',
    role: 'alert',
  },
  success: {
    icon: CheckCircle2,
    classes: 'bg-card text-card-foreground border-border border-l-2 border-l-emerald-500',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    barClass: 'bg-emerald-500',
    role: 'status',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'bg-warning-container text-on-warning-container border-warning/40 border-l-2 border-l-amber-500',
    iconClass: 'text-amber-600 dark:text-amber-400',
    barClass: 'bg-amber-500',
    role: 'alert',
  },
  info: {
    icon: Info,
    classes: 'bg-card text-card-foreground border-border border-l-2 border-l-primary',
    iconClass: 'text-primary',
    barClass: 'bg-primary',
    role: 'status',
  },
};

/**
 * Shared accessible transient feedback banner replacing @mui/material/Snackbar
 * and ad-hoc page toasts across auth, admin, and studio views.
 */
export function Snackbar({
  open,
  message,
  severity = 'info',
  onClose,
  autoHideDuration = 5000,
  position = 'top-center',
  actionLabel,
  actionHref,
  className,
}: SnackbarProps) {
  const [barWidth, setBarWidth] = React.useState(100);

  React.useEffect(() => {
    if (!open || !autoHideDuration) return;
    setBarWidth(100);
    const raf = window.requestAnimationFrame(() => setBarWidth(0));
    const timer = window.setTimeout(onClose, autoHideDuration);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [open, autoHideDuration, onClose, message, severity]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const { icon: Icon, classes, iconClass, barClass, role } = SEVERITY_CONFIG[severity];
  const positionClasses =
    position === 'top-center'
      ? 'top-20 left-1/2 -translate-x-1/2'
      : 'bottom-20 md:bottom-6 right-4 sm:right-6';

  return (
    <div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      className={cn(
        'fixed z-50 flex w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-card border text-sm font-medium shadow-lg animate-fade-in',
        positionClasses,
        classes,
        className,
      )}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <Icon className={cn('h-4 w-4 shrink-0', iconClass)} aria-hidden="true" />
        <span className="flex-1 break-words">{message}</span>
        {actionLabel && actionHref && (
          <Link
            href={actionHref}
            onClick={onClose}
            className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-85"
          >
            {actionLabel}
          </Link>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 opacity-80 transition-opacity hover:opacity-100 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {autoHideDuration ? (
        <div className="h-0.5 w-full bg-muted/60" aria-hidden="true">
          <div
            className={cn('h-full ease-linear', barClass)}
            style={{
              width: `${barWidth}%`,
              transitionProperty: 'width',
              transitionDuration: barWidth === 0 ? `${autoHideDuration}ms` : '0ms',
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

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
    role: 'alert' | 'status';
  }
> = {
  error: {
    icon: AlertCircle,
    classes: 'bg-destructive text-destructive-foreground border-destructive',
    role: 'alert',
  },
  success: {
    icon: CheckCircle2,
    classes: 'bg-inverse-surface text-inverse-on-surface border-outline/40',
    role: 'status',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'bg-warning-container text-on-warning-container border-warning/40',
    role: 'alert',
  },
  info: {
    icon: Info,
    classes: 'bg-card text-card-foreground border-border',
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
  React.useEffect(() => {
    if (!open || !autoHideDuration) return;
    const timer = window.setTimeout(onClose, autoHideDuration);
    return () => window.clearTimeout(timer);
  }, [open, autoHideDuration, onClose, message]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const { icon: Icon, classes, role } = SEVERITY_CONFIG[severity];
  const positionClasses =
    position === 'top-center'
      ? 'top-20 left-1/2 -translate-x-1/2'
      : 'bottom-20 md:bottom-6 right-4 sm:right-6';

  return (
    <div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      className={cn(
        'fixed z-50 flex w-[calc(100vw-2rem)] max-w-md items-center gap-3 rounded-card border px-4 py-3 text-sm font-medium shadow-lg animate-fade-in',
        positionClasses,
        classes,
        className,
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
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
  );
}

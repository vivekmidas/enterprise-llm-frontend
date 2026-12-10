'use client';

import * as React from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClassName?: string;
  className?: string;
}

/**
 * Accessible MD3-aligned modal dialog built on @base-ui/react/dialog.
 * Provides portal rendering, focus trapping, Escape/backdrop dismissal,
 * focus restoration, and canonical --radius-dialog / --scrim tokens.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClassName = 'max-w-lg',
  className,
}: DialogProps) {
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-scrim backdrop-blur-xs transition-opacity" />
        <BaseDialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <BaseDialog.Popup
            className={cn(
              'relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-dialog border border-outline-variant bg-card text-card-foreground shadow-xl outline-none',
              maxWidthClassName,
              className,
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
              <div className="min-w-0">
                <BaseDialog.Title className="text-title text-card-foreground">
                  {title}
                </BaseDialog.Title>
                {description && (
                  <BaseDialog.Description className="mt-1 text-xs text-muted-foreground">
                    {description}
                  </BaseDialog.Description>
                )}
              </div>
              <BaseDialog.Close
                aria-label="Close dialog"
                className="shrink-0 rounded-icon-button p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </BaseDialog.Close>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>

            {footer && (
              <div className="flex items-center justify-end gap-2 border-t border-outline-variant bg-surface-container/60 px-6 py-3.5">
                {footer}
              </div>
            )}
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

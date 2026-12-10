import * as React from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ChatMessageRole = 'user' | 'assistant' | 'system' | 'error' | 'warning';

export interface ChatMessageProps {
  role: ChatMessageRole;
  avatar?: React.ReactNode;
  senderLabel?: string;
  timestamp?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Shared chat bubble primitive implementing ui-component-styling.md §8:
 * uses dedicated --message-* semantic tokens and --radius-message shape alias
 * while distinguishing speaker via alignment, avatar/label, and surface role.
 */
export function ChatMessage({
  role,
  avatar,
  senderLabel,
  timestamp,
  children,
  className,
}: ChatMessageProps) {
  if (role === 'system' || role === 'error' || role === 'warning') {
    const toneClasses =
      role === 'error'
        ? 'bg-message-error text-on-message-error border-destructive/25'
        : role === 'warning'
          ? 'bg-message-warning text-on-message-warning border-warning/25'
          : 'bg-message-system text-on-message-system border-outline-variant';

    return (
      <div className={cn('my-2 flex justify-center', className)}>
        <span
          role={role === 'error' ? 'alert' : 'status'}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-chip border px-3 py-1 text-xs font-medium',
            toneClasses,
          )}
        >
          {role === 'error' && <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          {role === 'warning' && (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          {children}
        </span>
      </div>
    );
  }

  const isUser = role === 'user';

  return (
    <div
      className={cn(
        'flex flex-col space-y-1',
        isUser ? 'items-end' : 'items-start',
        className,
      )}
    >
      <div className={cn('flex items-end gap-2 max-w-[92%] sm:max-w-[85%]', isUser && 'flex-row-reverse')}>
        {avatar && <div className="mb-1 shrink-0">{avatar}</div>}
        <div
          className={cn(
            'rounded-message px-3.5 py-3 text-sm leading-relaxed break-words',
            isUser
              ? 'bg-message-user text-on-message-user rounded-br-sm shadow-xs'
              : 'border border-outline-variant bg-message-assistant text-on-message-assistant rounded-bl-sm shadow-2xs',
          )}
        >
          {senderLabel && (
            <div className="mb-1 text-xs font-semibold opacity-75">{senderLabel}</div>
          )}
          {children}
        </div>
      </div>
      {timestamp && (
        <span className="px-1 text-xs text-muted-foreground tabular-nums">{timestamp}</span>
      )}
    </div>
  );
}

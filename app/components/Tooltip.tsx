'use client';

import React, { ReactNode, useEffect, useId, useRef, useState } from 'react';

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
  className?: string;
}

/**
 * Accessible tooltip supporting pointer hover, keyboard focus, and Escape dismissal
 * using semantic inverse-surface tokens.
 */
export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  position = 'top',
  delay = 200,
  className = '',
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const show = () => {
    clearTimer();
    timeoutRef.current = setTimeout(() => setIsVisible(true), delay);
  };

  const showImmediate = () => {
    clearTimer();
    setIsVisible(true);
  };

  const hide = () => {
    clearTimer();
    setIsVisible(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && isVisible) {
      hide();
    }
  };

  const positionClasses = {
    top: 'bottom-full mb-2 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
    left: 'right-full mr-2 top-1/2 -translate-y-1/2',
    right: 'left-full ml-2 top-1/2 -translate-y-1/2',
  };

  return (
    <div
      className="relative inline-block"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={showImmediate}
      onBlur={hide}
      onKeyDown={handleKeyDown}
      aria-describedby={isVisible ? tooltipId : undefined}
    >
      {children}

      {isVisible && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`absolute ${positionClasses[position]} z-50 animate-fade-in`}
        >
          <div
            className={`px-3 py-2 rounded-tooltip bg-inverse-surface border border-outline/30 text-inverse-on-surface text-xs font-medium whitespace-pre-wrap max-w-xs shadow-lg ${className}`}
          >
            {content}
            <div
              aria-hidden="true"
              className={`absolute w-0 h-0 border-4 ${
                position === 'top'
                  ? 'top-full left-1/2 -translate-x-1/2 border-t-inverse-surface border-l-transparent border-r-transparent border-b-transparent'
                  : position === 'bottom'
                    ? 'bottom-full left-1/2 -translate-x-1/2 border-b-inverse-surface border-l-transparent border-r-transparent border-t-transparent'
                    : position === 'left'
                      ? 'right-full top-1/2 -translate-y-1/2 border-l-inverse-surface border-t-transparent border-b-transparent border-r-transparent'
                      : 'left-full top-1/2 -translate-y-1/2 border-r-inverse-surface border-t-transparent border-b-transparent border-l-transparent'
              }`}
            />
          </div>
        </div>
      )}
    </div>
  );
};

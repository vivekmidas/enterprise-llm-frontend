'use client';

import { AlertCircle, CheckCircle, Clock, RotateCcw, X } from 'lucide-react';
import { Button, IconButton } from '@components/ui/button';
import { renderNodeIcon } from '@/lib/icons';

import type { WorkflowTraceStep } from '../types';

type ExecutionTracePanelProps = {
  trace: WorkflowTraceStep[];
  isOpen?: boolean;
  isExecuting?: boolean;
  onClear: () => void;
  onClose?: () => void;
};

export default function ExecutionTracePanel({
  trace,
  isOpen = true,
  isExecuting = false,
  onClear,
  onClose,
}: ExecutionTracePanelProps) {
  if (!isOpen || trace.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-label="Run Log"
      className="absolute bottom-4 left-4 z-20 w-80 max-h-72 overflow-hidden rounded-card border border-border bg-card shadow-xl pointer-events-auto flex flex-col transition-all animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      {/* Console Header */}
      <div className="flex items-center justify-between gap-2 p-3 border-b border-border bg-surface-container sticky top-0 z-10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Clock
            size={14}
            aria-hidden="true"
            className="text-primary shrink-0 animate-[pulse_2s_infinite]"
          />
          <h3 className="font-bold text-xs text-card-foreground uppercase tracking-wider">
            Run Log
          </h3>
          <span className="text-label-small bg-surface-variant border border-border px-2 py-0.5 rounded-full text-muted-foreground font-bold font-mono shrink-0">
            {trace.length} steps
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {/* STORY-OBS-CLEAR-001: Clears both canvas node run statuses/outputs and Run Log steps */}
          <Button
            variant="outline"
            size="xs"
            onClick={onClear}
            disabled={isExecuting}
            aria-label="Clear run status"
            title="Clear earlier run status and logs"
          >
            <RotateCcw aria-hidden="true" />
            Clear
          </Button>
          {/* STORY-OBS-CLEAR-001: Hides only the Run Log dialog while keeping node status badges on canvas */}
          <IconButton
            variant="ghost"
            size="icon-xs"
            onClick={onClose ?? onClear}
            aria-label="Hide run log"
            title="Hide Run Log"
          >
            <X aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      {/* Trace Step Rows */}
      <div className="p-2.5 overflow-y-auto custom-scrollbar flex-1 space-y-1 bg-surface-container/30">
        {trace.map((step) => (
          <div
            key={step.id}
            className="group p-2 bg-surface-container-low hover:bg-surface-container rounded-field border border-border transition-all hover:shadow-sm"
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-2 min-w-0">
                {step.status === 'success' ? (
                  <CheckCircle size={13} className="text-success shrink-0" />
                ) : (
                  <AlertCircle size={13} className="text-destructive shrink-0" />
                )}
                <span
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border bg-surface-container-high"
                  title={step.group}
                  aria-label={step.group}
                >
                  {renderNodeIcon(step.icon, step.color, { size: 12 })}
                </span>
                <span
                  className="font-semibold text-xs text-on-surface-variant truncate"
                  title={step.nodeName}
                >
                  {step.nodeName}
                </span>
              </div>
              <span className="text-label-small font-mono text-muted-foreground shrink-0 font-medium">
                {step.durationMs}ms
              </span>
            </div>

            {step.error && (
              <p className="mt-1.5 text-label-small text-on-error-container bg-error-container border border-destructive/20 p-2 rounded-field font-mono break-words leading-relaxed">
                {step.error}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

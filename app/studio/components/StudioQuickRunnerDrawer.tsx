'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Eye,
  Loader2,
  Play,
  Workflow,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { JsonTreeView } from '@/app/components/JsonTreeView';
import FormattedMarkdown from '@/app/components/FormattedMarkdown';
import type { StudioAssetType } from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioQuickRunnerDrawerProps {
  asset: {
    id: string;
    name: string;
    asset_type: StudioAssetType;
    is_enabled: boolean;
    is_runnable: boolean;
  } | null;
  onClose: () => void;
  onInspectTrace: (run: {
    trace_id: string;
    workflow_id: string;
    workflow_name: string;
    status: string;
  }) => void;
}

/**
 * Wide slide-over runner drawer for executing Workflows and Agents via JSON Payload.
 * Chat Mode is intentionally hidden in Phase 1 to keep invocation simple and predictable,
 * giving full vertical height to the input payload editor above a bottom-aligned execute bar.
 */
export default function StudioQuickRunnerDrawer({
  asset,
  onClose,
  onInspectTrace,
}: StudioQuickRunnerDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(asset), onClose);
  const queryClient = useQueryClient();
  const [jsonInput, setJsonInput] = useState('{}');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<any | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const specQuery = useQuery({
    queryKey: ['studio', 'invocation-spec', asset?.id ?? 'none'] as const,
    queryFn: () => api.getWorkflowInvocationSpec(asset!.id),
    enabled: Boolean(asset?.id),
    staleTime: 60 * 1000,
  });

  // Reset runner state whenever selected asset changes
  useEffect(() => {
    if (!asset) return;
    setLastResult(null);
    setRunError(null);
    setJsonError(null);
  }, [asset?.id]);

  // Seed JSON textarea from resolved sample_payload
  useEffect(() => {
    if (specQuery.data?.sample_payload) {
      setJsonInput(JSON.stringify(specQuery.data.sample_payload, null, 2));
    } else if (specQuery.isSuccess) {
      setJsonInput('{\n  "query": "Hello"\n}');
    }
  }, [specQuery.data, specQuery.isSuccess]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, onClose]);

  const executeMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (!asset) throw new Error('No asset selected');
      return api.executeWorkflow(asset.id, payload, {
        executionMode: 'sync',
        metadata: { source: 'studio_runner' },
      });
    },
    onSuccess: (res) => {
      setRunError(null);
      setLastResult(res);
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
    },
    onError: (err: any) => {
      setRunError(err?.message || 'Execution failed.');
    },
  });

  if (!asset) return null;

  const canRun = asset.is_enabled && asset.is_runnable;

  const handleRunJson = () => {
    setJsonError(null);
    setRunError(null);
    let parsed: any;
    try {
      parsed = JSON.parse(jsonInput);
    } catch {
      setJsonError('Invalid JSON payload. Please check syntax.');
      return;
    }
    executeMutation.mutate(parsed);
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Run ${asset.name}`}
    >
      <div className="fixed inset-0 bg-scrim backdrop-blur-xs" onClick={onClose} />
      {/* Half-viewport desktop drawer so nested JSON keys and toolbar actions never clip */}
      <div className="relative z-10 w-full md:w-1/2 bg-card h-full shadow-2xl flex flex-col border-l border-outline-variant">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-9 w-9 rounded-card flex items-center justify-center shrink-0 ${
                asset.asset_type === 'agent'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-info-container text-on-info-container'
              }`}
            >
              {asset.asset_type === 'agent' ? (
                <Bot className="h-5 w-5" />
              ) : (
                <Workflow className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-foreground truncate">{asset.name}</h2>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="capitalize">{asset.asset_type} Runner</span>
                <span>·</span>
                <span className={canRun ? 'text-success font-medium' : 'text-warning font-medium'}>
                  {canRun ? 'Ready' : !asset.is_enabled ? 'Disabled' : 'Not Runnable'}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close runner drawer"
            className="p-1.5 rounded-field text-muted-foreground hover:text-foreground hover:bg-surface-container-high cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Disabled Warning */}
        {!canRun && (
          <div className="mx-5 mt-4 p-3 rounded-card bg-warning-container border border-warning/40 text-on-warning-container text-xs flex items-start gap-2 shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {!asset.is_enabled
                ? 'This asset is currently disabled. Enable it from Studio before executing.'
                : 'This asset references a disabled or unregistered node and cannot run.'}
            </span>
          </div>
        )}

        {/* Scrollable Body: Input JSON expands to fill available height above sticky footer */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col gap-4">
          <div className="flex-1 flex flex-col min-h-[260px] gap-2">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <label
                htmlFor="studio-runner-json"
                className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
              >
                Input Payload (JSON)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      setJsonInput(JSON.stringify(JSON.parse(jsonInput), null, 2));
                      setJsonError(null);
                    } catch {
                      setJsonError('Cannot format invalid JSON.');
                    }
                  }}
                  className="text-xs font-semibold text-primary hover:text-primary/80 cursor-pointer"
                >
                  Format
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (specQuery.data?.sample_payload) {
                      setJsonInput(JSON.stringify(specQuery.data.sample_payload, null, 2));
                      setJsonError(null);
                    }
                  }}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Reset Sample
                </button>
              </div>
            </div>

            <textarea
              id="studio-runner-json"
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              className="flex-1 w-full min-h-[220px] resize-y font-mono text-xs p-3.5 rounded-card border border-outline-variant bg-secondary text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              spellCheck={false}
            />
            {jsonError && <p className="text-xs text-destructive font-medium shrink-0">{jsonError}</p>}
          </div>

          {runError && (
            <div className="p-3.5 rounded-card bg-error-container border border-destructive/30 text-destructive text-xs flex items-start gap-2 shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{runError}</span>
            </div>
          )}

          {lastResult && (
            <div className="rounded-card border border-outline-variant bg-surface-container/60 overflow-hidden shrink-0">
              <div className="px-4 py-3 bg-card border-b border-outline-variant flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  <span className="text-xs font-bold text-foreground uppercase">
                    {lastResult.status || 'Completed'}
                  </span>
                  {lastResult.latency_ms !== undefined && (
                    <span className="text-xs font-mono text-muted-foreground">
                      {Math.round(lastResult.latency_ms)}ms
                    </span>
                  )}
                </div>
                {lastResult.trace_id && (
                  <button
                    type="button"
                    onClick={() =>
                      onInspectTrace({
                        trace_id: lastResult.trace_id,
                        workflow_id: asset.id,
                        workflow_name: asset.name,
                        status: lastResult.status || 'completed',
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect Full Trace
                  </button>
                )}
              </div>
              <div className="p-4 max-h-80 overflow-y-auto">
                {typeof lastResult.result === 'string' ? (
                  <FormattedMarkdown content={lastResult.result} />
                ) : (
                  <JsonTreeView data={lastResult.result ?? lastResult} />
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom-Aligned Execute Bar */}
        <div className="px-6 py-4 border-t border-outline-variant bg-card shrink-0">
          <button
            type="button"
            disabled={!canRun || executeMutation.isPending}
            onClick={handleRunJson}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-card text-sm font-semibold text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
          >
            {executeMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Executing...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run Execution
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

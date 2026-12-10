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
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Run ${asset.name}`}
    >
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs" onClick={onClose} />
      {/* Wide desktop drawer (~760px) so nested JSON keys and toolbar actions never clip */}
      <div className="relative z-10 w-full sm:w-[640px] lg:w-[760px] max-w-full bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                asset.asset_type === 'agent'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-cyan-100 text-cyan-700'
              }`}
            >
              {asset.asset_type === 'agent' ? (
                <Bot className="h-5 w-5" />
              ) : (
                <Workflow className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">{asset.name}</h2>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="capitalize">{asset.asset_type} Runner</span>
                <span>·</span>
                <span className={canRun ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                  {canRun ? 'Ready' : !asset.is_enabled ? 'Disabled' : 'Not Runnable'}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close runner drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Disabled Warning */}
        {!canRun && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2 shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {!asset.is_enabled
                ? 'This asset is currently disabled. Enable it from Studio before executing.'
                : 'This asset references a disabled or unregistered node and cannot run.'}
            </span>
          </div>
        )}

        {/* Scrollable Body: Input JSON expands to fill available height above sticky footer */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
          <div className="flex-1 flex flex-col min-h-[260px] gap-2">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <label
                htmlFor="studio-runner-json"
                className="text-xs font-bold uppercase tracking-wider text-slate-500"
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
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Reset Sample
                </button>
              </div>
            </div>

            <textarea
              id="studio-runner-json"
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              className="flex-1 w-full min-h-[220px] resize-y font-mono text-xs p-3.5 rounded-xl border border-slate-200 bg-secondary text-slate-900 focus:bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              spellCheck={false}
            />
            {jsonError && <p className="text-xs text-rose-600 font-medium shrink-0">{jsonError}</p>}
          </div>

          {runError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2 shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{runError}</span>
            </div>
          )}

          {lastResult && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden shrink-0">
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-800 uppercase">
                    {lastResult.status || 'Completed'}
                  </span>
                  {lastResult.latency_ms !== undefined && (
                    <span className="text-xs font-mono text-slate-500">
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
        <div className="px-5 py-4 border-t border-slate-200 bg-white shrink-0">
          <button
            type="button"
            disabled={!canRun || executeMutation.isPending}
            onClick={handleRunJson}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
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

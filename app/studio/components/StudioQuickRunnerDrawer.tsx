'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Code2,
  Eye,
  Loader2,
  MessageSquare,
  Play,
  RotateCcw,
  Send,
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

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  traceId?: string;
  latencyMs?: number;
  status?: string;
  rawResult?: any;
}

export default function StudioQuickRunnerDrawer({
  asset,
  onClose,
  onInspectTrace,
}: StudioQuickRunnerDrawerProps) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'json' | 'chat'>('json');
  const [jsonInput, setJsonInput] = useState('{}');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [lastResult, setLastResult] = useState<any | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const specQuery = useQuery({
    queryKey: ['studio', 'invocation-spec', asset?.id ?? 'none'] as const,
    queryFn: () => api.getWorkflowInvocationSpec(asset!.id),
    enabled: Boolean(asset?.id),
    staleTime: 60 * 1000,
  });

  // Reset state whenever selected asset changes
  useEffect(() => {
    if (!asset) return;
    setMode(asset.asset_type === 'agent' ? 'chat' : 'json');
    setChatTurns([]);
    setChatInput('');
    setLastResult(null);
    setRunError(null);
    setJsonError(null);
  }, [asset?.id, asset?.asset_type]);

  // Seed JSON textarea from resolved sample_payload
  useEffect(() => {
    if (specQuery.data?.sample_payload) {
      setJsonInput(JSON.stringify(specQuery.data.sample_payload, null, 2));
    } else if (specQuery.isSuccess) {
      setJsonInput('{\n  "query": "Hello"\n}');
    }
  }, [specQuery.data, specQuery.isSuccess]);

  // Close on Escape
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

  const handleSendChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const message = chatInput.trim();
    if (!message || executeMutation.isPending) return;

    setChatInput('');
    setRunError(null);
    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: 'user', content: message };
    setChatTurns((prev) => [...prev, userTurn]);

    // Map user message onto the primary string field if defined in sample_payload, plus standard keys
    const sample = specQuery.data?.sample_payload || {};
    const primaryStringKey = Object.entries(sample).find(
      ([, v]) => typeof v === 'string',
    )?.[0];
    const payload: Record<string, any> = {
      ...sample,
      query: message,
      message,
      input: message,
    };
    if (primaryStringKey) {
      payload[primaryStringKey] = message;
    }

    try {
      const res = await executeMutation.mutateAsync(payload);
      const rawOut = res?.result;
      const answerText =
        typeof rawOut === 'string'
          ? rawOut
          : rawOut?.answer ||
            rawOut?.response ||
            rawOut?.output ||
            rawOut?.message ||
            (rawOut ? JSON.stringify(rawOut, null, 2) : 'Execution completed with no text output.');
      setChatTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: String(answerText),
          traceId: res?.trace_id,
          latencyMs: res?.latency_ms,
          status: res?.status,
          rawResult: rawOut,
        },
      ]);
    } catch (err: any) {
      setChatTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Execution failed: ${err?.message || 'Unknown error'}`,
          status: 'failed',
        },
      ]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Run ${asset.name}`}>
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full sm:w-[540px] max-w-full bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                asset.asset_type === 'agent'
                  ? 'bg-violet-100 text-violet-700'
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

        {/* Mode Tabs */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'chat' ? 'bg-white text-violet-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat Mode
            </button>
            <button
              type="button"
              onClick={() => setMode('json')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'json' ? 'bg-white text-violet-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              JSON Payload
            </button>
          </div>

          {mode === 'chat' && chatTurns.length > 0 && (
            <button
              type="button"
              onClick={() => setChatTurns([])}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Session
            </button>
          )}
        </div>

        {/* Disabled Warning */}
        {!canRun && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {!asset.is_enabled
                ? 'This asset is currently disabled. Enable it from Studio before executing.'
                : 'This asset references a disabled or unregistered node and cannot run.'}
            </span>
          </div>
        )}

        {/* Drawer Body */}
        {mode === 'json' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="studio-runner-json" className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Input Payload (JSON)
                </label>
                <div className="flex items-center gap-2">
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
                    className="text-xs font-semibold text-violet-600 hover:text-violet-800 cursor-pointer"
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
                rows={8}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                className="w-full font-mono text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-100 outline-none"
                spellCheck={false}
              />
              {jsonError && <p className="text-xs text-rose-600 font-medium">{jsonError}</p>}
            </div>

            <button
              type="button"
              disabled={!canRun || executeMutation.isPending}
              onClick={handleRunJson}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm"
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

            {runError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{runError}</span>
              </div>
            )}

            {lastResult && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden">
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
                      className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-800 cursor-pointer"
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
        ) : (
          /* Chat Input Mode */
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {chatTurns.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-400">
                  <Bot className="h-10 w-10 mb-3 text-violet-300" />
                  <p className="text-sm font-semibold text-slate-600">
                    Test {asset.name} interactively
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs">
                    Send a message below to execute this {asset.asset_type} and inspect its response
                    and execution trace.
                  </p>
                </div>
              ) : (
                chatTurns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm ${
                        turn.role === 'user'
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-100 text-slate-800 border border-slate-200'
                      }`}
                    >
                      {turn.role === 'assistant' ? (
                        <FormattedMarkdown content={turn.content} />
                      ) : (
                        <p className="whitespace-pre-wrap">{turn.content}</p>
                      )}
                    </div>
                    {turn.role === 'assistant' && turn.traceId && (
                      <div className="mt-1 flex items-center gap-3 px-1">
                        {turn.latencyMs !== undefined && (
                          <span className="text-[11px] font-mono text-slate-400">
                            {Math.round(turn.latencyMs)}ms
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onInspectTrace({
                              trace_id: turn.traceId!,
                              workflow_id: asset.id,
                              workflow_name: asset.name,
                              status: turn.status || 'completed',
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-600 hover:text-violet-800 cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          Inspect Trace
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}

              {executeMutation.isPending && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
                  Running {asset.name}...
                </div>
              )}
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-4 border-t border-slate-200 bg-white flex items-end gap-2"
            >
              <textarea
                rows={2}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendChat();
                  }
                }}
                disabled={!canRun || executeMutation.isPending}
                placeholder={`Ask ${asset.name} anything...`}
                aria-label="Chat message input"
                className="flex-1 resize-none text-sm px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-100 outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!canRun || !chatInput.trim() || executeMutation.isPending}
                aria-label="Send message"
                className="p-3 rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

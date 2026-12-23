'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type {
  TestConfiguredToolPayload,
  TestConfiguredToolResponse,
  ToolParameterBinding,
} from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

export interface ToolTestTarget {
  mode?: 'v2' | 'legacy';
  title: string;
  subtitle?: string;
  toolId?: string | null;
  baseNodeName?: string | null;
  canTest: boolean;
  disabledReason?: string;
  sampleInput: Record<string, any>;
  properties?: Record<string, any>;
  parameterBindings?: ToolParameterBinding[];
  customerId?: string | null;
}

interface StudioToolTestDrawerProps {
  target: ToolTestTarget | null;
  onClose: () => void;
}

/**
 * Popout drawer for testing a Single-Purpose Configured Tool (saved or draft)
 * with formatted JSON input/output, execution status + latency, and 1-click Copy JSON buttons.
 */
export default function StudioToolTestDrawer({ target, onClose }: StudioToolTestDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(target), onClose);
  const defaultFormattedSample = useMemo(
    () => JSON.stringify(target?.sampleInput ?? {}, null, 2),
    [target],
  );

  const [jsonInput, setJsonInput] = useState(defaultFormattedSample);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [result, setResult] = useState<TestConfiguredToolResponse | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [copiedInput, setCopiedInput] = useState(false);
  const [copiedOutput, setCopiedOutput] = useState(false);

  useEffect(() => {
    setJsonInput(defaultFormattedSample);
    setJsonError(null);
    setResult(null);
    setRequestError(null);
  }, [defaultFormattedSample]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  const testMutation = useMutation({
    mutationFn: async (payload: TestConfiguredToolPayload): Promise<TestConfiguredToolResponse> => {
      if (target?.mode === 'v2' && target.toolId) {
        const v2Res = await api.executeStudioV2Tool(
          target.toolId,
          payload.input_data ?? {},
          payload.customer_id ?? undefined,
        );
        return {
          status: v2Res.status === 'completed' ? 'completed' : 'failed',
          tool_name: v2Res.tool_slug,
          latency_ms: v2Res.latency_ms ?? 0,
          output: v2Res.output,
          error:
            v2Res.error ||
            (v2Res.status === 'paused_hitl'
              ? `Paused for Human Approval (${v2Res.pending_action_short_code || v2Res.pending_action_id})`
              : null),
          violations: [],
          effective_dynamic_input: payload.input_data ?? {},
        };
      }
      return api.testConfiguredTool(payload);
    },
    onSuccess: (res) => {
      setResult(res);
      setRequestError(null);
    },
    onError: (err: any) => {
      setRequestError(err?.message || 'Tool test failed.');
    },
  });

  if (!target) return null;

  const formattedOutput =
    result !== null
      ? JSON.stringify(
          result.status === 'completed'
            ? result.output
            : {
                error: result.error || 'Tool execution failed',
                violations: result.violations,
                output: result.output,
              },
          null,
          2,
        )
      : '';

  const copyText = async (text: string, which: 'input' | 'output') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'input') {
        setCopiedInput(true);
        setTimeout(() => setCopiedInput(false), 1800);
      } else {
        setCopiedOutput(true);
        setTimeout(() => setCopiedOutput(false), 1800);
      }
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleRunTest = () => {
    let parsed: Record<string, any>;
    try {
      const raw = JSON.parse(jsonInput || '{}');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        setJsonError('Input payload must be a JSON object.');
        return;
      }
      parsed = raw;
      setJsonError(null);
    } catch {
      setJsonError('Invalid JSON syntax. Fix or format input JSON before running.');
      return;
    }

    setRequestError(null);
    testMutation.mutate({
      ...(target.toolId ? { tool_id: target.toolId } : {}),
      ...(target.baseNodeName ? { base_node_name: target.baseNodeName } : {}),
      ...(target.properties ? { properties: target.properties } : {}),
      ...(target.parameterBindings ? { parameter_bindings: target.parameterBindings } : {}),
      ...(target.customerId && target.customerId !== 'all'
        ? { customer_id: target.customerId }
        : {}),
      input_data: parsed,
    });
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Test Tool ${target.title}`}
    >
      <div className="fixed inset-0 bg-foreground/40 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 w-full md:w-1/2 bg-card text-card-foreground h-full shadow-2xl flex flex-col border-l border-border">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-card bg-primary/10 text-primary shrink-0">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-foreground truncate">{target.title}</h2>
              <p className="text-xs text-muted-foreground truncate">
                {target.subtitle || 'Tool Sandbox Runner'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test tool drawer"
            className="p-1.5 rounded-field text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!target.canTest && (
          <div className="mx-5 mt-4 p-3 rounded-card bg-warning-container text-on-warning-container border border-border text-xs flex items-start gap-2 shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {target.disabledReason ||
                'Isolated testing is disabled on the parent Base Tool. Ask a Tenant Admin to enable node testing.'}
            </span>
          </div>
        )}

        {/* Body: Formatted Input JSON & Output Status/JSON */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="studio-tool-test-input"
                className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
              >
                Dynamic Input Payload (JSON)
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
                    setJsonInput(defaultFormattedSample);
                    setJsonError(null);
                  }}
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Reset Sample
                </button>
                <button
                  type="button"
                  onClick={() => copyText(jsonInput, 'input')}
                  aria-label="Copy input JSON"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-field border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                >
                  {copiedInput ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <textarea
              id="studio-tool-test-input"
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              rows={8}
              spellCheck={false}
              className="w-full font-mono text-xs p-3.5 rounded-card border border-border bg-secondary text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-ring/20 outline-none resize-y"
            />
            {jsonError && <p className="text-xs text-destructive font-medium">{jsonError}</p>}
          </div>

          {requestError && (
            <div
              role="alert"
              className="p-3.5 rounded-card bg-error-container text-on-error-container border border-border text-xs flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{requestError}</span>
            </div>
          )}

          {result && (
            <div className="rounded-card border border-border bg-secondary/40 overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-card border-b border-border flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {result.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-destructive" aria-hidden="true" />
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold uppercase ${
                      result.status === 'completed'
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    {result.status}
                  </span>
                  <span className="text-xs font-mono text-muted-foreground">
                    {Math.round(result.latency_ms)}ms
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => copyText(formattedOutput, 'output')}
                  aria-label="Copy output JSON"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                >
                  {copiedOutput ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Copy JSON</span>
                    </>
                  )}
                </button>
              </div>

              <pre
                aria-label="Formatted tool output JSON"
                className="p-4 text-xs font-mono text-foreground overflow-x-auto max-h-80 overflow-y-auto whitespace-pre-wrap break-words"
              >
                {formattedOutput}
              </pre>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-4 border-t border-border bg-card shrink-0">
          <button
            type="button"
            disabled={!target.canTest || testMutation.isPending}
            onClick={handleRunTest}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-field text-sm font-semibold text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {testMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Testing Tool...</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>Run Tool Test</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

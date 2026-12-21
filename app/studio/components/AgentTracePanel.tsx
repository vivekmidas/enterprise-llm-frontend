'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  PauseCircle,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { AgentReasoningStep, AgentTraceEvent } from '@/lib/types/studio';

interface AgentTracePanelProps {
  trace?: AgentTraceEvent[];
  steps?: AgentReasoningStep[];
  llmMode?: 'llm' | 'deterministic_fallback';
  llmModel?: string | null;
  llmFallbackReason?: string | null;
  totalLatencyMs?: number;
  llmLatencyMs?: number;
  toolLatencyMs?: number;
  availableTools?: string[];
  tokenUsage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number } | null;
  traceId?: string | null;
  onEditTool?: (slug: string) => void;
  canEditTool?: (slug: string) => boolean;
  onOpenGraph?: () => void;
}

function formatMs(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms)) return '0ms';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

function formatJson(value: unknown): string {
  if (value === undefined) return '—';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function statusBadge(status: string) {
  switch (status) {
    case 'COMPLETED':
      return {
        icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />,
        className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
        label: 'OK',
      };
    case 'PAUSED_HITL':
      return {
        icon: <PauseCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />,
        className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        label: 'HITL',
      };
    case 'SKIPPED':
      return {
        icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />,
        className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
        label: 'SKIPPED',
      };
    default:
      return {
        icon: <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />,
        className: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
        label: 'ERROR',
      };
  }
}

function kindLabel(kind: AgentTraceEvent['kind']) {
  switch (kind) {
    case 'llm_call':
      return { icon: <Bot className="h-3 w-3" />, label: 'LLM' };
    case 'tool_call':
      return { icon: <Wrench className="h-3 w-3" />, label: 'TOOL' };
    case 'hitl_pause':
      return { icon: <PauseCircle className="h-3 w-3" />, label: 'HITL' };
    case 'tool_skipped':
      return { icon: <AlertTriangle className="h-3 w-3" />, label: 'UNBOUND TOOL' };
    case 'fallback':
      return { icon: <AlertTriangle className="h-3 w-3" />, label: 'FALLBACK' };
  }
}

export default function AgentTracePanel({
  trace = [],
  steps = [],
  llmMode,
  llmModel,
  llmFallbackReason,
  totalLatencyMs = 0,
  llmLatencyMs = 0,
  toolLatencyMs = 0,
  availableTools = [],
  tokenUsage,
  traceId,
  onEditTool,
  canEditTool,
  onOpenGraph,
}: AgentTracePanelProps) {
  const hasAnomaly =
    llmMode === 'deterministic_fallback' ||
    trace.some((ev) => ev.status === 'SKIPPED' || ev.status === 'ERROR' || ev.kind === 'tool_skipped') ||
    steps.some((st) => st.status === 'SKIPPED' || st.status === 'ERROR');

  const [traceOpen, setTraceOpen] = useState(hasAnomaly);
  const [expandedSeqs, setExpandedSeqs] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    for (const ev of trace) {
      if (ev.status === 'SKIPPED' || ev.status === 'ERROR' || ev.kind === 'tool_call') {
        initial[ev.seq] = true;
      }
    }
    return initial;
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const maxEventLatency = Math.max(1, totalLatencyMs, ...trace.map((ev) => ev.latency_ms || 0));

  const copyText = (key: string, value: unknown) => {
    const text = formatJson(value);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1200);
  };

  if (trace.length === 0 && steps.length === 0 && !llmMode) return null;

  return (
    <div className="rounded-xl border border-border bg-muted/25 text-[11px] overflow-hidden">
      {/* Compact Run Summary Bar */}
      <button
        type="button"
        onClick={() => setTraceOpen((prev) => !prev)}
        className="w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 hover:bg-muted/40 transition-colors cursor-pointer text-left"
      >
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {traceOpen ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
          <span className="font-semibold text-foreground">
            Trace ({trace.length || steps.length})
          </span>
          {llmMode === 'llm' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
              <Bot className="h-2.5 w-2.5" />
              {llmModel || 'LLM'}
            </span>
          ) : llmMode === 'deterministic_fallback' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-2.5 w-2.5" />
              Fallback
            </span>
          ) : null}
          {tokenUsage?.total_tokens ? (
            <span className="rounded-full border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
              {tokenUsage.total_tokens} tok
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenGraph && trace.length > 0 && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onOpenGraph();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenGraph();
                }
              }}
              className="rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/20 cursor-pointer"
            >
              Open graph
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground shrink-0">
            <Clock className="h-3 w-3" />
            {formatMs(totalLatencyMs)}
          </span>
        </div>
      </button>

      {traceOpen && (
        <div className="border-t border-border px-2.5 py-2 space-y-2">
          {/* Latency Breakdown & Attached Tools */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-muted-foreground">
            <span>Total: <strong className="text-foreground">{formatMs(totalLatencyMs)}</strong></span>
            <span>LLM: <strong className="text-foreground">{formatMs(llmLatencyMs)}</strong></span>
            <span>Tools: <strong className="text-foreground">{formatMs(toolLatencyMs)}</strong></span>
            {availableTools.length > 0 && (
              <span className="w-full font-sans text-[10px] text-muted-foreground">
                Bound tools sent:{' '}
                <code className="font-mono text-foreground">{availableTools.join(', ')}</code>
              </span>
            )}
          </div>

          {llmFallbackReason && (
            <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[10px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
              <div className="min-w-0 break-words">
                <span className="font-semibold">Deterministic fallback:</span> {llmFallbackReason}
              </div>
            </div>
          )}

          {/* Chronological Execution Trace Events */}
          {trace.length > 0 ? (
            <div className="space-y-1.5">
              {trace.map((ev) => {
                const badge = statusBadge(ev.status);
                const k = kindLabel(ev.kind);
                const isExpanded = Boolean(expandedSeqs[ev.seq]);
                const barPct = Math.min(100, Math.max(2, Math.round(((ev.latency_ms || 0) / maxEventLatency) * 100)));
                const isEditableTool =
                  ev.kind === 'tool_call' && onEditTool && canEditTool && canEditTool(ev.name);

                return (
                  <div key={ev.seq} className="rounded-lg border border-border bg-background/80 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSeqs((prev) => ({ ...prev, [ev.seq]: !prev[ev.seq] }))
                        }
                        className="flex flex-1 items-center gap-1.5 min-w-0 text-left cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                        )}
                        {badge.icon}
                        <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-1 py-0.5 font-mono text-[9px] font-semibold text-muted-foreground shrink-0">
                          {k.icon}
                          {k.label}
                        </span>
                        <span className="font-mono font-semibold text-foreground truncate">
                          {ev.name}
                        </span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isEditableTool && (
                          <button
                            type="button"
                            onClick={() => onEditTool(ev.name)}
                            className="text-[10px] font-medium text-primary hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                        <span className={`rounded border px-1 py-0.5 font-mono text-[9px] font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground w-[44px] text-right">
                          {formatMs(ev.latency_ms)}
                        </span>
                      </div>
                    </div>

                    {/* Relative Latency Bar */}
                    {ev.latency_ms > 0 && (
                      <div className="h-0.5 w-full bg-muted">
                        <div
                          className={
                            ev.status === 'ERROR'
                              ? 'h-full bg-rose-500'
                              : ev.kind === 'llm_call'
                                ? 'h-full bg-primary/70'
                                : 'h-full bg-emerald-500/80'
                          }
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    )}

                    {isExpanded && (
                      <div className="border-t border-border bg-muted/20 px-2 py-2 space-y-2 font-mono text-[10px]">
                        {ev.error && (
                          <div className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-700 dark:text-rose-300 break-words">
                            {ev.error}
                          </div>
                        )}
                        {ev.input !== undefined && ev.input !== null && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-sans font-semibold text-muted-foreground uppercase tracking-wide text-[9px]">
                                Input
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText(`in-${ev.seq}`, ev.input)}
                                className="inline-flex items-center gap-0.5 font-sans text-[9px] text-muted-foreground hover:text-foreground cursor-pointer"
                              >
                                {copiedKey === `in-${ev.seq}` ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                                Copy
                              </button>
                            </div>
                            <pre className="max-h-36 overflow-auto rounded border border-border bg-background p-1.5 text-[10px] text-foreground whitespace-pre-wrap break-words">
                              {formatJson(ev.input)}
                            </pre>
                          </div>
                        )}
                        {ev.output !== undefined && ev.output !== null && (
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-sans font-semibold text-muted-foreground uppercase tracking-wide text-[9px]">
                                Output
                              </span>
                              <button
                                type="button"
                                onClick={() => copyText(`out-${ev.seq}`, ev.output)}
                                className="inline-flex items-center gap-0.5 font-sans text-[9px] text-muted-foreground hover:text-foreground cursor-pointer"
                              >
                                {copiedKey === `out-${ev.seq}` ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                                Copy
                              </button>
                            </div>
                            <pre className="max-h-48 overflow-auto rounded border border-border bg-background p-1.5 text-[10px] text-foreground whitespace-pre-wrap break-words">
                              {formatJson(ev.output)}
                            </pre>
                          </div>
                        )}
                        {ev.tokens && (ev.tokens.prompt_tokens != null || ev.tokens.completion_tokens != null) && (
                          <div className="flex flex-wrap gap-3 text-[9px] text-muted-foreground">
                            <span>Prompt: {ev.tokens.prompt_tokens ?? '—'}</span>
                            <span>Completion: {ev.tokens.completion_tokens ?? '—'}</span>
                            <span>Total: {ev.tokens.total_tokens ?? '—'}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1.5 font-mono text-[10px]">
              {steps.map((st) => {
                const badge = statusBadge(st.status);
                return (
                  <div key={st.iteration} className="rounded-lg border border-border bg-background/80 p-2 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold">
                        {badge.icon}
                        Step {st.iteration} · {st.tool_slug || 'reason'}
                      </span>
                      {st.latency_ms != null && (
                        <span className="text-muted-foreground">{formatMs(st.latency_ms)}</span>
                      )}
                    </div>
                    <div className="text-muted-foreground break-words">{st.observation}</div>
                    {Object.keys(st.proposed_inputs || {}).length > 0 && (
                      <pre className="max-h-28 overflow-auto rounded border border-border bg-muted/30 p-1.5 whitespace-pre-wrap break-words">
                        {formatJson(st.proposed_inputs)}
                      </pre>
                    )}
                    {st.output !== undefined && st.output !== null && (
                      <pre className="max-h-32 overflow-auto rounded border border-border bg-muted/30 p-1.5 whitespace-pre-wrap break-words">
                        {formatJson(st.output)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {traceId && (
            <div className="text-[9px] font-mono text-muted-foreground truncate pt-0.5">
              trace_id: {traceId}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

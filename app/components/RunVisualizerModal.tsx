'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ReactFlow,
  Background,
  Controls,
  type Node,
  type Edge,
  useNodesState,
  useEdgesState,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CustomNode } from './reactflow/CustomNode';
import { JsonTreeView } from './JsonTreeView';
import { api } from '@/lib/api';
import { traceQueries, workflowQueries } from '@/lib/queries';
import type { AgentTraceEvent } from '@/lib/types/studio';
import { X, Play, Square, RefreshCw, Clock, Activity, AlertCircle } from 'lucide-react';

export interface AgentTraceModalPayload {
  agent_id?: string;
  agent_name: string;
  trace_id?: string | null;
  status: string;
  user_message: string;
  final_answer?: string;
  llm_model?: string | null;
  llm_mode?: 'llm' | 'deterministic_fallback' | 'error';
  total_latency_ms?: number;
  llm_latency_ms?: number;
  tool_latency_ms?: number;
  token_usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number } | null;
  trace_mode?: 'test' | 'prod_off' | 'prod_on';
  events: AgentTraceEvent[];
}

function fmtMs(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms)) return '0ms';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

function AgentGraphAutoFit({
  nodeCount,
  panelOpen,
  containerRef,
}: {
  nodeCount: number;
  panelOpen: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (nodeCount === 0) return;
    let rafId: number | null = null;
    const scheduleFit = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        fitView({ padding: 0.12, maxZoom: 1, duration: 0 });
      });
    };

    // Fit immediately, again once modal/drawer 200ms CSS transitions settle, and on any container resize.
    scheduleFit();
    const timer = window.setTimeout(scheduleFit, 220);

    const el = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (rect && rect.width > 0 && rect.height > 0) {
          scheduleFit();
        }
      });
      observer.observe(el);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [fitView, nodeCount, panelOpen, containerRef]);

  return null;
}

function buildAgentTraceGraph(payload: AgentTraceModalPayload): {
  nodes: Node[];
  edges: Edge[];
  nodeMap: Record<string, any>;
  defaultNodeId: string | null;
} {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const nodeMap: Record<string, any> = {};
  const centerX = 24;
  let y = 20;
  let prevNodeId: string | null = null;
  let defaultNodeId: string | null = null;

  const pushEdge = (source: string, target: string) => {
    edges.push({
      id: `e-${source}-${target}`,
      source,
      target,
      type: 'smoothstep',
      style: { stroke: 'var(--border)', strokeWidth: 1.5 },
    });
  };

  // 1. User Input node
  const inputId = 'agent-input';
  nodes.push({
    id: inputId,
    type: 'default',
    position: { x: centerX + 20, y },
    style: {
      width: 320,
      borderRadius: 12,
      border: '1px solid var(--border)',
      background: 'var(--card)',
      color: 'var(--foreground)',
      padding: 10,
      textAlign: 'left',
      fontSize: 12,
    },
    data: {
      label: (
        <div className="space-y-1 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              USER INPUT
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">t+0ms</span>
          </div>
          <div className="text-xs font-semibold truncate">&ldquo;{payload.user_message}&rdquo;</div>
        </div>
      ),
    },
  });
  nodeMap[inputId] = {
    id: inputId,
    kind: 'input',
    title: 'USER INPUT',
    subtitle: `seq 0 · t+0ms · mode: ${payload.trace_mode || 'test'}`,
    status: 'OK',
    latency_ms: 0,
    detailsLabel: 'Incoming Message',
    detailsContent: { message: payload.user_message },
    event: null,
  };
  prevNodeId = inputId;
  y += 96;

  // 2. Group consecutive tool events by iteration into dashed Sequential Execution frames
  const events = payload.events || [];
  let i = 0;
  let llmCount = 0;

  while (i < events.length) {
    const ev = events[i];
    const isToolKind =
      ev.kind === 'tool_call' || ev.kind === 'hitl_pause' || ev.kind === 'tool_skipped';

    if (isToolKind) {
      const iter = ev.iteration;
      const batch: AgentTraceEvent[] = [];
      while (
        i < events.length &&
        events[i].iteration === iter &&
        (events[i].kind === 'tool_call' ||
          events[i].kind === 'hitl_pause' ||
          events[i].kind === 'tool_skipped')
      ) {
        batch.push(events[i]);
        i += 1;
      }

      const groupId = `iter-seq-${iter}-${batch[0].seq}`;
      const groupHeight = 44 + batch.length * 76 + (batch.length - 1) * 20;
      nodes.push({
        id: groupId,
        type: 'group',
        position: { x: centerX - 10, y },
        selectable: false,
        draggable: false,
        style: {
          width: 380,
          height: groupHeight,
          borderRadius: 12,
          border: '1px dashed var(--border)',
          background: 'rgba(148, 163, 184, 0.06)',
          padding: 0,
        },
        data: { label: '' },
      });

      const headerId = `${groupId}-header`;
      nodes.push({
        id: headerId,
        type: 'default',
        parentId: groupId,
        extent: 'parent',
        position: { x: 12, y: 8 },
        selectable: false,
        draggable: false,
        style: {
          width: 356,
          background: 'transparent',
          border: 'none',
          padding: 0,
          boxShadow: 'none',
          fontSize: 11,
        },
        data: {
          label: (
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="font-semibold">Iteration {iter} · Sequential Execution</span>
              <span className="font-mono">{batch.length} {batch.length === 1 ? 'call' : 'calls'}</span>
            </div>
          ),
        },
      });

      let innerY = 34;
      for (const tev of batch) {
        const nid = `ev-${tev.seq}`;
        const isWarn = tev.status === 'PAUSED_HITL' || tev.status === 'SKIPPED';
        const isErr = tev.status === 'ERROR';
        const accent = isErr
          ? 'text-rose-600 dark:text-rose-400'
          : isWarn
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-emerald-600 dark:text-emerald-400';
        const borderColor = isErr
          ? 'rgba(244,63,94,0.6)'
          : isWarn
            ? 'rgba(245,158,11,0.6)'
            : 'rgba(16,185,129,0.55)';
        const statusLabel = tev.status === 'COMPLETED' ? 'OK' : tev.status === 'PAUSED_HITL' ? 'HITL' : tev.status;
        const pinnedKeys = tev.metadata?.pinned_params
          ? Object.keys(tev.metadata.pinned_params).length
          : 0;
        const versionTag = tev.metadata?.version ? `v${tev.metadata.version}` : tev.kind.toUpperCase();

        nodes.push({
          id: nid,
          type: 'default',
          parentId: groupId,
          extent: 'parent',
          position: { x: 12, y: innerY },
          style: {
            width: 356,
            borderRadius: 12,
            border: `1.5px solid ${borderColor}`,
            background: 'var(--card)',
            color: 'var(--foreground)',
            padding: 10,
            textAlign: 'left',
            fontSize: 12,
          },
          data: {
            label: (
              <div className="space-y-1 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold truncate ${accent}`}>
                    #{tev.seq} · {tev.kind === 'hitl_pause' ? 'HITL' : tev.kind === 'tool_skipped' ? 'SKIPPED' : 'TOOL'} · {tev.name}
                  </span>
                  <span className={`text-[11px] font-bold shrink-0 ${accent}`}>{statusLabel}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                  <span>{versionTag}{pinnedKeys > 0 ? ` · ${pinnedKeys} pinned` : ''}</span>
                  <span>{fmtMs(tev.latency_ms)}</span>
                </div>
              </div>
            ),
          },
        });
        nodeMap[nid] = {
          id: nid,
          kind: 'tool',
          title: `${tev.kind === 'hitl_pause' ? 'HITL' : tev.kind === 'tool_skipped' ? 'SKIPPED' : 'TOOL'} · ${tev.name}`,
          subtitle: `seq ${tev.seq} · iteration ${tev.iteration}${tev.metadata?.version ? ` · v${tev.metadata.version}` : ''} · ${fmtMs(tev.latency_ms)}`,
          status: statusLabel,
          latency_ms: tev.latency_ms,
          error: tev.error,
          event: tev,
        };
        if (prevNodeId) pushEdge(prevNodeId, nid);
        prevNodeId = nid;
        innerY += 96;
      }

      y += groupHeight + 34;
      continue;
    }

    // LLM call or Fallback node
    i += 1;
    const nid = `ev-${ev.seq}`;
    const isLlm = ev.kind === 'llm_call';
    if (isLlm) llmCount += 1;
    if (isLlm && !defaultNodeId) defaultNodeId = nid;

    const isErr = ev.status === 'ERROR';
    const isFallback = ev.kind === 'fallback';
    const borderColor = isErr
      ? 'rgba(244,63,94,0.6)'
      : isFallback
        ? 'rgba(245,158,11,0.6)'
        : 'rgba(59,130,246,0.55)';
    const accent = isErr
      ? 'text-rose-600 dark:text-rose-400'
      : isFallback
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-primary';
    const emittedCalls = Array.isArray(ev.output?.tool_calls) ? ev.output.tool_calls : [];
    const totalTok = ev.tokens?.total_tokens;
    const statusLabel = ev.status === 'COMPLETED' ? 'OK' : ev.status;

    nodes.push({
      id: nid,
      type: 'default',
      position: { x: centerX, y },
      style: {
        width: 360,
        borderRadius: 12,
        border: `1.5px solid ${borderColor}`,
        background: 'var(--card)',
        color: 'var(--foreground)',
        padding: 10,
        textAlign: 'left',
        fontSize: 12,
      },
      data: {
        label: (
          <div className="space-y-1.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-bold truncate ${accent}`}>
                {isLlm ? `● LLM CALL #${llmCount} · ${ev.name}` : `⚠ FALLBACK · ${ev.name}`}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                {fmtMs(ev.latency_ms)}{totalTok ? ` · ${totalTok} tok` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              {isLlm && (
                <span className="px-1.5 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary font-medium">
                  {ev.reasoning ? 'Reasoning captured' : payload.trace_mode === 'prod_off' ? 'Prompt hidden' : 'No reasoning'}
                </span>
              )}
              {emittedCalls.slice(0, 3).map((tc: any, idx: number) => (
                <span
                  key={idx}
                  className="px-1.5 py-0.5 rounded border border-border bg-muted/60 font-mono text-[10px]"
                >
                  → {tc.name}
                </span>
              ))}
              {emittedCalls.length > 3 && (
                <span className="text-[10px] text-muted-foreground">+{emittedCalls.length - 3} more</span>
              )}
              {!isLlm && ev.error && (
                <span className="text-amber-600 dark:text-amber-400 truncate max-w-[320px]">{ev.error}</span>
              )}
            </div>
          </div>
        ),
      },
    });
    nodeMap[nid] = {
      id: nid,
      kind: isLlm ? 'llm' : 'fallback',
      title: isLlm ? `LLM CALL #${llmCount} · ${ev.name}` : `FALLBACK · ${ev.name}`,
      subtitle: `seq ${ev.seq} · iteration ${ev.iteration} · ${fmtMs(ev.latency_ms)}${ev.tokens?.prompt_tokens != null ? ` · ${ev.tokens.prompt_tokens} in / ${ev.tokens.completion_tokens ?? 0} out tok` : ''}`,
      status: statusLabel,
      latency_ms: ev.latency_ms,
      error: ev.error,
      event: ev,
    };
    if (prevNodeId) pushEdge(prevNodeId, nid);
    prevNodeId = nid;
    y += 108;
  }

  // 3. Final Answer / Failure node
  const outId = 'agent-output';
  const isRunError = payload.status === 'ERROR';
  const isRunHitl = payload.status === 'PAUSED_HITL';
  const outBorder = isRunError
    ? 'rgba(244,63,94,0.6)'
    : isRunHitl
      ? 'rgba(245,158,11,0.6)'
      : 'rgba(16,185,129,0.5)';
  const outText = isRunError
    ? 'text-rose-600 dark:text-rose-400'
    : isRunHitl
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';
  nodes.push({
    id: outId,
    type: 'default',
    position: { x: centerX + 20, y },
    style: {
      width: 320,
      borderRadius: 12,
      border: `1.5px solid ${outBorder}`,
      background: 'var(--card)',
      color: 'var(--foreground)',
      padding: 10,
      textAlign: 'left',
      fontSize: 12,
    },
    data: {
      label: (
        <div className="space-y-1 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] font-bold uppercase tracking-wide ${outText}`}>
              {isRunError ? 'RUN FAILED' : isRunHitl ? 'PAUSED FOR HITL' : 'FINAL ANSWER'}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{fmtMs(payload.total_latency_ms)}</span>
          </div>
          <div className="text-xs truncate">{payload.final_answer || 'Completed.'}</div>
        </div>
      ),
    },
  });
  nodeMap[outId] = {
    id: outId,
    kind: 'output',
    title: isRunError ? 'RUN FAILED' : isRunHitl ? 'PAUSED FOR HITL' : 'FINAL ANSWER',
    subtitle: `total ${fmtMs(payload.total_latency_ms)} · status: ${payload.status}`,
    status: payload.status === 'COMPLETED' ? 'OK' : payload.status === 'PAUSED_HITL' ? 'HITL' : payload.status,
    latency_ms: payload.total_latency_ms || 0,
    error: isRunError ? payload.final_answer : null,
    detailsLabel: isRunError ? 'Failure Message' : 'Response Delivered',
    detailsContent: payload.final_answer || '',
    event: null,
  };
  if (prevNodeId) pushEdge(prevNodeId, outId);

  return {
    nodes,
    edges,
    nodeMap,
    defaultNodeId: defaultNodeId || (events.length === 0 ? outId : inputId),
  };
}

const nodeTypes = {
  custom: CustomNode,
  trigger: CustomNode, // Map trigger/custom to CustomNode
};

/* ==============================================================================
   BLOCK COMMENT: NODE EXECUTION RECORDS (PRD-EXEC-001 / FE-9)
   Backend stores per-node execution info as an ordered list with direct
   `input` and `output` JSON fields (no "data" wrapper envelope):
   trace.agents_executed = [{ node_id, agent_name, label, status,
                              input: { ... }, output: { ... },
                              metadata: { agent_name, status, latency_ms, start_time(_iso),
                                          end_time(_iso), error, ...node metadata } }]
   Latest record per node_id wins (a node may run more than once).
   ============================================================================== */
function mapEdgesWithTracePath(rawEdges: any[], trace: any): Edge[] {
  const routingDecisions: any[] = Array.isArray(trace?.routing_decisions)
    ? trace.routing_decisions
    : [];
  const executedRecords: any[] = Array.isArray(trace?.agents_executed)
    ? trace.agents_executed
    : [];

  const executedOrder = new Map<string, number>();
  executedRecords.forEach((rec, idx) => {
    if (rec?.node_id && !executedOrder.has(String(rec.node_id))) {
      executedOrder.set(String(rec.node_id), idx);
    }
  });

  const decidedSources = new Set<string>();
  const takenPairs = new Set<string>();
  const matchedByPair = new Map<string, string>();

  for (const dec of routingDecisions) {
    const src = dec?.source_node_id ? String(dec.source_node_id) : '';
    if (!src) continue;
    decidedSources.add(src);
    const targets: string[] = Array.isArray(dec?.selected_targets)
      ? dec.selected_targets.map(String)
      : [];
    const matchedConds: string[] = Array.isArray(dec?.matched_conditions)
      ? dec.matched_conditions.map(String)
      : [];
    for (const tgt of targets) {
      const key = `${src}->${tgt}`;
      takenPairs.add(key);
      if (matchedConds.length > 0 && !matchedByPair.has(key)) {
        matchedByPair.set(key, matchedConds.join(', '));
      }
    }
  }

  return (rawEdges || []).map((e: any, idx: number) => {
    const src = String(e.source ?? e.from_node ?? '');
    const tgt = String(e.target ?? e.to_node ?? '');
    const pairKey = `${src}->${tgt}`;
    const rawCond = String(e.condition ?? e.data?.condition ?? '').trim();
    const isFailureCond = rawCond === 'failure' || rawCond === 'has_violations';
    const hasExplicitCond = Boolean(rawCond && rawCond !== 'default' && rawCond !== 'success');

    let pathState: 'taken' | 'skipped' | 'unreached' = 'unreached';
    if (decidedSources.has(src)) {
      pathState = takenPairs.has(pairKey) ? 'taken' : 'skipped';
    } else if (executedOrder.has(src)) {
      // Fallback for older traces recorded before routing_decisions existed.
      const srcIdx = executedOrder.get(src)!;
      const tgtIdx = executedOrder.get(tgt);
      if (tgtIdx !== undefined && tgtIdx > srcIdx) {
        pathState = 'taken';
      } else {
        pathState = 'skipped';
      }
    }

    const baseLabel = rawCond && rawCond !== 'default' ? rawCond : (e.label ? String(e.label) : '');
    const matchedLabel = matchedByPair.get(pairKey);

    if (pathState === 'taken') {
      const stroke = isFailureCond ? '#f43f5e' : '#10b981';
      return {
        ...e,
        id: e.id || `e-${src}-${tgt}-${idx}`,
        source: src,
        target: tgt,
        animated: true,
        label: baseLabel ? `${baseLabel} ✓` : (matchedLabel ? `${matchedLabel} ✓` : 'Taken'),
        style: {
          ...(e.style || {}),
          stroke,
          strokeWidth: 2.5,
          opacity: 1,
        },
        labelStyle: {
          fill: isFailureCond ? '#be123c' : '#047857',
          fontWeight: 700,
          fontSize: 10,
        },
        labelBgStyle: {
          fill: isFailureCond ? '#fff1f2' : '#ecfdf5',
          fillOpacity: 0.95,
        },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      };
    }

    if (pathState === 'skipped') {
      return {
        ...e,
        id: e.id || `e-${src}-${tgt}-${idx}`,
        source: src,
        target: tgt,
        animated: false,
        label: hasExplicitCond ? `${baseLabel} (skipped)` : (baseLabel || undefined),
        style: {
          ...(e.style || {}),
          stroke: '#94a3b8',
          strokeWidth: 1.5,
          strokeDasharray: '5 4',
          opacity: 0.45,
        },
        labelStyle: {
          fill: '#64748b',
          fontWeight: 500,
          fontSize: 10,
        },
        labelBgStyle: {
          fill: '#f8fafc',
          fillOpacity: 0.85,
        },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      };
    }

    return {
      ...e,
      id: e.id || `e-${src}-${tgt}-${idx}`,
      source: src,
      target: tgt,
      label: baseLabel || undefined,
      style: {
        ...(e.style || {}),
        stroke: '#cbd5e1',
        strokeWidth: 1.5,
        opacity: 0.7,
      },
    };
  });
}

const getNodeEntry = (t: any, nodeId: string) => {
  const records = Array.isArray(t?.agents_executed) ? t.agents_executed : [];
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i];
    if (r && typeof r === 'object' && r.node_id === nodeId) return r;
  }
  return t?.context?.nodes?.[nodeId] || null;
};

const getNodeExecution = (t: any, nodeId: string) => {
  const entry = getNodeEntry(t, nodeId);
  if (!entry) return { status: 'idle' as const, output: undefined, error: undefined };
  const meta = entry.metadata || {};
  const status = entry.status || meta.status;
  if (status === 'running') return { status: 'running' as const, output: undefined, error: undefined };
  if (status === 'success') return { status: 'success' as const, output: entry.output ?? entry.data?.output_data, error: undefined };
  if (status === 'failure' || status === 'exception') {
    return { status: 'error' as const, output: undefined, error: meta.error };
  }
  return { status: 'idle' as const, output: undefined, error: undefined };
};

interface RunVisualizerModalProps {
  trace?: any;
  agentTrace?: AgentTraceModalPayload | null;
  isOpen?: boolean;
  onClose: () => void;
}

function storedTraceToAgentPayload(trace: any, isAgentAsset = false): AgentTraceModalPayload | null {
  const executed = Array.isArray(trace?.agents_executed) ? trace.agents_executed : [];
  const rawFinal = trace?.final_response;
  const formattedFinal =
    typeof rawFinal === 'string'
      ? rawFinal
      : rawFinal != null && typeof rawFinal === 'object'
        ? JSON.stringify(rawFinal, null, 2)
        : undefined;
  const hasFinalResponse = Boolean(formattedFinal && formattedFinal.trim().length > 0);
  const isStudioSource =
    trace?.source === 'studio_runner' || trace?.source === 'studio_test';
  // Studio agents can answer directly with zero tool calls (`agents_executed: []`).
  if (executed.length === 0 && !isAgentAsset && !isStudioSource && !hasFinalResponse) {
    return null;
  }

  const events: AgentTraceEvent[] = executed.map((item: any, idx: number) => {
    const rawStatus = String(item?.metadata?.step_status || item?.status || 'OK').toUpperCase();
    const mappedStatus: AgentTraceEvent['status'] =
      rawStatus.includes('ERROR') || rawStatus.includes('FAIL')
        ? 'ERROR'
        : rawStatus.includes('HITL') || rawStatus.includes('PAUSED')
          ? 'PAUSED_HITL'
          : rawStatus.includes('SKIP')
            ? 'SKIPPED'
            : 'COMPLETED';
    return {
      seq: idx + 1,
      iteration: idx + 1,
      kind: 'tool_call',
      tool_name: item?.agent_name || item?.label || item?.node_id || `step_${idx + 1}`,
      status: mappedStatus,
      thought: item?.metadata?.thought || undefined,
      proposed_inputs: item?.input ?? undefined,
      resolved_inputs: item?.input ?? undefined,
      observation:
        typeof item?.output === 'string'
          ? item.output
          : item?.output != null
            ? JSON.stringify(item.output, null, 2).slice(0, 2000)
            : undefined,
      error: item?.metadata?.error || (mappedStatus === 'ERROR' ? String(item?.output ?? '') : undefined),
    };
  });

  const firstInput = executed[0]?.input;
  return {
    agent_id: trace?.workflow_id,
    agent_name: trace?.workflow_name || trace?.workflow_id || 'Agent',
    trace_id: trace?.trace_id,
    status: String(trace?.status || 'completed').toUpperCase(),
    user_message:
      typeof firstInput === 'string'
        ? firstInput
        : trace?.final_response
          ? 'Agent execution'
          : '',
    final_answer: formattedFinal,
    total_latency_ms: typeof trace?.latency_ms === 'number' ? trace.latency_ms : undefined,
    trace_mode: trace?.source === 'studio_test' ? 'test' : 'prod_on',
    events,
  };
}

export default function RunVisualizerModal({
  trace: initialTrace,
  agentTrace,
  isOpen,
  onClose,
}: RunVisualizerModalProps) {
  const hasExplicitAgentTrace = Boolean(agentTrace);
  const queryClient = useQueryClient();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNode, setSelectedNode] = useState<any | null>(null);
  const [agentNodeMap, setAgentNodeMap] = useState<Record<string, any>>({});
  const [inspectorTab, setInspectorTab] = useState<'details' | 'prompt' | 'reasoning' | 'raw'>('details');
  const canvasRef = useRef<HTMLDivElement | null>(null);

  // Fetch cached workflow graph definition (disabled when explicit agentTrace is provided)
  const workflowQuery = useQuery({
    ...workflowQueries.detail(initialTrace?.workflow_id),
    enabled: !hasExplicitAgentTrace && Boolean(initialTrace?.workflow_id),
  });

  // Poll live trace details via TanStack Query; stops automatically when no longer running
  const traceQuery = useQuery({
    ...traceQueries.detail(initialTrace?.trace_id),
    enabled: !hasExplicitAgentTrace && Boolean(initialTrace?.trace_id),
    initialData: initialTrace,
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 1500 : false),
    refetchIntervalInBackground: false,
  });

  const trace = traceQuery.data ?? initialTrace;
  const rawWorkflowNodes = Array.isArray(workflowQuery.data?.nodes)
    ? workflowQuery.data.nodes
    : Array.isArray(workflowQuery.data?.nodes_structure)
      ? workflowQuery.data.nodes_structure
      : [];
  const isAgentAsset = workflowQuery.data?.asset_type === 'agent';
  // No-graph Studio Agents store execution steps in `trace.agents_executed` with empty workflow nodes.
  const syntheticAgentTrace = useMemo(
    () =>
      !hasExplicitAgentTrace &&
      rawWorkflowNodes.length === 0 &&
      !workflowQuery.isPending &&
      !workflowQuery.isError
        ? storedTraceToAgentPayload(trace, isAgentAsset)
        : null,
    [hasExplicitAgentTrace, rawWorkflowNodes.length, workflowQuery.isPending, workflowQuery.isError, trace, isAgentAsset],
  );
  const effectiveAgentTrace = agentTrace ?? syntheticAgentTrace;
  const isAgentMode = Boolean(effectiveAgentTrace);
  const loading = !hasExplicitAgentTrace && workflowQuery.isPending;
  const error =
    !hasExplicitAgentTrace && !syntheticAgentTrace && workflowQuery.isError
      ? workflowQuery.error?.message || 'Failed to initialize execution visualizer'
      : null;

  // Build synthetic sequential graph when opened in no-graph Agent Trace mode
  useEffect(() => {
    if (!effectiveAgentTrace) return;
    const built = buildAgentTraceGraph(effectiveAgentTrace);
    setNodes(built.nodes);
    setEdges(built.edges);
    setAgentNodeMap(built.nodeMap);
    // Auto-focus first failure/HITL/skipped node so failure cases jump straight out
    const firstIssueEvent = (effectiveAgentTrace.events || []).find(
      (ev) => ev.status === 'ERROR' || ev.status === 'PAUSED_HITL' || ev.status === 'SKIPPED',
    );
    const focusId =
      firstIssueEvent && built.nodeMap[`ev-${firstIssueEvent.seq}`]
        ? `ev-${firstIssueEvent.seq}`
        : built.defaultNodeId;
    if (focusId && built.nodeMap[focusId]) {
      setSelectedNode(built.nodeMap[focusId]);
    }
    setInspectorTab('details');
  }, [effectiveAgentTrace, setNodes, setEdges]);

  // Map workflow structure + latest trace execution status onto ReactFlow nodes/edges
  useEffect(() => {
    if (isAgentMode) return;
    const workflowData = workflowQuery.data;
    if (!workflowData) return;

    const rawNodes = Array.isArray(workflowData.nodes)
      ? workflowData.nodes
      : Array.isArray(workflowData.nodes_structure)
        ? workflowData.nodes_structure
        : [];
    const mappedNodes = rawNodes.map((n: any) => {
      const { status, output, error: nodeError } = getNodeExecution(trace, n.id);
      return {
        id: n.id,
        type: 'custom', // Use CustomNode layout
        position: n.position || { x: 0, y: 0 },
        data: {
          ...n.data,
          label: n.data?.label || n.data?.name || n.id,
          node_type: n.type || n.data?.node_type || 'agent',
          executionStatus: status,
          output,
          error: nodeError,
          readOnly: true,
        },
      };
    });

    setNodes(mappedNodes);
    setEdges(mapEdgesWithTracePath(workflowData.edges || [], trace));
  }, [isAgentMode, workflowQuery.data, trace, setNodes, setEdges]);

  // Stop running workflow execution and immediately revalidate trace state
  const stopExecutionMutation = useMutation({
    mutationFn: (traceId: string) => api.stopTrace(traceId),
    onSuccess: () => {
      alert('Stop signal sent.');
      queryClient.invalidateQueries({
        queryKey: traceQueries.detail(trace.trace_id).queryKey,
      });
    },
    onError: (err: any) => {
      console.error(err);
      alert(`Failed to stop: ${err?.message || 'Error occurred while attempting to stop.'}`);
    },
  });

  const isStopping = stopExecutionMutation.isPending;

  const handleStopExecution = () => {
    if (!confirm('Are you sure you want to stop this running workflow?')) return;
    stopExecutionMutation.mutate(trace.trace_id);
  };

  // Dismiss modal on Escape key for WCAG 2.2 AA keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Node click selection for inspection drawer
  const onNodeClick = (_: any, node: Node) => {
    if (isAgentMode) {
      const mapped = agentNodeMap[node.id];
      if (mapped) setSelectedNode(mapped);
      return;
    }
    const nodeEntry = getNodeEntry(trace, node.id) || {};
    const nodeMeta = nodeEntry.metadata || {};
    setSelectedNode({
      id: node.id,
      label: node.data.label,
      node_type: node.data.node_type,
      status: nodeEntry.status || nodeMeta.status || 'idle',
      latency_ms: nodeMeta.latency_ms || 0,
      input: nodeEntry.input ?? nodeEntry.data?.input_data ?? null,
      output: nodeEntry.output ?? nodeEntry.data?.output_data ?? null,
      error: nodeMeta.error || null,
      metadata: nodeMeta,
    });
  };

  const modalTitle = isAgentMode
    ? effectiveAgentTrace!.agent_name
    : trace?.workflow_name || trace?.workflow_id || 'Execution';
  const modalStatus = isAgentMode ? effectiveAgentTrace!.status : trace?.status || 'idle';
  const modalTraceId = isAgentMode ? effectiveAgentTrace!.trace_id || 'in-memory' : trace?.trace_id;
  const agentModeBadge =
    effectiveAgentTrace?.trace_mode === 'prod_off'
      ? { label: 'PROD · TRACE OFF', cls: 'border-border bg-card text-muted-foreground' }
      : effectiveAgentTrace?.trace_mode === 'prod_on'
        ? { label: 'PROD · ADMIN OVERRIDE ON', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400' }
        : { label: 'TEST · FULL TRACE', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Observability Visualizer: ${modalTitle}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/70 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="relative flex flex-col w-full h-full max-w-6xl bg-card text-card-foreground border border-border rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 sm:px-6 py-4 bg-surface-container">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-card-foreground truncate">
                  Observability Visualizer: {modalTitle}
                </h2>
                {isAgentMode && (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${agentModeBadge.cls}`}>
                    {agentModeBadge.label}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground font-mono truncate">
                {isAgentMode
                  ? `trace_id: ${modalTraceId}${effectiveAgentTrace!.llm_model ? ` · ${effectiveAgentTrace!.llm_model}` : ''} · Total ${fmtMs(effectiveAgentTrace!.total_latency_ms)} (LLM ${fmtMs(effectiveAgentTrace!.llm_latency_ms)} · Tools ${fmtMs(effectiveAgentTrace!.tool_latency_ms)})${effectiveAgentTrace!.token_usage?.total_tokens ? ` · ${effectiveAgentTrace!.token_usage.total_tokens} tok` : ''}`
                  : `Trace ID: ${modalTraceId}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Status Indicator */}
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase border ${
                modalStatus === 'running'
                  ? 'bg-blue-50 text-primary border-blue-200 animate-pulse'
                  : modalStatus === 'stopped'
                    ? 'bg-gray-100 text-gray-600 border-gray-300'
                    : modalStatus === 'PAUSED_HITL'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : modalStatus === 'failure' || modalStatus === 'failed' || modalStatus === 'ERROR'
                        ? 'bg-rose-50 text-rose-600 border-rose-200'
                        : 'bg-emerald-50 text-emerald-600 border-emerald-200'
              }`}
            >
              {modalStatus}
            </span>

            {/* Action buttons */}
            {!isAgentMode && modalStatus === 'running' && (
              <button
                onClick={handleStopExecution}
                disabled={isStopping}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors disabled:opacity-50"
              >
                <Square className="h-3.5 w-3.5 fill-red-700" />
                Stop Run
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close run visualizer"
              className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Top-level failure banner (surfaces pre-flight errors like missing context or unrunnable workflow) */}
        {!isAgentMode &&
          (modalStatus === 'failure' || modalStatus === 'failed') &&
          trace?.error_message && (
            <div className="flex items-start gap-2 border-b border-rose-200 bg-rose-50 px-4 sm:px-6 py-2.5 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
              <div className="min-w-0 break-words">
                <span className="font-bold uppercase tracking-wider mr-1.5">Run Error:</span>
                <span className="font-mono">{trace.error_message}</span>
              </div>
            </div>
          )}

        {/* Modal Main Area */}
        <div className="flex flex-1 relative overflow-hidden bg-gray-50/50">
          {loading ? (
            <div className="flex flex-col items-center justify-center w-full h-full gap-3">
              <RefreshCw className="h-8 w-8 text-primary animate-spin" />
              <span className="text-sm font-semibold text-gray-500">
                Loading execution graph...
              </span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center w-full h-full gap-3 p-6 text-center">
              <AlertCircle className="h-12 w-12 text-rose-500" />
              <h3 className="text-lg font-bold text-gray-900">Visualizer Error</h3>
              <p className="text-sm text-gray-500 max-w-md">{error}</p>
            </div>
          ) : (
            <div className="flex w-full h-full relative">
              {/* ReactFlow Canvas */}
              <div ref={canvasRef} className="flex-1 min-w-0 h-full relative overflow-hidden">
                <ReactFlow
                  nodes={nodes}
                  edges={edges}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  nodeTypes={nodeTypes}
                  onNodeClick={onNodeClick}
                  nodesDraggable={false}
                  nodesConnectable={false}
                  edgesFocusable={false}
                  elementsSelectable={true}
                  fitView
                  fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
                  minZoom={0.2}
                  maxZoom={1.5}
                >
                  {isAgentMode && (
                    <AgentGraphAutoFit
                      nodeCount={nodes.length}
                      panelOpen={Boolean(selectedNode)}
                      containerRef={canvasRef}
                    />
                  )}
                  <Background color="#cbd5e1" gap={16} size={1} />
                  <Controls className="!bg-white !border-gray-200 !shadow-md" />
                </ReactFlow>
              </div>

              {/* Node Inspector side Drawer */}
              {selectedNode && isAgentMode && (
                <div className="w-[420px] shrink-0 max-w-full border-l border-border bg-card h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-surface-container">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-foreground truncate">
                        {selectedNode.title}
                      </h3>
                      <span className="text-[11px] text-muted-foreground font-mono block truncate">
                        {selectedNode.subtitle}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                          selectedNode.status === 'ERROR'
                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            : selectedNode.status === 'HITL' ||
                                selectedNode.status === 'PAUSED_HITL' ||
                                selectedNode.status === 'SKIPPED'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {selectedNode.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedNode(null)}
                        className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* 4 Inspector Tabs (matches approved mockup) */}
                  <div className="flex border-b border-border px-3 gap-1 overflow-x-auto whitespace-nowrap bg-muted/20">
                    {([
                      ['details', 'Details'],
                      ['prompt', 'Prompt & Specs'],
                      ['reasoning', 'Reasoning'],
                      ['raw', 'Raw JSON'],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setInspectorTab(id)}
                        className={`px-3 py-2 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
                          inspectorTab === id
                            ? 'border-primary text-primary'
                            : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                    {selectedNode.error && (
                      <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs">
                        <span className="text-rose-600 dark:text-rose-400 font-bold uppercase tracking-wider block mb-1">
                          Error Details
                        </span>
                        <p className="text-rose-600 dark:text-rose-300 font-mono whitespace-pre-wrap break-words">
                          {selectedNode.error}
                        </p>
                      </div>
                    )}

                    {inspectorTab === 'details' && (
                      selectedNode.kind === 'tool' ? (
                        <>
                          {selectedNode.event?.metadata?.pinned_params &&
                            Object.keys(selectedNode.event.metadata.pinned_params).length > 0 && (
                              <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                                <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                                  Pinned Inputs (agent_locked_inputs — overrides LLM)
                                </div>
                                <div className="p-3 space-y-1 font-mono text-xs">
                                  {Object.entries(selectedNode.event.metadata.pinned_params).map(([k, v]) => (
                                    <div key={k} className="break-all">
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold mr-1.5">
                                        PINNED
                                      </span>
                                      {k}: <span className="text-muted-foreground">{String(v)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                            <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                              Resolved Inputs
                            </div>
                            <div className="p-3">
                              <JsonTreeView data={selectedNode.event?.input ?? {}} />
                            </div>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                            <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                              Tool Output
                            </div>
                            <div className="p-3">
                              <JsonTreeView data={selectedNode.event?.output ?? {}} />
                            </div>
                          </div>
                        </>
                      ) : selectedNode.kind === 'llm' ? (
                        <>
                          {selectedNode.event?.output?.content && (
                            <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                              <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                                Assistant Reply
                              </div>
                              <pre className="p-3 font-mono text-xs whitespace-pre-wrap break-words">
                                {selectedNode.event.output.content}
                              </pre>
                            </div>
                          )}
                          <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                            <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                              Tool Calls Emitted
                            </div>
                            <div className="p-3">
                              <JsonTreeView data={selectedNode.event?.output?.tool_calls ?? []} />
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                          <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                            {selectedNode.detailsLabel || 'Details'}
                          </div>
                          <div className="p-3">
                            {typeof selectedNode.detailsContent === 'string' ? (
                              <pre className="font-mono text-xs whitespace-pre-wrap break-words">
                                {selectedNode.detailsContent}
                              </pre>
                            ) : (
                              <JsonTreeView data={selectedNode.detailsContent ?? selectedNode.event ?? {}} />
                            )}
                          </div>
                        </div>
                      )
                    )}

                    {inspectorTab === 'prompt' && (
                      agentTrace?.trace_mode === 'prod_off' ? (
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-muted-foreground">
                          Tenant setting <code>prod_trace_enabled</code> is <strong>false</strong>. System prompts and tool specs are never returned for default production runs.
                        </div>
                      ) : selectedNode.kind === 'llm' && selectedNode.event?.input?.messages ? (
                        <>
                          {selectedNode.event.input.system_prompt && (
                            <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                              <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                                System Prompt &amp; Attached Context
                              </div>
                              <pre className="p-3 font-mono text-xs whitespace-pre-wrap break-words max-h-56 overflow-auto">
                                {selectedNode.event.input.system_prompt}
                              </pre>
                            </div>
                          )}
                          <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                            <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                              Tool Specs Sent (pinned params stripped)
                            </div>
                            <div className="p-3 flex flex-wrap gap-1.5 font-mono text-[11px]">
                              {(selectedNode.event.input.available_tools || []).map((name: string) => (
                                <span
                                  key={name}
                                  className="px-2 py-0.5 rounded border border-border bg-card"
                                >
                                  {name}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                            <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                              Full Messages Array
                            </div>
                            <div className="p-3">
                              <JsonTreeView data={selectedNode.event.input.messages} />
                            </div>
                          </div>
                        </>
                      ) : (
                        <p className="text-muted-foreground">No LLM prompt attached to this node type.</p>
                      )
                    )}

                    {inspectorTab === 'reasoning' && (
                      agentTrace?.trace_mode === 'prod_off' ? (
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-muted-foreground">
                          Tenant setting <code>prod_reasoning_enabled</code> is <strong>false</strong>. No rationale instruction is injected on production <code>/invoke</code> calls.
                        </div>
                      ) : selectedNode.event?.reasoning ? (
                        <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                          <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                            {selectedNode.event.reasoning_source === 'native_thinking'
                              ? 'Model thinking (native field)'
                              : selectedNode.event.reasoning_source === 'prompted_rationale'
                                ? 'Model rationale (test prompt)'
                                : 'Runtime note'}
                          </div>
                          <p className="p-3 leading-relaxed whitespace-pre-wrap break-words">
                            {selectedNode.event.reasoning}
                          </p>
                        </div>
                      ) : (
                        <p className="text-muted-foreground">No reasoning recorded for this node.</p>
                      )
                    )}

                    {inspectorTab === 'raw' && (
                      <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                        <div className="px-3 py-1.5 border-b border-border font-semibold text-muted-foreground">
                          Raw Trace Event
                        </div>
                        <div className="p-3">
                          <JsonTreeView
                            data={
                              agentTrace?.trace_mode === 'prod_off'
                                ? { title: selectedNode.title, status: selectedNode.status, redacted: true }
                                : selectedNode.event ?? selectedNode
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Node Inspector side Drawer (Workflow mode) */}
              {selectedNode && !isAgentMode && (
                <div className="w-96 border-l border-gray-200 bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-gray-50">
                    <div>
                      <h3 className="text-sm font-bold text-gray-950 truncate max-w-[200px]">
                        {selectedNode.label}
                      </h3>
                      <span className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider">
                        {selectedNode.node_type}
                      </span>
                    </div>
                    <button
                      onClick={() => setSelectedNode(null)}
                      className="p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {/* Node Metadata block */}
                    <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-border text-xs">
                      <div>
                        <span className="text-gray-500 font-medium block">Status</span>
                        <span
                          className={`font-bold uppercase ${
                            selectedNode.status === 'success'
                              ? 'text-emerald-600'
                              : selectedNode.status === 'running'
                                ? 'text-primary animate-pulse'
                                : selectedNode.status === 'exception' ||
                                    selectedNode.status === 'failure'
                                  ? 'text-rose-600'
                                  : 'text-gray-500'
                          }`}
                        >
                          {selectedNode.status}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-500 font-medium block">Latency</span>
                        <span className="font-bold text-gray-800 inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-gray-400" />
                          {selectedNode.latency_ms > 0 ? `${selectedNode.latency_ms}ms` : '-'}
                        </span>
                      </div>
                    </div>

                    {/* Error display */}
                    {selectedNode.error && (
                      <div className="p-3 bg-rose-50 border border-rose-100 rounded-lg text-xs">
                        <span className="text-rose-700 font-bold uppercase tracking-wider block mb-1">
                          Error Details
                        </span>
                        <p className="text-rose-600 font-mono font-medium whitespace-pre-wrap">
                          {selectedNode.error}
                        </p>
                      </div>
                    )}

                    {/* Branch Routing Decision */}
                    {Array.isArray(selectedNode.metadata?.routing) &&
                      selectedNode.metadata.routing.length > 0 && (
                        <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg text-xs space-y-2">
                          <span className="text-emerald-800 font-bold uppercase tracking-wider block">
                            Branch Path Taken
                          </span>
                          {selectedNode.metadata.routing.map((dec: any, idx: number) => (
                            <div key={idx} className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-gray-600">
                                  Mode: <code className="font-mono text-gray-800">{dec.mode}</code>
                                </span>
                                <span className="font-mono font-bold text-emerald-700">
                                  → {(dec.selected_targets || []).join(', ') || 'END'}
                                </span>
                              </div>
                              {Array.isArray(dec.evaluated) && dec.evaluated.length > 0 && (
                                <div className="space-y-1">
                                  {dec.evaluated.map((ev: any, evIdx: number) => (
                                    <div
                                      key={evIdx}
                                      className={`flex items-start justify-between gap-2 rounded border px-2 py-1 text-[11px] font-mono ${
                                        ev.matched
                                          ? 'bg-emerald-100/70 border-emerald-300 text-emerald-900'
                                          : 'bg-white border-gray-200 text-gray-500'
                                      }`}
                                    >
                                      <span className="break-all">
                                        {ev.expression || ev.condition}
                                      </span>
                                      <span className="shrink-0 font-bold">
                                        {ev.matched ? 'MATCH' : 'NO'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                    {/* Input Payload */}
                    <div>
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Node Input
                      </h4>
                      {selectedNode.input ? (
                        <JsonTreeView data={selectedNode.input} />
                      ) : (
                        <div className="text-center text-xs text-gray-400 py-3 bg-gray-50 border border-dashed border-gray-200 rounded-lg">
                          No input payload captured
                        </div>
                      )}
                    </div>

                    {/* Output Payload */}
                    <div>
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Node Output
                      </h4>
                      {selectedNode.output ? (
                        <JsonTreeView data={selectedNode.output} />
                      ) : (
                        <div className="text-center text-xs text-gray-400 py-3 bg-gray-50 border border-dashed border-gray-200 rounded-lg">
                          No output payload captured
                        </div>
                      )}
                    </div>

                    {/* Node Metadata (node-scoped: agents_executed[i].metadata) */}
                    <div>
                      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                        Node Metadata
                      </h4>
                      {selectedNode.metadata && Object.keys(selectedNode.metadata).length > 0 ? (
                        <JsonTreeView data={selectedNode.metadata} />
                      ) : (
                        <div className="text-center text-xs text-gray-400 py-3 bg-gray-50 border border-dashed border-gray-200 rounded-lg">
                          No metadata captured
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

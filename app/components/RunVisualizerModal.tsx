'use client';

import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ReactFlow,
  Background,
  Controls,
  type Node,
  type Edge,
  useNodesState,
  useEdgesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CustomNode } from './reactflow/CustomNode';
import { JsonTreeView } from './JsonTreeView';
import { api } from '@/lib/api';
import { traceQueries, workflowQueries } from '@/lib/queries';
import { X, Play, Square, RefreshCw, Clock, Activity, AlertCircle } from 'lucide-react';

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
  trace: any;
  isOpen?: boolean;
  onClose: () => void;
}

export default function RunVisualizerModal({
  trace: initialTrace,
  isOpen,
  onClose,
}: RunVisualizerModalProps) {
  const queryClient = useQueryClient();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNode, setSelectedNode] = useState<any | null>(null);

  // Fetch cached workflow graph definition
  const workflowQuery = useQuery(workflowQueries.detail(initialTrace?.workflow_id));

  // Poll live trace details via TanStack Query; stops automatically when no longer running
  const traceQuery = useQuery({
    ...traceQueries.detail(initialTrace?.trace_id),
    initialData: initialTrace,
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 1500 : false),
    refetchIntervalInBackground: false,
  });

  const trace = traceQuery.data ?? initialTrace;
  const loading = workflowQuery.isPending;
  const error = workflowQuery.isError
    ? workflowQuery.error?.message || 'Failed to initialize execution visualizer'
    : null;

  // Map workflow structure + latest trace execution status onto ReactFlow nodes/edges
  useEffect(() => {
    const workflowData = workflowQuery.data;
    if (!workflowData) return;

    const rawNodes = workflowData.nodes || workflowData.nodes_structure || [];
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
    setEdges(workflowData.edges || []);
  }, [workflowQuery.data, trace, setNodes, setEdges]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Observability Visualizer: ${trace.workflow_name || trace.workflow_id}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/70 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="relative flex flex-col w-full h-full max-w-6xl bg-card text-card-foreground border border-border rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border px-4 sm:px-6 py-4 bg-surface-container">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-card-foreground">
                Observability Visualizer: {trace.workflow_name || trace.workflow_id}
              </h2>
              <p className="text-xs text-muted-foreground font-mono">Trace ID: {trace.trace_id}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Status Indicator */}
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase border ${
                trace.status === 'running'
                  ? 'bg-blue-50 text-primary border-blue-200 animate-pulse'
                  : trace.status === 'stopped'
                    ? 'bg-gray-100 text-gray-600 border-gray-300'
                    : trace.status === 'failure' || trace.status === 'failed'
                      ? 'bg-rose-50 text-rose-600 border-rose-200'
                      : 'bg-emerald-50 text-emerald-600 border-emerald-200'
              }`}
            >
              {trace.status}
            </span>

            {/* Action buttons */}
            {trace.status === 'running' && (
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
              <div className="flex-1 h-full relative">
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
                  minZoom={0.2}
                  maxZoom={1.5}
                >
                  <Background color="#cbd5e1" gap={16} size={1} />
                  <Controls className="!bg-white !border-gray-200 !shadow-md" />
                </ReactFlow>
              </div>

              {/* Node Inspector side Drawer */}
              {selectedNode && (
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

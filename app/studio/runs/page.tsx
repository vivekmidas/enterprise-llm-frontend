'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  RefreshCw,
  Square,
  Workflow,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function StudioRunsPage() {
  const queryClient = useQueryClient();
  const {
    userId,
    isSystemAdmin,
    isTenantAdmin,
    canExecute,
    selectedCustomerId,
    inspectTrace,
    showToast,
  } = useStudio();
  const [copiedTraceId, setCopiedTraceId] = useState<string | null>(null);

  const handleCopyRunId = async (traceId: string) => {
    try {
      await navigator.clipboard.writeText(traceId);
      setCopiedTraceId(traceId);
      showToast({ message: 'Run ID copied to clipboard.', severity: 'info' });
      setTimeout(() => {
        setCopiedTraceId((prev) => (prev === traceId ? null : prev));
      }, 2000);
    } catch {
      showToast({ message: 'Failed to copy Run ID.', severity: 'error' });
    }
  };

  const [minutes, setMinutes] = useState<number>(1440);
  const [workflowId, setWorkflowId] = useState<string>('all');
  const [assetType, setAssetType] = useState<'all' | 'agent' | 'workflow'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'failed' | 'running'>('all');
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [page, setPage] = useState(0);
  const pageSize = 25;

  const runsQuery = useQuery({
    ...studioQueries.runs({
      minutes,
      workflowId,
      assetType,
      status: statusFilter,
      scope,
      customerId: selectedCustomerId,
      limit: pageSize,
      offset: page * pageSize,
    }),
    refetchInterval: (query) =>
      query.state.data?.items.some((r) => r.status === 'running') ? 5000 : false,
    refetchIntervalInBackground: false,
  });

  const stopMutation = useMutation({
    mutationFn: (traceId: string) => api.stopTrace(traceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({ message: 'Stop signal sent.', severity: 'info' });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to stop execution.', severity: 'error' });
    },
  });

  const restartMutation = useMutation({
    mutationFn: (traceId: string) => api.restartTrace(traceId),
    onSuccess: (res: any, traceId: string) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({ message: 'Execution restarted.', severity: 'success' });
      const orig = runsQuery.data?.items.find((r) => r.trace_id === traceId);
      if (res?.new_trace_id) {
        inspectTrace({
          trace_id: res.new_trace_id,
          workflow_id: orig?.workflow_id || null,
          workflow_name: orig?.workflow_name || 'Replayed Run',
          status: 'running',
        });
      }
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to replay execution.', severity: 'error' });
    },
  });

  const data = runsQuery.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const summary = data?.summary;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="type-headline-small text-foreground flex items-center gap-2.5">
            <Activity className="h-6 w-6 text-primary" />
            <span>Runs &amp; Profiling</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Unified tenant-scoped execution logs, latency percentiles, and live trace inspection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => runsQuery.refetch()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-card border border-outline-variant bg-card text-xs font-semibold text-foreground hover:bg-surface-container cursor-pointer self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runsQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {data?.traces_degraded && (
        <div className="p-3.5 rounded-card bg-warning-container border border-warning/40 text-on-warning-container text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Trace store is temporarily unavailable.</span>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-card border border-outline-variant rounded-card p-4">
          <div className="text-xs font-semibold text-muted-foreground">Total Runs</div>
          <div className="mt-1.5 text-headline-medium sm:text-headline-large font-medium tabular-nums text-foreground">
            {summary?.total_runs ?? 0}
          </div>
        </div>
        <div className="bg-card border border-outline-variant rounded-card p-4">
          <div className="text-xs font-semibold text-muted-foreground">Success Rate</div>
          <div className="mt-1.5 text-headline-medium sm:text-headline-large font-medium tabular-nums text-on-success-container">
            {summary?.success_rate_pct !== null && summary?.success_rate_pct !== undefined
              ? `${summary.success_rate_pct}%`
              : '—'}
          </div>
        </div>
        <div className="bg-card border border-outline-variant rounded-card p-4">
          <div className="text-xs font-semibold text-muted-foreground">Avg Latency</div>
          <div className="mt-1.5 text-headline-medium sm:text-headline-large font-medium tabular-nums text-foreground font-mono">
            {Math.round(summary?.avg_latency_ms ?? 0)}ms
          </div>
        </div>
        <div className="bg-card border border-outline-variant rounded-card p-4">
          <div className="text-xs font-semibold text-muted-foreground">P95 Latency</div>
          <div className="mt-1.5 text-headline-medium sm:text-headline-large font-medium tabular-nums text-primary font-mono">
            {Math.round(summary?.p95_latency_ms ?? 0)}ms
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-card border border-outline-variant rounded-card p-3 flex flex-wrap items-center gap-2.5 shadow-xs">
        <select
          aria-label="Filter by asset"
          value={workflowId}
          onChange={(e) => {
            setWorkflowId(e.target.value);
            setPage(0);
          }}
          className="px-3 py-1.5 rounded-card border border-outline-variant bg-surface-container text-xs font-semibold text-foreground max-w-[220px]"
        >
          <option value="all">All Assets</option>
          {(data?.assets_filter_options ?? []).map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.name} ({opt.asset_type})
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by asset type"
          value={assetType}
          onChange={(e) => {
            setAssetType(e.target.value as 'all' | 'agent' | 'workflow');
            setPage(0);
          }}
          className="px-3 py-1.5 rounded-card border border-outline-variant bg-surface-container text-xs font-semibold text-foreground"
        >
          <option value="all">Agents &amp; Workflows</option>
          <option value="agent">Agents Only</option>
          <option value="workflow">Workflows Only</option>
        </select>

        <select
          aria-label="Filter by run status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'completed' | 'failed' | 'running');
            setPage(0);
          }}
          className="px-3 py-1.5 rounded-card border border-outline-variant bg-surface-container text-xs font-semibold text-foreground"
        >
          <option value="all">All Status</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="running">Running</option>
        </select>

        <select
          aria-label="Filter by time window"
          value={minutes}
          onChange={(e) => {
            setMinutes(Number(e.target.value));
            setPage(0);
          }}
          className="px-3 py-1.5 rounded-card border border-outline-variant bg-surface-container text-xs font-semibold text-foreground"
        >
          <option value={30}>Last 30m</option>
          <option value={360}>Last 6h</option>
          <option value={1440}>Last 24h</option>
        </select>

        <div
          role="group"
          aria-label="Run scope"
          className="inline-flex rounded-card bg-surface-container-high p-0.5 ml-auto"
        >
          {(['all', 'mine'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => {
                setScope(s);
                setPage(0);
              }}
              className={`px-3 py-1.5 rounded-field text-xs font-semibold cursor-pointer ${
                scope === s ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
              }`}
            >
              {s === 'all' ? 'All Runs' : 'My Runs'}
            </button>
          ))}
        </div>
      </div>

      {/* Runs Table */}
      <div className="bg-card border border-outline-variant rounded-card overflow-hidden shadow-xs">
        {runsQuery.isPending ? (
          <div className="p-8 text-center text-xs text-muted-foreground">Loading execution traces...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No execution traces match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container border-b border-outline-variant text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Asset</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Latency</th>
                  <th scope="col" className="px-4 py-3 font-semibold hidden sm:table-cell">Steps</th>
                  <th scope="col" className="px-4 py-3 font-semibold hidden md:table-cell">Ran At</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {items.map((run) => {
                  // Non-admin users can view tenant runs but are only permitted to stop/replay their own runs
                  const isOwnRun = Boolean(userId) && String(run.user_id || '') === String(userId);
                  const isOtherUsersRun = !isSystemAdmin && !isTenantAdmin && !isOwnRun;
                  const canControlRun = canExecute && !isOtherUsersRun;
                  const replayTooltip = isOtherUsersRun
                    ? "Not allowed to replay another user's workflow"
                    : !canExecute
                      ? 'You do not have permission to execute workflows'
                      : 'Replay execution';
                  const stopTooltip = isOtherUsersRun
                    ? "Not allowed to stop another user's workflow"
                    : !canExecute
                      ? 'You do not have permission to stop executions'
                      : 'Stop running execution';

                  return (
                    <tr key={run.trace_id} className="hover:bg-surface-container/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                            run.status === 'completed'
                              ? 'bg-success-container text-on-success-container'
                              : run.status === 'running'
                                ? 'bg-info-container text-on-info-container'
                                : 'bg-error-container text-destructive'
                          }`}
                        >
                          {run.status === 'completed' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : run.status === 'running' ? (
                            <Clock className="h-3 w-3 animate-spin" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {run.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {run.asset_type === 'agent' ? (
                            <Bot className="h-3.5 w-3.5 text-primary shrink-0" />
                          ) : (
                            <Workflow className="h-3.5 w-3.5 text-info shrink-0" />
                          )}
                          {run.workflow_id ? (
                            <Link
                              href={`/studio/profile/${encodeURIComponent(run.workflow_id)}`}
                              className="font-semibold text-foreground hover:text-primary"
                            >
                              {run.workflow_name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-foreground">{run.workflow_name}</span>
                          )}
                        </div>
                        {/* Run ID shown beneath Asset name with 1-click copy-to-clipboard */}
                        <div className="mt-0.5 pl-5.5 flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                          <span title={run.trace_id}>{run.trace_id}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyRunId(run.trace_id)}
                            aria-label={`Copy run ID ${run.trace_id}`}
                            title="Copy Run ID"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-field text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          >
                            {copiedTraceId === run.trace_id ? (
                              <Check className="h-3 w-3 text-success" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-foreground whitespace-nowrap">
                        {Math.round(run.latency_ms)}ms
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell text-muted-foreground">
                        {run.nodes_executed}
                      </td>
                      <td
                        className="px-4 py-3 hidden md:table-cell text-muted-foreground whitespace-nowrap"
                        title={run.timestamp_iso || undefined}
                      >
                        {formatRelativeTime(run.timestamp_iso)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => inspectTrace(run)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field border border-outline-variant text-foreground font-semibold hover:bg-primary/5 hover:text-primary cursor-pointer"
                          >
                            <Eye className="h-3 w-3" /> Inspect
                          </button>
                          {run.status === 'running' ? (
                            <span title={stopTooltip} className="inline-flex">
                              <button
                                type="button"
                                disabled={!canControlRun || stopMutation.isPending}
                                onClick={() => stopMutation.mutate(run.trace_id)}
                                title={stopTooltip}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-field border border-destructive/30 text-destructive font-semibold hover:bg-error-container disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Square className="h-3 w-3" /> Stop
                              </button>
                            </span>
                          ) : (
                            <span title={replayTooltip} className="inline-flex">
                              <button
                                type="button"
                                disabled={!canControlRun || restartMutation.isPending}
                                onClick={() => restartMutation.mutate(run.trace_id)}
                                title={replayTooltip}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-field border border-outline-variant text-muted-foreground font-semibold hover:bg-surface-container disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <RefreshCw className="h-3 w-3" /> Replay
                              </button>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-3 py-1.5 rounded-field border border-outline-variant bg-card font-semibold disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-field border border-outline-variant bg-card font-semibold disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

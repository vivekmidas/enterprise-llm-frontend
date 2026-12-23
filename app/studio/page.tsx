'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Play,
  Plus,
  RefreshCw,
  Square,
  Star,
  Workflow,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import type { StudioAssetSummary } from '@/lib/types/studio';
import { ErrorState } from '@components/ui';
import { useStudio } from './context/StudioContext';

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function StudioOverviewPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    userId,
    selectedCustomerId,
    isSystemAdmin,
    isTenantAdmin,
    canCreate,
    canExecute,
    openQuickRunner,
    inspectTrace,
    showToast,
  } = useStudio();

  const overviewQuery = useQuery({
    ...studioQueries.overview(selectedCustomerId),
    refetchInterval: (query) =>
      query.state.data?.recent_runs.some((r) => r.status === 'running') ? 5000 : false,
    refetchIntervalInBackground: false,
  });

  const pinMutation = useMutation({
    mutationFn: (asset: StudioAssetSummary) =>
      asset.is_pinned ? api.unpinStudioAsset(asset.id) : api.pinStudioAsset(asset.id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({
        message: res.is_pinned ? 'Pinned to Quick Launch.' : 'Unpinned from Quick Launch.',
        severity: 'info',
      });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to update pin.', severity: 'error' });
    },
  });

  const stopMutation = useMutation({
    mutationFn: (traceId: string) => api.stopTrace(traceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({ message: 'Stop signal sent.', severity: 'info' });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Could not stop trace.', severity: 'error' });
    },
  });

  const restartMutation = useMutation({
    mutationFn: (traceId: string) => api.restartTrace(traceId),
    onSuccess: (res: any, traceId: string) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({ message: 'Execution replayed.', severity: 'success' });
      const orig = overviewQuery.data?.recent_runs.find((r) => r.trace_id === traceId);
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
      showToast({ message: err?.message || 'Could not replay execution.', severity: 'error' });
    },
  });

  const cidQuery =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `?customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';
  const cidAmp =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `&customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';

  const data = overviewQuery.data;
  const kpis = data?.kpis;
  const successRate = kpis?.success_rate_24h;
  const rateBadgeClass =
    successRate === null || successRate === undefined
      ? 'bg-surface-container-high text-muted-foreground'
      : successRate >= 95
        ? 'bg-success-container text-on-success-container'
        : successRate >= 80
          ? 'bg-warning-container text-on-warning-container'
          : 'bg-error-container text-on-error-container';

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="type-headline-small text-foreground">Studio Control Panel</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Create, run, govern, and profile your Autonomous Agents, Workflows, and Tools.
          </p>
        </div>
      </div>

      {/* Graceful Redis/Trace degradation banner */}
      {data?.traces_degraded && (
        <div
          role="status"
          className="p-3.5 rounded-card bg-warning-container border border-warning/25 text-on-warning-container text-xs flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            Live trace metrics are temporarily unavailable. Catalog management remains active.
          </span>
        </div>
      )}

      {/* Error State */}
      {overviewQuery.isError && (
        <ErrorState
          title="Unable to load Studio overview metrics."
          message="Please check gateway connectivity and try again."
          retryLabel="Retry"
          onRetry={() => overviewQuery.refetch()}
        />
      )}

      {/* 4 KPI Summary Cards */}
      <section aria-label="Studio KPI summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {overviewQuery.isPending ? (
          [1, 2, 3, 4].map((k) => (
            <div
              key={k}
              className="h-28 rounded-card bg-card border border-outline-variant animate-pulse p-5"
            />
          ))
        ) : (
          <>
            <Link
              href={`/studio/agents?status=enabled${cidAmp}`}
              className="group bg-card border border-outline-variant rounded-card p-5 hover:border-primary/40 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">Active Agents</span>
                <div className="h-8 w-8 rounded-field bg-primary-container text-on-primary-container flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-headline-medium sm:text-headline-large font-medium text-card-foreground tabular-nums">
                  {kpis?.active_agents ?? 0}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  of {kpis?.total_agents ?? 0} total
                </span>
              </div>
            </Link>

            <Link
              href={`/studio/workflows?status=enabled${cidAmp}`}
              className="group bg-card border border-outline-variant rounded-card p-5 hover:border-info/40 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">
                  Active Workflows
                </span>
                <div className="h-8 w-8 rounded-field bg-info-container text-on-info-container flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Workflow className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-headline-medium sm:text-headline-large font-medium text-card-foreground tabular-nums">
                  {kpis?.active_workflows ?? 0}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  of {kpis?.total_workflows ?? 0} total
                </span>
              </div>
            </Link>

            <Link
              href={`/studio/tools${cidQuery}`}
              className="group bg-card border border-outline-variant rounded-card p-5 hover:border-success/40 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">
                  Tools &amp; MCPs
                </span>
                <div className="h-8 w-8 rounded-field bg-success-container text-on-success-container flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-headline-medium sm:text-headline-large font-medium text-card-foreground tabular-nums">
                  {(kpis?.base_tools_count ?? 0) + (kpis?.configured_tools_count ?? 0)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {kpis?.base_tools_count ?? 0} Base · {kpis?.mcp_servers_count ?? 0} MCP
                </span>
              </div>
            </Link>

            <Link
              href={`/studio/runs${cidQuery}`}
              className="group bg-card border border-outline-variant rounded-card p-5 hover:border-primary/40 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">
                  24h Runs &amp; Success
                </span>
                <div className="h-8 w-8 rounded-field bg-warning-container text-on-warning-container flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-headline-medium sm:text-headline-large font-medium text-card-foreground tabular-nums">
                  {kpis?.runs_24h ?? 0}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-chip text-xs font-semibold tabular-nums ${rateBadgeClass}`}
                >
                  {successRate !== null && successRate !== undefined ? `${successRate}%` : '—'}
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
                Avg latency: {Math.round(kpis?.avg_latency_ms_24h ?? 0)}ms
              </div>
            </Link>
          </>
        )}
      </section>

      {/* Quick Launch Row */}
      <section aria-label="Quick launch assets" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Quick Launch (Pinned &amp; Recent)
          </h2>
          <Link
            href={`/studio/workflows${cidQuery}`}
            className="text-xs font-semibold text-primary hover:text-primary/80 inline-flex items-center gap-1"
          >
            Browse All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {overviewQuery.isPending ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((k) => (
              <div
                key={k}
                className="h-36 rounded-card bg-surface-container-low border border-outline-variant animate-pulse"
              />
            ))}
          </div>
        ) : (data?.quick_launch.length ?? 0) === 0 ? (
          <div className="bg-surface-container-low border border-dashed border-outline rounded-card p-8 text-center">
            <p className="text-sm font-semibold text-on-surface">No Agents or Workflows yet</p>
            <p className="text-xs text-muted-foreground mt-1">
              Create your first Agent or deterministic Workflow to pin it here for 1-click launch.
            </p>
            {canCreate && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/studio/agents/new"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90"
                >
                  <Plus className="h-3.5 w-3.5" /> New Agent
                </Link>
                <Link
                  href={`/workflow-builder?mode=new&type=workflow${cidAmp}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-field border border-outline-variant bg-surface-container-low text-on-surface-variant text-xs font-semibold hover:bg-surface-container"
                >
                  <Plus className="h-3.5 w-3.5" /> New Workflow
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {data!.quick_launch.map((asset) => (
              <div
                key={asset.id}
                className="bg-surface-container-low border border-outline-variant rounded-card p-4 flex flex-col justify-between gap-3 hover:border-primary/40 hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`h-8 w-8 rounded-field flex items-center justify-center shrink-0 ${
                        asset.asset_type === 'agent'
                          ? 'bg-primary/10 text-primary'
                          : 'bg-info-container text-on-info-container'
                      }`}
                    >
                      {asset.asset_type === 'agent' ? (
                        <Bot className="h-4 w-4" />
                      ) : (
                        <Workflow className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/studio/profile/${encodeURIComponent(asset.id)}`}
                        className="text-sm font-bold text-on-surface hover:text-primary truncate block"
                      >
                        {asset.name}
                      </Link>
                      <span className="text-label-small capitalize text-muted-foreground">
                        {asset.asset_type} · {asset.is_enabled ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => pinMutation.mutate(asset)}
                    aria-label={asset.is_pinned ? `Unpin ${asset.name}` : `Pin ${asset.name}`}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-field transition-colors cursor-pointer ${
                      asset.is_pinned ? 'text-warning' : 'text-outline hover:text-warning'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${asset.is_pinned ? 'fill-warning' : ''}`} />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-outline-variant">
                  <button
                    type="button"
                    disabled={!canExecute || !asset.is_enabled || !asset.is_runnable}
                    onClick={() => openQuickRunner(asset)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-45 cursor-pointer"
                  >
                    <Play className="h-3 w-3" /> Run
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        asset.asset_type === 'agent'
                          ? `/studio/agents/${encodeURIComponent(asset.id)}`
                          : `/workflow-builder?workflowId=${encodeURIComponent(asset.id)}${cidAmp}`,
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-field border border-outline-variant text-on-surface-variant text-xs font-semibold hover:bg-surface-container cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(`/studio/profile/${encodeURIComponent(asset.id)}`)}
                    aria-label={`Profile ${asset.name}`}
                    className="px-2 py-1.5 rounded-field border border-outline-variant text-on-surface-variant hover:bg-surface-container cursor-pointer"
                  >
                    <Activity className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Executions Feed */}
      <section aria-label="Recent executions" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Recent Executions (24h)
          </h2>
          <Link
            href={`/studio/runs${cidQuery}`}
            className="text-xs font-semibold text-primary hover:text-primary/80 inline-flex items-center gap-1"
          >
            View All Runs <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="bg-surface-container-low border border-outline-variant rounded-card overflow-hidden shadow-xs">
          {overviewQuery.isPending ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Loading recent runs...
            </div>
          ) : (data?.recent_runs.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No executions in the last 24 hours. Run an Agent or Workflow to see live traces here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container border-b border-outline-variant text-muted-foreground uppercase tracking-wider">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Asset
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold hidden sm:table-cell">
                      Source
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Latency
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold hidden md:table-cell">
                      Ran At
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {data!.recent_runs.map((run) => {
                    // Disable Stop/Replay with explanatory tooltip when a non-admin views another user's run
                    const isOwnRun =
                      Boolean(userId) && String(run.user_id || '') === String(userId);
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
                      <tr key={run.trace_id} className="hover:bg-surface-container">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-label-small font-semibold capitalize ${
                              run.status === 'completed'
                                ? 'bg-success-container text-on-success-container'
                                : run.status === 'running'
                                  ? 'bg-info-container text-on-info-container'
                                  : 'bg-error-container text-on-error-container'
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
                          {run.workflow_id ? (
                            <Link
                              href={`/studio/profile/${encodeURIComponent(run.workflow_id)}`}
                              className="font-semibold text-on-surface hover:text-primary"
                            >
                              {run.workflow_name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-on-surface">
                              {run.workflow_name}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 hidden sm:table-cell uppercase text-label-small text-muted-foreground">
                          {run.source}
                        </td>
                        <td className="px-4 py-3 font-mono text-on-surface-variant">
                          {Math.round(run.latency_ms)}ms
                        </td>
                        <td
                          className="px-4 py-3 hidden md:table-cell text-muted-foreground"
                          title={run.timestamp_iso || undefined}
                        >
                          {formatRelativeTime(run.timestamp_iso)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => inspectTrace(run)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field border border-outline-variant text-on-surface-variant font-semibold hover:bg-primary/5 hover:text-primary hover:border-primary/30 cursor-pointer"
                            >
                              <Eye className="h-3 w-3" /> Inspect
                            </button>
                            {run.status === 'running' ? (
                              <span title={stopTooltip} className="inline-flex">
                                <button
                                  type="button"
                                  disabled={!canControlRun || stopMutation.isPending}
                                  onClick={() => stopMutation.mutate(run.trace_id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-field border border-destructive/30 text-destructive font-semibold hover:bg-error-container disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                                  title={stopTooltip}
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
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-field border border-outline-variant text-on-surface-variant font-semibold hover:bg-surface-container disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                                  title={replayTooltip}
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
      </section>
    </div>
  );
}

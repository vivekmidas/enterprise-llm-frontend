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
    selectedCustomerId,
    isSystemAdmin,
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
      ? 'bg-slate-100 text-slate-500'
      : successRate >= 95
        ? 'bg-emerald-50 text-emerald-700'
        : successRate >= 80
          ? 'bg-amber-50 text-amber-700'
          : 'bg-rose-50 text-rose-700';

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Studio Control Panel</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create, run, govern, and profile your Autonomous Agents, Workflows, and Tools.
          </p>
        </div>
      </div>

      {/* Graceful Redis/Trace degradation banner */}
      {data?.traces_degraded && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Live trace metrics are temporarily unavailable. Catalog management remains active.</span>
        </div>
      )}

      {/* Error State */}
      {overviewQuery.isError && (
        <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between">
          <span>Unable to load Studio overview metrics.</span>
          <button
            type="button"
            onClick={() => overviewQuery.refetch()}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <section aria-label="Studio KPI summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {overviewQuery.isPending ? (
          [1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse p-5" />
          ))
        ) : (
          <>
            <Link
              href={`/studio/agents?status=enabled${cidAmp}`}
              className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-violet-300 hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Active Agents</span>
                <div className="h-8 w-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Bot className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {kpis?.active_agents ?? 0}
                </span>
                <span className="text-xs text-slate-400">of {kpis?.total_agents ?? 0} total</span>
              </div>
            </Link>

            <Link
              href={`/studio/workflows?status=enabled${cidAmp}`}
              className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-cyan-300 hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Active Workflows</span>
                <div className="h-8 w-8 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Workflow className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {kpis?.active_workflows ?? 0}
                </span>
                <span className="text-xs text-slate-400">of {kpis?.total_workflows ?? 0} total</span>
              </div>
            </Link>

            <Link
              href={`/studio/tools${cidQuery}`}
              className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-emerald-300 hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Tools &amp; MCPs</span>
                <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Wrench className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {(kpis?.base_tools_count ?? 0) + (kpis?.configured_tools_count ?? 0)}
                </span>
                <span className="text-xs text-slate-400">
                  {kpis?.base_tools_count ?? 0} Base · {kpis?.mcp_servers_count ?? 0} MCP
                </span>
              </div>
            </Link>

            <Link
              href={`/studio/runs${cidQuery}`}
              className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-violet-300 hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">24h Runs &amp; Success</span>
                <div className="h-8 w-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Activity className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {kpis?.runs_24h ?? 0}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${rateBadgeClass}`}>
                  {successRate !== null && successRate !== undefined ? `${successRate}%` : '—'}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400 font-mono">
                Avg latency: {Math.round(kpis?.avg_latency_ms_24h ?? 0)}ms
              </div>
            </Link>
          </>
        )}
      </section>

      {/* Quick Launch Row */}
      <section aria-label="Quick launch assets" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Quick Launch (Pinned &amp; Recent)
          </h2>
          <Link
            href={`/studio/workflows${cidQuery}`}
            className="text-xs font-semibold text-violet-600 hover:text-violet-800 inline-flex items-center gap-1"
          >
            Browse All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {overviewQuery.isPending ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (data?.quick_launch.length ?? 0) === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">No Agents or Workflows yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Create your first Agent or deterministic Workflow to pin it here for 1-click launch.
            </p>
            {canCreate && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href={`/workflow-builder?mode=new&type=agent${cidAmp}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700"
                >
                  <Plus className="h-3.5 w-3.5" /> New Agent
                </Link>
                <Link
                  href={`/workflow-builder?mode=new&type=workflow${cidAmp}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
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
                className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-violet-300 hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                        asset.asset_type === 'agent'
                          ? 'bg-violet-100 text-violet-700'
                          : 'bg-cyan-100 text-cyan-700'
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
                        className="text-sm font-bold text-slate-900 hover:text-violet-700 truncate block"
                      >
                        {asset.name}
                      </Link>
                      <span className="text-[11px] capitalize text-slate-400">
                        {asset.asset_type} · {asset.is_enabled ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => pinMutation.mutate(asset)}
                    aria-label={asset.is_pinned ? `Unpin ${asset.name}` : `Pin ${asset.name}`}
                    className={`p-1 rounded-lg transition-colors cursor-pointer ${
                      asset.is_pinned ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${asset.is_pinned ? 'fill-amber-400' : ''}`} />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!canExecute || !asset.is_enabled || !asset.is_runnable}
                    onClick={() => openQuickRunner(asset)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-45 cursor-pointer"
                  >
                    <Play className="h-3 w-3" /> Run
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/workflow-builder?workflowId=${encodeURIComponent(asset.id)}${cidAmp}`)
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(`/studio/profile/${encodeURIComponent(asset.id)}`)}
                    aria-label={`Profile ${asset.name}`}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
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
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Recent Executions (24h)
          </h2>
          <Link
            href={`/studio/runs${cidQuery}`}
            className="text-xs font-semibold text-violet-600 hover:text-violet-800 inline-flex items-center gap-1"
          >
            View All Runs <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {overviewQuery.isPending ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading recent runs...</div>
          ) : (data?.recent_runs.length ?? 0) === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No executions in the last 24 hours. Run an Agent or Workflow to see live traces here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Asset</th>
                    <th className="px-4 py-3 font-semibold hidden sm:table-cell">Source</th>
                    <th className="px-4 py-3 font-semibold">Latency</th>
                    <th className="px-4 py-3 font-semibold hidden md:table-cell">Ran At</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data!.recent_runs.map((run) => (
                    <tr key={run.trace_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                            run.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : run.status === 'running'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-rose-50 text-rose-700'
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
                            className="font-semibold text-slate-900 hover:text-violet-700"
                          >
                            {run.workflow_name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-800">{run.workflow_name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell uppercase text-[11px] text-slate-500">
                        {run.source}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {Math.round(run.latency_ms)}ms
                      </td>
                      <td
                        className="px-4 py-3 hidden md:table-cell text-slate-500"
                        title={run.timestamp_iso || undefined}
                      >
                        {formatRelativeTime(run.timestamp_iso)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => inspectTrace(run)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-violet-50 hover:text-violet-700 hover:border-violet-200 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" /> Inspect
                          </button>
                          {run.status === 'running' ? (
                            <button
                              type="button"
                              disabled={stopMutation.isPending}
                              onClick={() => stopMutation.mutate(run.trace_id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 text-rose-600 font-semibold hover:bg-rose-50 cursor-pointer"
                              title="Stop running execution"
                            >
                              <Square className="h-3 w-3" /> Stop
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={restartMutation.isPending}
                              onClick={() => restartMutation.mutate(run.trace_id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                              title="Replay execution"
                            >
                              <RefreshCw className="h-3 w-3" /> Replay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

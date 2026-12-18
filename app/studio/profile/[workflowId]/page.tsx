'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Edit3,
  Eye,
  Play,
  RefreshCw,
  Square,
  Workflow,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries, workflowQueries } from '@/lib/queries';
import { useStudio } from '../../context/StudioContext';

export default function StudioAssetProfilePage() {
  const params = useParams<{ workflowId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const workflowId = params?.workflowId ? decodeURIComponent(params.workflowId) : null;

  const {
    userId,
    canEdit,
    canExecute,
    isSystemAdmin,
    isTenantAdmin,
    selectedCustomerId,
    openQuickRunner,
    openApiDetails,
    inspectTrace,
    showToast,
  } = useStudio();

  const [minutes, setMinutes] = useState<number>(1440);
  const [page, setPage] = useState(0);
  const pageSize = 25;

  const profileQuery = useQuery({
    ...studioQueries.assetProfile(workflowId, {
      minutes,
      limit: pageSize,
      offset: page * pageSize,
    }),
    refetchInterval: (query) =>
      query.state.data?.runs.some((r) => r.status === 'running') ? 5000 : false,
    refetchIntervalInBackground: false,
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => api.toggleWorkflowStatus(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      queryClient.invalidateQueries({ queryKey: workflowQueries.all() });
      showToast({ message: 'Status updated.', severity: 'success' });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to toggle status.', severity: 'error' });
    },
  });

  const stopMutation = useMutation({
    mutationFn: (traceId: string) => api.stopTrace(traceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({ message: 'Stop signal sent.', severity: 'info' });
    },
  });

  const restartMutation = useMutation({
    mutationFn: (traceId: string) => api.restartTrace(traceId),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({ message: 'Execution replayed.', severity: 'success' });
      if (res?.new_trace_id && profileQuery.data?.asset) {
        inspectTrace({
          trace_id: res.new_trace_id,
          workflow_id: profileQuery.data.asset.id,
          workflow_name: profileQuery.data.asset.name,
          status: 'running',
        });
      }
    },
  });

  if (profileQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-16 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((k) => (
            <div key={k} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-700">
          Asset profile not found or inaccessible in your tenant.
        </p>
        <Link
          href="/studio"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Studio
        </Link>
      </div>
    );
  }

  const { asset, metrics, tool_utilization, runs, total_runs_count } = profileQuery.data;
  const isAgent = asset.asset_type === 'agent';
  const backHref = isAgent ? '/studio/agents' : '/studio/workflows';
  const cidAmp =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `&customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';
  const maxToolCalls = Math.max(1, ...tool_utilization.map((t) => t.calls));

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/studio" className="hover:text-primary font-medium">
          Studio
        </Link>
        <span>/</span>
        <Link href={backHref} className="hover:text-primary font-medium">
          {isAgent ? 'Agents' : 'Workflows'}
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-semibold truncate">{asset.name}</span>
      </nav>

      {/* Asset Profile Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isAgent ? 'bg-primary/10 text-primary' : 'bg-cyan-100 text-cyan-700'
            }`}
          >
            {isAgent ? <Bot className="h-6 w-6" /> : <Workflow className="h-6 w-6" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 truncate">{asset.name}</h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  asset.is_enabled
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {asset.is_enabled ? 'Active' : 'Disabled'}
              </span>
              {asset.bound_model && (
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-semibold">
                  {asset.bound_model}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {asset.description || 'No description provided.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Profile time range"
            value={minutes}
            onChange={(e) => {
              setMinutes(Number(e.target.value));
              setPage(0);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <option value={60}>Last 1h</option>
            <option value={360}>Last 6h</option>
            <option value={1440}>Last 24h</option>
          </select>

          <button
            type="button"
            disabled={!canExecute || !asset.is_enabled || !asset.is_runnable}
            onClick={() => openQuickRunner(asset)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" /> Run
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" /> {asset.asset_type === 'agent' ? 'Edit Agent' : 'Edit in Builder'}
          </button>

          <button
            type="button"
            onClick={() => openApiDetails(asset)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5" /> API Details
          </button>

          {canEdit && (
            <button
              type="button"
              disabled={toggleMutation.isPending}
              onClick={() => toggleMutation.mutate(asset.id)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              {asset.is_enabled ? 'Disable' : 'Enable'}
            </button>
          )}
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <section aria-label="Asset profile metrics" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Total Runs</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{metrics.total_runs}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Success Rate</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            {metrics.success_rate_pct !== null ? `${metrics.success_rate_pct}%` : '—'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Avg Latency</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900 font-mono">
            {Math.round(metrics.avg_latency_ms)}ms
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">P95 Latency</div>
          <div className="mt-1 text-2xl font-extrabold text-primary font-mono">
            {Math.round(metrics.p95_latency_ms)}ms
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Total Tokens</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900 font-mono">
            {metrics.total_tokens > 0 ? metrics.total_tokens.toLocaleString() : '—'}
          </div>
          {metrics.total_tokens > 0 && (
            <div className="text-[10px] text-slate-400">
              Avg {Math.round(metrics.avg_tokens_per_run)}/run
            </div>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">Avg Steps / Iter</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900 font-mono">
            {metrics.avg_iterations}
          </div>
        </div>
      </section>

      {/* Tool & Node Utilization Breakdown */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-bold text-slate-900">Tool &amp; Node Utilization Breakdown</h2>
        </div>

        {tool_utilization.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No step telemetry recorded in this time window yet.
          </p>
        ) : (
          <div className="space-y-3">
            {tool_utilization.map((tu) => {
              const pct = Math.max(8, Math.round((tu.calls / maxToolCalls) * 100));
              return (
                <div key={tu.node_name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{tu.label}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-500">
                      <span>{tu.calls} calls</span>
                      <span>avg {Math.round(tu.avg_latency_ms)}ms</span>
                      <span className={tu.failure_rate_pct > 0 ? 'text-rose-600 font-semibold' : ''}>
                        {tu.failure_rate_pct}% fail
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Run History & Replay */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-slate-900">
              Run History ({total_runs_count})
            </h2>
          </div>
        </div>

        {runs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No runs recorded in this window. Click <strong>Run</strong> above to execute a test run.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Trace ID</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 font-semibold">Latency</th>
                  <th className="px-4 py-3 font-semibold">Steps</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((run) => {
                  // Disable Stop/Replay with explanatory tooltip when a non-admin views another user's run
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
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {run.trace_id.slice(0, 14)}…
                      </td>
                      <td className="px-4 py-3 uppercase text-[11px] text-slate-500">{run.source}</td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {Math.round(run.latency_ms)}ms
                      </td>
                      <td className="px-4 py-3 text-slate-600">{run.nodes_executed}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => inspectTrace(run)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-primary/5 hover:text-primary cursor-pointer"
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
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 text-rose-600 font-semibold hover:bg-rose-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
      </section>
    </div>
  );
}

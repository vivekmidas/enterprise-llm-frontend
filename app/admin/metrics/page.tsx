'use client';

import React, { useEffect, useState } from 'react';
import { api, BACKEND_URL, getHeaders } from '@/lib/api';
import { IconMap } from '@/lib/icons';
import { MetricCard } from '@/app/components/MetricCard';
import { MetricsKpiShell } from './components/MetricsKpiShell';
import { JsonTreeView } from '@components/JsonTreeView';
import RunVisualizerModal from '@components/RunVisualizerModal';
import {
  Activity,
  Clock,
  AlertTriangle,
  BookOpen,
  Database,
  FileText,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
} from 'lucide-react';

interface MetricsTabProps {
  userRole: string | null;
}

export default function MetricsTab({ userRole }: MetricsTabProps) {
  const [metricsData, setMetricsData] = useState<any>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [metricsTimeRange, setMetricsTimeRange] = useState(30);
  const [metricsSelectedWorkflow, setMetricsSelectedWorkflow] = useState('all');
  const [metricsSelectedCustomer, setMetricsSelectedCustomer] = useState('all');
  const [metricsExpandedTrace, setMetricsExpandedTrace] = useState<string | null>(null);
  const [kbMetrics, setKbMetrics] = useState<any>(null);

  const [workflows, setWorkflows] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedTraceForVisualizer, setSelectedTraceForVisualizer] = useState<any | null>(null);
  const [traceViewMode, setTraceViewMode] = useState<'tree' | 'raw'>('tree');
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);

  const fetchFiltersData = async () => {
    try {
      const workflowsRes = await api.getSavedAgents();
      setWorkflows(workflowsRes || []);
      if (userRole === 'system_admin') {
        const customersRes = await api.getCustomers().catch(() => []);
        setCustomers(customersRes || []);
      }
    } catch (err) {
      console.error('Failed to fetch metrics filter data', err);
    }
  };

  const fetchMetrics = async () => {
    setMetricsLoading(true);
    setMetricsError(null);
    try {
      const url = new URL(`${BACKEND_URL}/api/observability/traces`);
      url.searchParams.append('minutes', metricsTimeRange.toString());
      if (metricsSelectedWorkflow && metricsSelectedWorkflow !== 'all') {
        url.searchParams.append('workflow_id', metricsSelectedWorkflow);
      }
      if (
        userRole === 'system_admin' &&
        metricsSelectedCustomer &&
        metricsSelectedCustomer !== 'all'
      ) {
        url.searchParams.append('customer_id', metricsSelectedCustomer);
      }
      const response = await fetch(url.toString(), {
        headers: getHeaders({
          'Content-Type': 'application/json',
        }),
      });
      if (response.ok) {
        const result = await response.json();
        setMetricsData(result);
      } else {
        setMetricsError('Failed to fetch metrics data');
      }

      // Fetch Knowledge Base metrics
      const kbUrl = new URL(`${BACKEND_URL}/api/observability/knowledge-metrics`);
      if (
        (userRole === 'system_admin' || userRole === 'admin') &&
        metricsSelectedCustomer &&
        metricsSelectedCustomer !== 'all'
      ) {
        kbUrl.searchParams.append('customer_id', metricsSelectedCustomer);
      }
      const kbRes = await fetch(kbUrl.toString(), {
        headers: getHeaders({
          'Content-Type': 'application/json',
        }),
      });
      if (kbRes.ok) {
        const kbResult = await kbRes.json();
        setKbMetrics(kbResult);
      }
    } catch (err) {
      console.error('Failed to fetch metrics', err);
      setMetricsError('Error connecting to metrics server');
    } finally {
      setMetricsLoading(false);
    }
  };

  useEffect(() => {
    fetchFiltersData();
  }, [userRole]);

  useEffect(() => {
    fetchMetrics();
  }, [metricsTimeRange, metricsSelectedWorkflow, metricsSelectedCustomer]);

  const handleCopyLog = (logData: any) => {
    navigator.clipboard.writeText(JSON.stringify(logData, null, 2));
    setCopiedLogId(logData.trace_id || logData.id);
    setTimeout(() => setCopiedLogId(null), 2000);
  };

  const handleStopTrace = async (e: React.MouseEvent, traceId: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to stop this running execution?')) {
      return;
    }
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/observability/traces/${traceId}/stop`,
        {
          method: 'POST',
          headers: getHeaders({
            'Content-Type': 'application/json',
          }),
        },
      );
      if (response.ok) {
        alert('Stop signal sent successfully.');
        fetchMetrics();
      } else {
        const errorData = await response.json();
        alert(`Failed to stop execution: ${errorData.detail || response.statusText}`);
      }
    } catch (err) {
      console.error('Failed to stop trace', err);
      alert('Error occurred while attempting to stop execution.');
    }
  };

  const handleRestartTrace = async (e: React.MouseEvent, traceId: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to restart this execution with original inputs?')) {
      return;
    }
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/observability/traces/${traceId}/restart`,
        {
          method: 'POST',
          headers: getHeaders({
            'Content-Type': 'application/json',
          }),
        },
      );
      if (response.ok) {
        const data = await response.json();
        alert(`Execution successfully restarted! New Trace ID: ${data.new_trace_id}`);
        fetchMetrics();
      } else {
        const errorData = await response.json();
        alert(`Failed to restart execution: ${errorData.detail || response.statusText}`);
      }
    } catch (err) {
      console.error('Failed to restart trace', err);
      alert('Error occurred while attempting to restart execution.');
    }
  };

  return (
    <section className="space-y-6">
      <MetricsKpiShell userRole={userRole} customers={customers} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary animate-pulse" />
          <h2 className="type-headline-small text-on-surface font-medium font-sans">
            Performance Metrics & Traces
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Time Range Selector */}
          <select
            value={metricsTimeRange}
            onChange={(e) => setMetricsTimeRange(Number(e.target.value))}
            className="bg-surface-container-low border border-outline-variant text-on-surface rounded-field px-3 py-1.5 text-sm outline-none focus:border-primary transition-colors cursor-pointer"
          >
            <option value={5}>Last 5 Minutes</option>
            <option value={10}>Last 10 Minutes</option>
            <option value={30}>Last 30 Minutes</option>
            <option value={60}>Last 1 Hour</option>
            <option value={120}>Last 2 Hours</option>
          </select>

          {/* Workflow Selector */}
          <select
            value={metricsSelectedWorkflow}
            onChange={(e) => setMetricsSelectedWorkflow(e.target.value)}
            className="bg-surface-container-low border border-outline-variant text-on-surface rounded-field px-3 py-1.5 text-sm outline-none focus:border-primary transition-colors cursor-pointer"
          >
            <option value="all">All Workflows</option>
            {workflows?.map((wf: any) => (
              <option key={wf.id} value={wf.id}>
                {wf.name || wf.id}
              </option>
            ))}
          </select>

          {/* Customer Selector for System Admins */}
          {userRole === 'system_admin' && (
            <select
              value={metricsSelectedCustomer}
              onChange={(e) => setMetricsSelectedCustomer(e.target.value)}
              className="bg-surface-container-low border border-outline-variant text-on-surface rounded-field px-3 py-1.5 text-sm outline-none focus:border-primary transition-colors cursor-pointer"
            >
              <option value="all">All Customers</option>
              {customers?.map((cust: any) => (
                <option key={cust.id} value={cust.id}>
                  {cust.name || cust.domain}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={fetchMetrics}
            className="inline-flex items-center gap-2 rounded-field border border-outline-variant bg-surface-container-low px-3 py-1.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {metricsLoading && !metricsData ? (
        <div className="p-12 text-center text-muted-foreground text-sm">
          Loading metrics data...
        </div>
      ) : metricsError ? (
        <div className="p-12 text-center text-destructive text-sm">{metricsError}</div>
      ) : (
        <div className="space-y-6">
          {/* Metrics Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <MetricCard
              title="Total Requests"
              value={metricsData?.summary?.total_requests ?? 0}
              icon={<Activity className="h-5 w-5 text-primary" />}
            />
            <MetricCard
              title="Avg Latency"
              value={`${metricsData?.summary?.avg_latency_ms ?? 0}ms`}
              icon={<Clock className="h-5 w-5 text-warning" />}
            />
            <MetricCard
              title="Error Rate"
              value={`${metricsData?.summary?.error_rate ?? 0}%`}
              icon={<AlertTriangle className="h-5 w-5 text-destructive" />}
            />
          </div>

          {/* Knowledge Base Metrics Cards Grid */}
          {kbMetrics && (
            <div className="space-y-4 border-t pt-6 border-outline-variant">
              <h3 className="type-title-large text-on-surface font-medium flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary" />
                Knowledge Ingestion Metrics
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <MetricCard
                  title="Knowledge Bases"
                  value={kbMetrics.total_kbs}
                  icon={<BookOpen className="h-5 w-5 text-primary" />}
                />
                <MetricCard
                  title="Total Indexed Chunks"
                  value={kbMetrics.total_chunks}
                  icon={<Database className="h-5 w-5 text-info" />}
                />
                <MetricCard
                  title="Ingested Documents"
                  value={`${kbMetrics.documents_by_status?.completed ?? 0} active / ${kbMetrics.total_docs} total`}
                  icon={<FileText className="h-5 w-5 text-success" />}
                />
                <MetricCard
                  title="Failed Ingestions"
                  value={kbMetrics.documents_by_status?.failed ?? 0}
                  icon={<AlertTriangle className="h-5 w-5 text-destructive" />}
                />
              </div>
            </div>
          )}

          {/* Traces Table */}
          <div className="space-y-4">
            <h3 className="type-title-large text-on-surface font-medium flex items-center gap-2">
              <IconMap.database className="h-5 w-5 text-primary" />
              Recent Traces
            </h3>
            {!metricsData?.traces || metricsData.traces.length === 0 ? (
              <div className="rounded-card border border-outline-variant bg-surface-container-low shadow-sm overflow-hidden p-8 text-center">
                <IconMap.activity className="mx-auto h-12 w-12 text-outline-variant mb-4" />
                <p className="text-muted-foreground text-sm font-medium">
                  No traces found for the selected filters.
                </p>
              </div>
            ) : (
              <div className="rounded-card border border-outline-variant bg-surface-container-low shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-surface-container text-muted-foreground uppercase text-xs border-b border-border">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-on-surface-variant">Status</th>
                      <th className="px-4 py-3 font-semibold text-on-surface-variant">
                        Workflow ID / Name
                      </th>
                      <th className="px-4 py-3 font-semibold text-on-surface-variant">Trace ID</th>
                      <th className="px-4 py-3 font-semibold text-on-surface-variant">
                        Customer ID
                      </th>
                      <th className="px-4 py-3 font-semibold text-on-surface-variant">Latency</th>
                      <th className="px-4 py-3 font-semibold text-on-surface-variant">Timestamp</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {metricsData.traces.map((trace: any, index: number) => (
                      <React.Fragment key={trace.trace_id || `metric-trace-fallback-${index}`}>
                        <tr
                          className="hover:bg-surface-container cursor-pointer transition-colors"
                          onClick={() =>
                            setMetricsExpandedTrace(
                              metricsExpandedTrace === trace.trace_id ? null : trace.trace_id,
                            )
                          }
                        >
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-label-small font-bold uppercase ${
                                trace.status === 'running'
                                  ? 'bg-info-container text-on-info-container border border-info/20 animate-pulse'
                                  : trace.status === 'stopped'
                                    ? 'bg-surface-container-high text-on-surface-variant border border-outline-variant'
                                    : trace.status === 'failure' ||
                                        trace.status === 'failed' ||
                                        trace.violations?.length > 0
                                      ? 'bg-error-container text-on-error-container border border-destructive/20'
                                      : 'bg-success-container text-on-success-container border border-success/20'
                              }`}
                            >
                              {trace.status === 'running'
                                ? 'Running'
                                : trace.status === 'stopped'
                                  ? 'Stopped'
                                  : trace.status === 'failure' ||
                                      trace.status === 'failed' ||
                                      trace.violations?.length > 0
                                    ? 'Failed'
                                    : 'Completed'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-on-surface">
                            {trace.workflow_name || trace.workflow_id}
                          </td>
                          <td className="px-4 py-3 font-mono text-muted-foreground text-xs">
                            {trace.trace_id?.substring(0, 8)}...
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-on-surface-variant">
                            {trace.customer_id || '-'}
                          </td>
                          <td className="px-4 py-3 text-on-surface font-semibold">
                            {trace.latency_ms}ms
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {new Date(trace.timestamp * 1000).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-3 justify-end w-full">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTraceForVisualizer(trace);
                                }}
                                className="inline-flex items-center gap-1 rounded-field bg-info-container hover:bg-info-container text-on-info-container px-2 py-1 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Graph
                              </button>
                              {trace.status === 'running' && (
                                <button
                                  onClick={(e) => handleStopTrace(e, trace.trace_id)}
                                  className="inline-flex items-center gap-1 rounded-field bg-error-container hover:bg-error-container text-on-error-container px-2 py-1 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Stop
                                </button>
                              )}
                              {trace.status !== 'running' && (
                                <button
                                  onClick={(e) => handleRestartTrace(e, trace.trace_id)}
                                  className="inline-flex items-center gap-1 rounded-field bg-success-container hover:bg-success-container text-on-success-container px-2 py-1 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Restart
                                </button>
                              )}
                              {metricsExpandedTrace === trace.trace_id ? (
                                <ChevronUp className="h-4 w-4 text-muted-foreground inline" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground inline" />
                              )}
                            </div>
                          </td>
                        </tr>
                        {metricsExpandedTrace === trace.trace_id && (
                          <tr className="bg-surface-container w-full">
                            <td colSpan={7} className="px-6 py-6 border-b border-border max-w-0">
                              <div className="w-full overflow-hidden">
                                {trace.violations?.length > 0 && (
                                  <div className="mb-4 p-4 bg-error-container border border-destructive/20 rounded-field text-xs flex flex-col gap-2">
                                    <span className="text-on-error-container font-bold uppercase tracking-wider font-sans">
                                      Violations Detected
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {trace.violations.map((v: string, idx: number) => (
                                        <span
                                          key={`${v}-${idx}`}
                                          className="bg-error-container text-on-error-container px-1.5 py-0.5 rounded text-label-small border border-destructive/20"
                                        >
                                          {v}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="bg-surface-container-low border border-outline-variant rounded-card overflow-hidden shadow-sm">
                                  <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                        Trace Payload
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <div className="inline-flex rounded-field bg-surface-container-high p-0.5">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTraceViewMode('tree');
                                          }}
                                          className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                                            traceViewMode === 'tree'
                                              ? 'bg-surface-container-low text-on-surface shadow-sm'
                                              : 'text-on-surface-variant hover:text-on-surface'
                                          }`}
                                        >
                                          JSON Tree
                                        </button>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTraceViewMode('raw');
                                          }}
                                          className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                                            traceViewMode === 'raw'
                                              ? 'bg-surface-container-low text-on-surface shadow-sm'
                                              : 'text-on-surface-variant hover:text-on-surface'
                                          }`}
                                        >
                                          Raw JSON
                                        </button>
                                      </div>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleCopyLog(trace);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-on-surface-variant hover:text-on-surface bg-surface-container-low border border-outline-variant rounded-field shadow-sm hover:bg-surface-container transition-colors cursor-pointer"
                                      >
                                        {copiedLogId === trace.trace_id ? (
                                          <>
                                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                                            <span className="text-emerald-500 font-semibold font-sans">
                                              Copied!
                                            </span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                                            <span className="font-sans">Copy JSON</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  <div className="p-4 bg-inverse-surface overflow-x-auto">
                                    {traceViewMode === 'tree' ? (
                                      <JsonTreeView data={trace} />
                                    ) : (
                                      <pre className="p-4 bg-inverse-surface text-inverse-on-surface rounded-field overflow-x-auto max-h-[500px] text-label-small font-mono leading-relaxed select-text w-full min-w-0">
                                        {JSON.stringify(trace, null, 2)}
                                      </pre>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visualizer Modal */}
      {selectedTraceForVisualizer && (
        <RunVisualizerModal
          trace={selectedTraceForVisualizer}
          onClose={() => setSelectedTraceForVisualizer(null)}
        />
      )}
    </section>
  );
}

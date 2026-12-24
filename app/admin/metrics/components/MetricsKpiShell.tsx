'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3 } from 'lucide-react';
import { EmptyState, ErrorState } from '@components/ui/empty-state';
import { metricsQueries } from '@/lib/queries';
import type {
  MetricsAutoRefresh,
  MetricsEnvironment,
  MetricsTimeRangePreset,
} from '@/lib/types/metrics';
import { MetricsFilterBar } from './MetricsFilterBar';
import { MetricsKpiStrip } from './MetricsKpiStrip';

interface MetricsKpiShellProps {
  userRole: string | null;
  customers: Array<{ id: string; name?: string }>;
}

const REFRESH_MS: Record<MetricsAutoRefresh, number | false> = {
  off: false,
  '15s': 15_000,
  '60s': 60_000,
};

export function MetricsKpiShell({ userRole, customers }: MetricsKpiShellProps) {
  const isSystemAdmin = userRole === 'system_admin';
  const [range, setRange] = useState<MetricsTimeRangePreset>('24h');
  const [customerId, setCustomerId] = useState('all');
  const [workflowId, setWorkflowId] = useState('all');
  const [agentId, setAgentId] = useState('all');
  const [selectedTool, setSelectedTool] = useState('all');
  const [status, setStatus] = useState('all');
  const [environment, setEnvironment] = useState<MetricsEnvironment | ''>('');
  const [autoRefresh, setAutoRefresh] = useState<MetricsAutoRefresh>('off');

  const queryParams = useMemo(
    () => ({
      range,
      customerId: isSystemAdmin ? customerId : undefined,
      workflowId,
      agentId,
      tools: selectedTool !== 'all' ? [selectedTool] : undefined,
      status,
      environment: environment || undefined,
    }),
    [range, isSystemAdmin, customerId, workflowId, agentId, selectedTool, status, environment],
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    ...metricsQueries.kpi(queryParams),
    refetchInterval: REFRESH_MS[autoRefresh],
    refetchIntervalInBackground: false,
  });

  const handleReset = () => {
    setRange('24h');
    setCustomerId('all');
    setWorkflowId('all');
    setAgentId('all');
    setSelectedTool('all');
    setStatus('all');
    setEnvironment('');
  };

  const hasExecutions = (data?.kpi.total_executions ?? 0) > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-primary" aria-hidden="true" />
          <h3 className="type-title-medium text-on-surface font-medium">Metrics / KPI</h3>
          {data && (
            <span className="rounded-chip bg-surface-container-high px-2 py-0.5 text-xs text-on-surface-variant">
              {data.range_preset} · {data.bucket_minutes}m buckets
            </span>
          )}
        </div>
      </div>

      <MetricsFilterBar
        isSystemAdmin={isSystemAdmin}
        customers={customers}
        workflows={data?.filter_options.workflows ?? []}
        agents={data?.filter_options.agents ?? []}
        tools={data?.filter_options.tools ?? []}
        range={range}
        customerId={customerId}
        workflowId={workflowId}
        agentId={agentId}
        selectedTool={selectedTool}
        status={status}
        environment={environment}
        autoRefresh={autoRefresh}
        isFetching={isFetching}
        onRangeChange={setRange}
        onCustomerChange={setCustomerId}
        onWorkflowChange={setWorkflowId}
        onAgentChange={setAgentId}
        onToolChange={setSelectedTool}
        onStatusChange={setStatus}
        onEnvironmentChange={setEnvironment}
        onAutoRefreshChange={setAutoRefresh}
        onReset={handleReset}
        onRefresh={() => refetch()}
      />

      {isError ? (
        <ErrorState
          title="Unable to load Metrics / KPI data"
          message={
            error instanceof Error
              ? error.message
              : 'Telemetry storage is temporarily unavailable. Values are not shown as zeros.'
          }
          retryLabel="Retry"
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <MetricsKpiStrip
            kpi={data?.kpi}
            isLoading={isLoading}
            bucketMinutes={data?.bucket_minutes}
          />

          {!isLoading && data && !hasExecutions && (
            <EmptyState
              icon={<BarChart3 className="h-6 w-6 text-on-surface-variant" aria-hidden="true" />}
              title={`No executions in the last ${range}`}
              description="Adjust your filters or widen the time range to inspect execution activity."
              actionLabel={range !== '24h' ? 'Switch to 24h' : 'Reset Filters'}
              onAction={() => (range !== '24h' ? setRange('24h') : handleReset())}
            />
          )}
        </>
      )}
    </div>
  );
}

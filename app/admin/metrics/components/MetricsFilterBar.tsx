'use client';

import React from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@components/ui/button';
import type {
  MetricsAutoRefresh,
  MetricsEnvironment,
  MetricsTimeRangePreset,
} from '@/lib/types/metrics';

const TIME_RANGES: Array<{ value: MetricsTimeRangePreset; label: string }> = [
  { value: '30m', label: 'Last 30 minutes' },
  { value: '1h', label: 'Last 1 hour' },
  { value: '6h', label: 'Last 6 hours' },
  { value: '12h', label: 'Last 12 hours' },
  { value: '18h', label: 'Last 18 hours' },
  { value: '24h', label: 'Last 24 hours' },
];

const REFRESH_OPTIONS: Array<{ value: MetricsAutoRefresh; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: '15s', label: '15s' },
  { value: '60s', label: '60s' },
];

interface MetricsFilterBarProps {
  isSystemAdmin: boolean;
  customers: Array<{ id: string; name?: string }>;
  workflows: string[];
  agents: string[];
  tools: string[];
  range: MetricsTimeRangePreset;
  customerId: string;
  workflowId: string;
  agentId: string;
  selectedTool: string;
  status: string;
  environment: MetricsEnvironment | '';
  autoRefresh: MetricsAutoRefresh;
  isFetching: boolean;
  onRangeChange: (value: MetricsTimeRangePreset) => void;
  onCustomerChange: (value: string) => void;
  onWorkflowChange: (value: string) => void;
  onAgentChange: (value: string) => void;
  onToolChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onEnvironmentChange: (value: MetricsEnvironment | '') => void;
  onAutoRefreshChange: (value: MetricsAutoRefresh) => void;
  onReset: () => void;
  onRefresh: () => void;
}

const selectClassName =
  'h-9 rounded-field border border-outline-variant bg-surface px-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary';

export function MetricsFilterBar({
  isSystemAdmin,
  customers,
  workflows,
  agents,
  tools,
  range,
  customerId,
  workflowId,
  agentId,
  selectedTool,
  status,
  environment,
  autoRefresh,
  isFetching,
  onRangeChange,
  onCustomerChange,
  onWorkflowChange,
  onAgentChange,
  onToolChange,
  onStatusChange,
  onEnvironmentChange,
  onAutoRefreshChange,
  onReset,
  onRefresh,
}: MetricsFilterBarProps) {
  return (
    <div
      className="flex flex-wrap items-end gap-3 rounded-card border border-outline-variant bg-surface-container-low p-4"
      role="region"
      aria-label="Metrics and KPI filters"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-range" className="text-xs font-medium text-on-surface-variant">
          Time Range
        </label>
        <select
          id="metrics-range"
          value={range}
          onChange={(e) => onRangeChange(e.target.value as MetricsTimeRangePreset)}
          className={selectClassName}
        >
          {TIME_RANGES.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {isSystemAdmin && (
        <div className="flex flex-col gap-1">
          <label htmlFor="metrics-customer" className="text-xs font-medium text-on-surface-variant">
            Tenant
          </label>
          <select
            id="metrics-customer"
            value={customerId}
            onChange={(e) => onCustomerChange(e.target.value)}
            className={selectClassName}
          >
            <option value="all">All Tenants</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name || c.id}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-workflow" className="text-xs font-medium text-on-surface-variant">
          Workflow
        </label>
        <select
          id="metrics-workflow"
          value={workflowId}
          onChange={(e) => onWorkflowChange(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Workflows</option>
          {workflows.map((wf) => (
            <option key={wf} value={wf}>
              {wf}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-agent" className="text-xs font-medium text-on-surface-variant">
          Agent
        </label>
        <select
          id="metrics-agent"
          value={agentId}
          onChange={(e) => onAgentChange(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Agents</option>
          {agents.map((ag) => (
            <option key={ag} value={ag}>
              {ag}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-tool" className="text-xs font-medium text-on-surface-variant">
          Tool
        </label>
        <select
          id="metrics-tool"
          value={selectedTool}
          onChange={(e) => onToolChange(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Tools</option>
          {tools.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-status" className="text-xs font-medium text-on-surface-variant">
          Status
        </label>
        <select
          id="metrics-status"
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          className={selectClassName}
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="running">Running</option>
          <option value="failed">Failed</option>
          <option value="stopped">Stopped</option>
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-env" className="text-xs font-medium text-on-surface-variant">
          Environment
        </label>
        <select
          id="metrics-env"
          value={environment}
          onChange={(e) => onEnvironmentChange(e.target.value as MetricsEnvironment | '')}
          className={selectClassName}
        >
          <option value="">All</option>
          <option value="production">Production</option>
          <option value="sandbox">Sandbox</option>
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="metrics-refresh" className="text-xs font-medium text-on-surface-variant">
          Auto-refresh
        </label>
        <select
          id="metrics-refresh"
          value={autoRefresh}
          onChange={(e) => onAutoRefreshChange(e.target.value as MetricsAutoRefresh)}
          className={selectClassName}
        >
          {REFRESH_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </Button>
        <Button type="button" variant="tonal" size="sm" onClick={onRefresh} disabled={isFetching}>
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>
    </div>
  );
}

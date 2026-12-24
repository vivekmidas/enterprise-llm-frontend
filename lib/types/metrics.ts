export type MetricsTimeRangePreset = '30m' | '1h' | '6h' | '12h' | '18h' | '24h';
export type MetricsActivityDimension = 'tool' | 'agent';
export type MetricsLatencyPercentile = 'p50' | 'p95';
export type MetricsEnvironment = 'production' | 'sandbox';
export type MetricsAutoRefresh = 'off' | '15s' | '60s';

export interface MetricsKpiQueryParams {
  range: MetricsTimeRangePreset;
  customerId?: string | null;
  workflowId?: string | null;
  agentId?: string | null;
  tools?: string[];
  status?: string | null;
  environment?: MetricsEnvironment | null;
  dimension?: MetricsActivityDimension;
  percentile?: MetricsLatencyPercentile;
}

export interface KpiSummary {
  total_executions: number;
  error_rate_pct: number;
  p95_latency_ms: number;
  active_running: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  pending_hitl_approvals: number;
  guardrail_triggers: number;
}

export interface ExecutionBucket {
  bucket_start: string;
  total: number;
  completed: number;
  running: number;
  failed: number;
  stopped: number;
  error_rate_pct: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  guardrail_triggers: number;
}

export interface StackedActivitySeries {
  dimension: MetricsActivityDimension;
  series_keys: string[];
  buckets: Array<{ bucket_start: string; counts: Record<string, number> }>;
}

export interface ToolLatencySeries {
  dimension: MetricsActivityDimension;
  percentile: MetricsLatencyPercentile;
  active_series: string[];
  available_series: string[];
  buckets: Array<{ bucket_start: string; values: Record<string, number | null> }>;
}

export interface ErrorBreakdownItem {
  error_code: string;
  count: number;
}

export interface FleetPanel {
  top_tenants: Array<{
    customer_id: string;
    executions: number;
    error_rate_pct: number;
    estimated_cost_usd: number;
  }>;
  provider_health: Array<{
    provider_name: string;
    executions: number;
    error_rate_pct: number;
    p95_latency_ms: number;
  }>;
}

export interface MetricsKpiResponse {
  range_preset: MetricsTimeRangePreset;
  bucket_minutes: number;
  window_start: string;
  window_end: string;
  tenant_scope: string;
  kpi: KpiSummary;
  executions_timeseries: ExecutionBucket[];
  tool_activity_stacked: StackedActivitySeries;
  tool_latency_timeseries: ToolLatencySeries;
  error_breakdown: ErrorBreakdownItem[];
  fleet: FleetPanel | null;
  filter_options: {
    workflows: string[];
    agents: string[];
    tools: string[];
  };
}

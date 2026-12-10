/**
 * Shared TypeScript contracts for Unified Studio Control Panel (STORY-AGENT-001).
 */

export type StudioAssetType = 'workflow' | 'agent';

export interface StudioKpiSummary {
  active_agents: number;
  total_agents: number;
  active_workflows: number;
  total_workflows: number;
  base_tools_count: number;
  configured_tools_count: number;
  mcp_servers_count: number;
  runs_24h: number;
  success_rate_24h: number | null;
  avg_latency_ms_24h: number;
}

export interface StudioAssetSummary {
  id: string;
  name: string;
  description: string;
  asset_type: StudioAssetType;
  version: number;
  is_enabled: boolean;
  is_runnable: boolean;
  category?: string | null;
  tags: string[];
  customer_id?: string | null;
  user_id?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  bound_model?: string | null;
  bound_profile_id?: string | null;
  attached_tools: string[];
  attached_tools_count: number;
  is_pinned: boolean;
  last_run_status?: string | null;
  last_run_at?: string | null;
  avg_latency_ms_24h?: number | null;
  runs_24h: number;
}

export interface StudioRunSummary {
  trace_id: string;
  workflow_id?: string | null;
  workflow_name: string;
  asset_type: StudioAssetType;
  status: string;
  source: string;
  latency_ms: number;
  nodes_executed: number;
  total_tokens?: number | null;
  user_id?: string | null;
  customer_id?: string | null;
  timestamp?: number | null;
  timestamp_iso?: string | null;
  error?: string | null;
}

export interface StudioOverviewResponse {
  tenant_id?: string | null;
  tenant_name?: string | null;
  tenant_domain?: string | null;
  kpis: StudioKpiSummary;
  quick_launch: StudioAssetSummary[];
  recent_runs: StudioRunSummary[];
  traces_degraded: boolean;
}

export interface StudioAssetListResponse {
  items: StudioAssetSummary[];
  total: number;
  limit: number;
  offset: number;
  available_models: Array<{ id: string; name: string }>;
}

export interface StudioToolUtilization {
  node_name: string;
  label: string;
  calls: number;
  avg_latency_ms: number;
  failure_count: number;
  failure_rate_pct: number;
}

export interface StudioAssetProfileMetrics {
  total_runs: number;
  success_count: number;
  failure_count: number;
  running_count: number;
  success_rate_pct: number | null;
  avg_latency_ms: number;
  p95_latency_ms: number;
  total_tokens: number;
  avg_tokens_per_run: number;
  avg_iterations: number;
  window_minutes: number;
}

export interface StudioAssetProfileResponse {
  asset: StudioAssetSummary;
  metrics: StudioAssetProfileMetrics;
  tool_utilization: StudioToolUtilization[];
  runs: StudioRunSummary[];
  total_runs_count: number;
  limit: number;
  offset: number;
  traces_degraded: boolean;
}

export interface StudioBaseToolSummary {
  name: string;
  label: string;
  description: string;
  node_type: string;
  taxonomy: 'triggers' | 'models' | 'tools' | 'agents';
  category?: string | null;
  group?: string | null;
  icon?: string | null;
  color?: string | null;
  version?: string | null;
  is_enabled: boolean;
  usage_count: number;
  input_contract: Record<string, any>;
  output_contract: Record<string, any>;
  parameter_names: string[];
}

export interface StudioConfiguredToolSummary {
  id: string;
  name: string;
  slug: string;
  parent_base_tool: string;
  description: string;
  dynamic_inputs_count: number;
  usage_count: number;
  is_enabled: boolean;
}

export interface StudioMcpServerSummary {
  id: string;
  name: string;
  endpoint_url: string;
  health_status: string;
  discovered_tools_count: number;
  is_enabled: boolean;
}

export interface StudioToolsCatalogResponse {
  base_tools: StudioBaseToolSummary[];
  base_tools_total: number;
  configured_tools: StudioConfiguredToolSummary[];
  configured_tools_feature_ready: boolean;
  mcp_servers: StudioMcpServerSummary[];
  mcp_servers_feature_ready: boolean;
  limit: number;
  offset: number;
}

export interface StudioRunsListResponse {
  items: StudioRunSummary[];
  total: number;
  limit: number;
  offset: number;
  summary: StudioAssetProfileMetrics;
  assets_filter_options: Array<{ id: string; name: string; asset_type: StudioAssetType }>;
  traces_degraded: boolean;
}

export interface StudioSearchItem {
  id: string;
  name: string;
  description: string;
  kind: 'agent' | 'workflow' | 'tool';
  is_enabled: boolean;
  subtitle?: string | null;
}

export interface StudioSearchResponse {
  query: string;
  agents: StudioSearchItem[];
  workflows: StudioSearchItem[];
  tools: StudioSearchItem[];
}

export interface PinAssetResponse {
  workflow_id: string;
  is_pinned: boolean;
  pinned_at?: string | null;
}

export interface DuplicateWorkflowResponse {
  id: string;
  name: string;
  asset_type: StudioAssetType;
  version: number;
  customer_id?: string | null;
  source_workflow_id: string;
}

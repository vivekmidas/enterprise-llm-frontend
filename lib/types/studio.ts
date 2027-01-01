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

export interface StudioCategoryOption {
  id: string;
  group?: string | null;
  label: string;
  icon?: string | null;
  color?: string | null;
  description?: string | null;
}

export interface StudioBaseToolSummary {
  name: string;
  label: string;
  description: string;
  node_type: string;
  taxonomy: 'triggers' | 'models' | 'tools' | 'agents';
  category?: string | null;
  category_label?: string | null;
  category_color?: string | null;
  group?: string | null;
  icon?: string | null;
  color?: string | null;
  version?: string | null;
  is_enabled: boolean;
  can_create_tool?: boolean;
  allow_node_testing?: boolean;
  usage_count: number;
  input_contract: Record<string, any>;
  output_contract: Record<string, any>;
  parameter_names: string[];
}

export interface StudioConfiguredToolSummary {
  id: string;
  node_name?: string;
  name: string;
  slug: string;
  parent_base_tool: string;
  parent_base_label?: string;
  parent_enabled?: boolean;
  description: string;
  category: string;
  category_label?: string;
  category_color?: string | null;
  icon?: string | null;
  color?: string | null;
  scope?: 'tenant' | 'system';
  customer_id?: string | null;
  created_by?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  dynamic_inputs_count: number;
  locked_inputs_count?: number;
  usage_count: number;
  is_enabled: boolean;
  is_mcp_exposed?: boolean;
  can_edit?: boolean;
  can_test?: boolean;
  can_expose_mcp?: boolean;
  mcp_tool_spec?: Record<string, any>;
}

export interface ToolPropertyField {
  key: string;
  label: string;
  type: string;
  description: string;
  value: any;
  default: any;
  options: string[];
  multiple: boolean;
  is_secret: boolean;
  is_editable: boolean;
  scope?: 'system' | 'user';
}

export interface ToolParameterBinding {
  field_name: string;
  field_type: string;
  mode: 'locked' | 'dynamic';
  locked_value?: any;
  description: string;
  required: boolean;
  default_value?: any;
  allowed_values: any[];
}

export interface BaseToolBlueprintResponse {
  base_node_name: string;
  base_node_label: string;
  base_description: string;
  node_type: string;
  default_category: string;
  icon?: string | null;
  color?: string | null;
  allow_node_testing: boolean;
  can_test: boolean;
  can_publish_system: boolean;
  properties: ToolPropertyField[];
  parameter_bindings: ToolParameterBinding[];
  output_contract: Record<string, any>;
  categories: StudioCategoryOption[];
}

export interface CreateConfiguredToolPayload {
  base_node_name: string;
  name: string;
  tool_slug: string;
  description: string;
  category: string;
  scope?: 'tenant' | 'system';
  customer_id?: string | null;
  properties: Record<string, any>;
  parameter_bindings: ToolParameterBinding[];
  is_mcp_exposed?: boolean;
}

export interface UpdateConfiguredToolPayload {
  name?: string;
  description?: string;
  category?: string;
  properties?: Record<string, any>;
  parameter_bindings?: ToolParameterBinding[];
  is_enabled?: boolean;
  is_mcp_exposed?: boolean;
  customer_id?: string | null;
}

export interface ConfiguredToolDetailResponse {
  tool: StudioConfiguredToolSummary;
  properties: ToolPropertyField[];
  parameter_bindings: ToolParameterBinding[];
  input_contract: Record<string, any>;
  output_contract: Record<string, any>;
  sample_input: Record<string, any>;
  mcp_tool_spec: Record<string, any>;
  llm_tool_spec: Record<string, any>;
  mcp_endpoint_path: string;
  categories: StudioCategoryOption[];
}

export interface TestConfiguredToolPayload {
  tool_id?: string | null;
  base_node_name?: string | null;
  properties?: Record<string, any>;
  parameter_bindings?: ToolParameterBinding[];
  input_data: Record<string, any>;
  customer_id?: string | null;
}

export interface TestConfiguredToolResponse {
  status: 'completed' | 'failed';
  latency_ms: number;
  tool_name: string;
  effective_dynamic_input: Record<string, any>;
  output: any;
  error?: string | null;
  violations: string[];
}

export interface DeleteConfiguredToolResponse {
  id: string;
  deleted: boolean;
  affected_workflows: number;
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
  configured_tools_total?: number;
  configured_tools_feature_ready: boolean;
  categories?: StudioCategoryOption[];
  mcp_servers: StudioMcpServerSummary[];
  mcp_servers_feature_ready: boolean;
  mcp_endpoint_path?: string;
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

/* ==============================================================================
   EPIC-RESOURCE-001 (Phase A): Tier-1 Tenant Resources & Tier-2 Versioned Tools
   ============================================================================== */

export type TenantResourceMode = 'BASE_ONLY' | 'RUNNABLE';
export type ToolVisibility = 'PRIVATE' | 'TENANT_SHARED';
export type ToolLifecycleStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'DEPRECATED';
export type ToolRiskLevel = 'READ_ONLY' | 'MUTATING';
export type ToolHitlPolicy = 'OPTIONAL' | 'ADMIN_REQUIRED';

export interface TenantResourceSummary {
  id: string;
  customer_id: string;
  base_node_name: string;
  base_node_label?: string | null;
  category_id?: string | null;
  category_label?: string | null;
  slug: string;
  name: string;
  description?: string | null;
  resource_mode: TenantResourceMode;
  is_enabled: boolean;
  child_tool_count: number;
  created_by?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface TenantResourceDetailResponse extends TenantResourceSummary {
  system_properties: Record<string, any>;
  default_properties: Record<string, any>;
  secrets_masked: boolean;
  manifest_input_contract?: Record<string, any> | null;
  manifest_output_contract?: Record<string, any> | null;
}

export interface TenantResourceListResponse {
  items: TenantResourceSummary[];
  total: number;
}

export interface CreateTenantResourcePayload {
  base_node_name: string;
  name: string;
  slug: string;
  description?: string | null;
  category_id?: string | null;
  resource_mode?: TenantResourceMode;
  system_properties?: Record<string, any>;
  default_properties?: Record<string, any>;
  customer_id?: string | null;
}

export interface UpdateTenantResourcePayload {
  name?: string;
  description?: string | null;
  category_id?: string | null;
  resource_mode?: TenantResourceMode;
  system_properties?: Record<string, any>;
  default_properties?: Record<string, any>;
  is_enabled?: boolean;
}

export interface ExposedParamSpec {
  name: string;
  type: 'string' | 'integer' | 'number' | 'boolean' | 'object' | 'array' | 'json';
  required: boolean;
  description?: string | null;
  default?: any;
}

export interface ToolVersionSummary {
  id: string;
  version_number: number;
  locked_functional_config: Record<string, any>;
  exposed_input_schema: Record<string, any>;
  output_schema?: Record<string, any> | null;
  is_breaking_change: boolean;
  changelog?: string | null;
  published_by?: string | null;
  published_at?: string | null;
}

export interface TenantToolSummary {
  id: string;
  customer_id: string;
  parent_resource_id: string;
  parent_resource_slug?: string | null;
  parent_resource_name?: string | null;
  base_node_name?: string | null;
  category_id?: string | null;
  category_label?: string | null;
  category_inherited?: boolean;
  slug: string;
  name: string;
  description?: string | null;
  author_id?: string | null;
  author_name?: string | null;
  visibility: ToolVisibility;
  lifecycle_status: ToolLifecycleStatus;
  active_version_number: number;
  risk_level: ToolRiskLevel;
  hitl_policy: ToolHitlPolicy;
  default_sla_seconds?: number | null;
  is_mcp_exposed: boolean;
  is_enabled: boolean;
  exposed_param_names: string[];
  hosted_mcp_bindings?: {
    server_id: string;
    server_name: string;
    server_slug: string;
    endpoint_url: string;
    auth_type: string;
    auth_required: boolean;
    required_scopes: string[];
    is_enabled: boolean;
  }[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface TenantToolDetailResponse extends TenantToolSummary {
  active_version?: ToolVersionSummary | null;
  versions: ToolVersionSummary[];
  mcp_tool_spec: Record<string, any>;
}

export interface TenantToolListResponse {
  items: TenantToolSummary[];
  total: number;
}

export interface CreateV2ToolPayload {
  parent_resource_id: string;
  name: string;
  slug: string;
  description?: string | null;
  category_id?: string | null;
  visibility?: ToolVisibility;
  lifecycle_status?: ToolLifecycleStatus;
  risk_level?: ToolRiskLevel;
  hitl_policy?: ToolHitlPolicy;
  default_sla_seconds?: number | null;
  is_mcp_exposed?: boolean;
  locked_functional_config?: Record<string, any>;
  exposed_params?: ExposedParamSpec[];
  changelog?: string | null;
}

export interface UpdateV2ToolPayload {
  name?: string;
  description?: string | null;
  category_id?: string | null;
  visibility?: ToolVisibility;
  lifecycle_status?: ToolLifecycleStatus;
  risk_level?: ToolRiskLevel;
  hitl_policy?: ToolHitlPolicy;
  default_sla_seconds?: number | null;
  is_mcp_exposed?: boolean;
  is_enabled?: boolean;
  locked_functional_config?: Record<string, any>;
  exposed_params?: ExposedParamSpec[];
  changelog?: string | null;
}

/* ==============================================================================
   EPIC-RESOURCE-001 (Phase B): Dedicated No-Graph Agent Builder & Tool Bindings
   ============================================================================== */

export type BindingTargetType = 'TENANT_TOOL' | 'WORKFLOW_AS_TOOL' | 'MCP_TOOL';
export type ContextResourceSourceType = 'STATIC_DOC' | 'KNOWLEDGE_BASE';
export type ContextResourceMimeType = 'text/markdown' | 'text/plain' | 'application/json';
export type ResourceAttachMode = 'ALWAYS_ATTACH' | 'ON_DEMAND';
export type ReasoningStrategy = 'function_calling' | 'react';

export interface ContextResourceSummary {
  id: string;
  customer_id: string;
  category_id?: string | null;
  category_label?: string | null;
  slug: string;
  name: string;
  description?: string | null;
  uri: string;
  source_type: ContextResourceSourceType;
  mime_type: ContextResourceMimeType;
  knowledge_base_id?: string | null;
  knowledge_base_name?: string | null;
  visibility: 'PRIVATE' | 'TENANT_SHARED';
  is_mcp_exposed: boolean;
  is_enabled: boolean;
  author_id?: string | null;
  author_name?: string | null;
  content_length: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ContextResourceDetailResponse extends ContextResourceSummary {
  content?: string | null;
  source_ref: Record<string, any>;
  mcp_resource_spec: Record<string, any>;
}

export interface ContextResourceListResponse {
  items: ContextResourceSummary[];
  total: number;
}

export interface CreateContextResourcePayload {
  name: string;
  slug: string;
  description?: string | null;
  category_id?: string | null;
  uri?: string | null;
  source_type: ContextResourceSourceType;
  mime_type?: ContextResourceMimeType;
  content?: string | null;
  knowledge_base_id?: string | null;
  visibility?: 'PRIVATE' | 'TENANT_SHARED';
  is_mcp_exposed?: boolean;
  is_enabled?: boolean;
  customer_id?: string | null;
}

export interface UpdateContextResourcePayload {
  name?: string;
  description?: string | null;
  category_id?: string | null;
  uri?: string | null;
  mime_type?: ContextResourceMimeType;
  content?: string | null;
  knowledge_base_id?: string | null;
  visibility?: 'PRIVATE' | 'TENANT_SHARED';
  is_mcp_exposed?: boolean;
  is_enabled?: boolean;
}

export interface KnowledgeBaseOption {
  id: string;
  name: string;
  description?: string | null;
  scope: string;
  is_system: boolean;
}

export interface KnowledgeBaseOptionListResponse {
  items: KnowledgeBaseOption[];
  total: number;
}

export interface AgentResourceBindingInput {
  resource_id: string;
  attach_mode?: ResourceAttachMode;
  is_enabled?: boolean;
}

export interface AgentResourceBindingDetail {
  id: string;
  resource_id: string;
  uri: string;
  name: string;
  slug: string;
  description?: string | null;
  source_type: ContextResourceSourceType;
  mime_type: string;
  attach_mode: ResourceAttachMode;
  is_mcp_exposed: boolean;
  is_enabled: boolean;
  is_available: boolean;
}

export interface AgentToolBindingInput {
  target_type: BindingTargetType;
  target_id: string;
  pinned_version_number?: number | null;
  pin_strategy?: 'EXACT_VERSION' | 'LATEST_COMPATIBLE';
  agent_locked_inputs?: Record<string, any>;
  require_hitl?: boolean;
  sla_seconds_override?: number | null;
  usage_instructions_override?: string | null;
  observation_max_chars?: number | null;
  is_enabled?: boolean;
}

export interface AgentToolBindingDetail {
  id: string;
  target_type: BindingTargetType;
  target_id: string;
  target_name: string;
  target_slug: string;
  target_description?: string | null;
  category_label?: string | null;
  author_name?: string | null;
  pinned_version_number?: number | null;
  latest_version_number?: number | null;
  has_newer_version: boolean;
  pin_strategy: 'EXACT_VERSION' | 'LATEST_COMPATIBLE';
  risk_level: string;
  tool_hitl_policy: string;
  require_hitl: boolean;
  effective_hitl_required: boolean;
  sla_seconds_override?: number | null;
  effective_sla_seconds?: number | null;
  agent_locked_inputs: Record<string, any>;
  exposed_param_names: string[];
  llm_visible_param_names: string[];
  usage_instructions_override?: string | null;
  observation_max_chars?: number | null;
  effective_observation_max_chars?: number | null;
  observation_limit_source?: 'agent' | 'tenant' | 'platform' | null;
  platform_observation_default?: number | null;
  platform_observation_ceiling?: number | null;
  tenant_observation_override?: number | null;
  observation_capped_by_ceiling?: boolean;
  is_enabled: boolean;
  is_available: boolean;
}

export interface McpRuntimeLimitObservation {
  platform_default: number;
  platform_ceiling: number;
  tenant_override: number | null;
  agent_override: number | null;
  effective: number;
  source: 'agent' | 'tenant' | 'platform';
  capped_by_ceiling: boolean;
}

export interface McpRuntimeLimitDescription {
  platform_default: number;
  tenant_override: number | null;
  effective: number;
  source: 'tenant' | 'platform';
}

export interface McpRuntimeLimitsResponse {
  customer_id: string | null;
  can_edit_platform: boolean;
  can_edit_tenant: boolean;
  observation: McpRuntimeLimitObservation;
  description: McpRuntimeLimitDescription;
  defaults: {
    observation_max_chars: number;
    observation_ceiling_chars: number;
    description_max_chars: number;
  };
  bounds: {
    observation_max_chars: { min: number; max: number };
    description_max_chars: { min: number; max: number };
  };
}

export interface AgentConfigResponse {
  id: string;
  customer_id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  tags: string[];
  version: number;
  is_enabled: boolean;
  model_profile_id?: string | null;
  instructions: string;
  reasoning_strategy: ReasoningStrategy;
  max_iterations: number;
  memory_enabled: boolean;
  memory_window_turns: number;
  tool_bindings: AgentToolBindingDetail[];
  resource_bindings?: AgentResourceBindingDetail[];
  llm_tool_specs: Record<string, any>[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CreateAgentPayload {
  name: string;
  description?: string | null;
  category?: string | null;
  tags?: string[];
  model_profile_id?: string | null;
  instructions?: string;
  reasoning_strategy?: ReasoningStrategy;
  max_iterations?: number;
  memory_enabled?: boolean;
  memory_window_turns?: number;
  tool_bindings?: AgentToolBindingInput[];
  resource_bindings?: AgentResourceBindingInput[];
  customer_id?: string | null;
}

export interface UpdateAgentPayload {
  name?: string;
  description?: string | null;
  category?: string | null;
  tags?: string[];
  is_enabled?: boolean;
  model_profile_id?: string | null;
  instructions?: string;
  reasoning_strategy?: ReasoningStrategy;
  max_iterations?: number;
  memory_enabled?: boolean;
  memory_window_turns?: number;
  tool_bindings?: AgentToolBindingInput[];
  resource_bindings?: AgentResourceBindingInput[];
}

export interface AgentTraceEvent {
  seq: number;
  iteration: number;
  kind: 'llm_call' | 'tool_call' | 'hitl_pause' | 'tool_skipped' | 'fallback';
  name: string;
  status: 'COMPLETED' | 'PAUSED_HITL' | 'SKIPPED' | 'ERROR';
  latency_ms: number;
  input?: any;
  output?: any;
  error?: string | null;
  reasoning?: string | null;
  reasoning_source?: 'native_thinking' | 'prompted_rationale' | 'runtime_note' | null;
  tokens?: {
    prompt_tokens?: number | null;
    completion_tokens?: number | null;
    total_tokens?: number | null;
  } | null;
  metadata?: Record<string, any>;
}

export interface AgentReasoningStep {
  iteration: number;
  thought: string;
  tool_slug?: string | null;
  tool_name?: string | null;
  proposed_inputs: Record<string, any>;
  status: 'COMPLETED' | 'PAUSED_HITL' | 'SKIPPED' | 'ERROR';
  sla_seconds?: number | null;
  observation: string;
  output?: any;
  pending_action_id?: string | null;
  latency_ms?: number | null;
  error?: string | null;
}

export interface AgentTestResponse {
  agent_id: string;
  session_id: string;
  trace_id?: string | null;
  status: 'COMPLETED' | 'PAUSED_HITL' | 'ERROR';
  steps: AgentReasoningStep[];
  final_answer: string;
  active_tool_count: number;
  available_tools?: string[];
  tools_used?: string[];
  pending_action_id?: string | null;
  pending_action_short_code?: string | null;
  llm_mode?: 'llm' | 'deterministic_fallback' | 'error';
  llm_model?: string | null;
  llm_provider?: string | null;
  llm_fallback_reason?: string | null;
  total_latency_ms?: number;
  llm_latency_ms?: number;
  tool_latency_ms?: number;
  token_usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  } | null;
  trace?: AgentTraceEvent[];
  debug_trace_enabled?: boolean;
  reasoning_enabled?: boolean;
  trace_mode?: 'test' | 'prod_off' | 'prod_on';
}

/* ==============================================================================
   EPIC-RESOURCE-001 (Phase C): Unified HITL & Tool Publish Pending Actions
   ============================================================================== */

export type ApprovalActionType = 'RUNTIME_EXECUTION' | 'TOOL_PUBLISH' | 'WORKFLOW_APPROVAL';
export type ApprovalStatus =
  | 'PENDING'
  | 'HOLD'
  | 'ESCALATED'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'AUTO_APPROVED';

export interface PendingActionSummary {
  id: string;
  short_code: string;
  customer_id: string;
  action_type: ApprovalActionType;
  status: ApprovalStatus;
  workflow_id?: string | null;
  workflow_name?: string | null;
  run_id?: string | null;
  agent_node_id?: string | null;
  node_label?: string | null;
  tool_id?: string | null;
  tool_slug?: string | null;
  tool_version_number?: number | null;
  requested_by?: string | null;
  requester_name?: string | null;
  assigned_approver_role: string;
  assigned_approver_user_id?: string | null;
  assigned_approver_name?: string | null;
  escalation_role?: string | null;
  pause_reason?: string | null;
  matched_rule_summary?: string | null;
  on_expire_action?: string;
  hold_timeout_seconds?: number | null;
  hold_expires_at?: string | null;
  context_snapshot?: Record<string, any>;
  workflow_history?: Array<Record<string, any>>;
  audit_trail?: Array<Record<string, any>>;
  summary: string;
  proposed_payload: Record<string, any>;
  modified_payload?: Record<string, any> | null;
  sla_seconds: number;
  sla_deadline_at: string;
  seconds_remaining: number;
  is_expiring_soon: boolean;
  can_decide?: boolean;
  decided_by?: string | null;
  decided_at?: string | null;
  decision_comment?: string | null;
  mttr_seconds?: number | null;
  created_at: string;
}

export interface ApprovalsKpiSummary {
  pending_count: number;
  hold_count?: number;
  escalated_count?: number;
  expiring_soon_count: number;
  avg_mttr_seconds?: number | null;
  sla_compliance_pct?: number | null;
}

export interface ApprovalsDashboardResponse {
  kpis: ApprovalsKpiSummary;
  workflow_approvals?: PendingActionSummary[];
  runtime_actions: PendingActionSummary[];
  publish_requests: PendingActionSummary[];
  total_workflow?: number;
  total_runtime: number;
  total_publish: number;
}

export interface DecidePendingActionPayload {
  decision: 'APPROVED' | 'REJECTED' | 'HOLD' | 'ESCALATED';
  decision_comment?: string | null;
  modified_payload?: Record<string, any> | null;
}

export interface DraftToolSummary {
  name: string;
  slug: string;
  description?: string | null;
  exposed_params: string[];
  require_hitl: boolean;
}

export interface DraftAgentInstructionsPayload {
  name?: string | null;
  description?: string | null;
  goal?: string | null;
  current_instructions?: string | null;
  model_profile_id?: string | null;
  reasoning_strategy?: ReasoningStrategy;
  tools: DraftToolSummary[];
  customer_id?: string | null;
}

export interface DraftAgentInstructionsResponse {
  instructions: string;
  llm_mode: 'llm' | 'deterministic_fallback' | 'error';
}

export interface DraftToolDescriptionPayload {
  name?: string | null;
  slug?: string | null;
  description?: string | null;
  risk_level?: string | null;
  locked_config?: Record<string, any>;
  exposed_params?: Array<{
    name: string;
    type?: string;
    required?: boolean;
    description?: string | null;
  }>;
  model_profile_id?: string | null;
  customer_id?: string | null;
}

export interface DraftToolDescriptionResponse {
  description: string;
  llm_mode: 'llm' | 'deterministic_fallback' | 'error';
}

/* EPIC-MCP-001 / STORY-MCP-002 (Issue #11): External MCP Server Registry */
export type McpServerScope = 'generic' | 'tenant';
export type McpServerKind = 'external' | 'hosted';
export type McpBindingTargetType = 'TIER2_TOOL' | 'WORKFLOW' | 'RESOURCE';
export type McpAuthType = 'none' | 'bearer' | 'api_key_header' | 'oauth2';
export type McpAuthMode = 'inherit' | 'override';
// Free-form validated preset slug backed by the central oauth_provider_presets DB table.
export type McpOAuthPreset = string;
export type McpOAuthConnectionStatus = 'connected' | 'needs_reauth' | 'disconnected' | 'unconfigured';

export interface McpOAuthPresetSummary {
  id?: string | null;
  key: McpOAuthPreset;
  label: string;
  auth_url: string;
  token_url: string;
  revocation_url: string;
  default_scopes: string;
  use_pkce: boolean;
  hint?: string | null;
  allowed_hosts?: string[];
  is_enabled?: boolean;
  sort_order?: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CreateMcpOAuthPresetPayload {
  key: string;
  label: string;
  auth_url?: string;
  token_url?: string;
  revocation_url?: string;
  default_scopes?: string;
  use_pkce?: boolean;
  hint?: string | null;
  allowed_hosts?: string[];
  is_enabled?: boolean;
  sort_order?: number;
}

export interface UpdateMcpOAuthPresetPayload {
  label?: string;
  auth_url?: string;
  token_url?: string;
  revocation_url?: string;
  default_scopes?: string;
  use_pkce?: boolean;
  hint?: string | null;
  allowed_hosts?: string[];
  is_enabled?: boolean;
  sort_order?: number;
}

export interface McpOAuthAppSummary {
  id: string;
  customer_id: string;
  name: string;
  provider_preset: McpOAuthPreset;
  auth_url: string;
  token_url: string;
  revocation_url?: string | null;
  scopes?: string | null;
  use_pkce: boolean;
  client_id_hint: string;
  has_client_secret: boolean;
  issuer?: string | null;
  audience?: string | null;
  jwks_url?: string | null;
  introspection_url?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface McpOAuthAppListResponse {
  items: McpOAuthAppSummary[];
  total: number;
}

export interface CreateMcpOAuthAppPayload {
  customer_id?: string | null;
  name: string;
  provider_preset: McpOAuthPreset;
  auth_url: string;
  token_url: string;
  revocation_url?: string | null;
  scopes?: string | null;
  use_pkce?: boolean;
  client_id: string;
  client_secret?: string | null;
  issuer?: string | null;
  audience?: string | null;
  jwks_url?: string | null;
  introspection_url?: string | null;
}

export interface UpdateMcpOAuthAppPayload {
  name?: string;
  provider_preset?: McpOAuthPreset;
  auth_url?: string;
  token_url?: string;
  revocation_url?: string | null;
  scopes?: string | null;
  use_pkce?: boolean;
  client_id?: string | null;
  client_secret?: string | null;
  issuer?: string | null;
  audience?: string | null;
  jwks_url?: string | null;
  introspection_url?: string | null;
}

export interface McpServerSummary {
  id: string;
  scope: McpServerScope;
  server_kind?: McpServerKind;
  require_auth_for_list?: boolean;
  customer_id?: string | null;
  customer_name?: string | null;
  slug: string;
  name: string;
  description?: string | null;
  endpoint_url: string;
  allowed_hosts?: string[] | null;
  auth_type?: McpAuthType | null;
  auth_header_name?: string | null;
  has_secret?: boolean | null;
  oauth_app_id?: string | null;
  oauth_app_name?: string | null;
  oauth_connection_status?: McpOAuthConnectionStatus | null;
  oauth_expires_at?: string | null;
  oauth_has_refresh_token?: boolean | null;
  is_enabled: boolean;
  tenant_enabled?: boolean | null;
  effective_enabled: boolean;
  disabled_globally: boolean;
  auth_mode?: McpAuthMode | null;
  override_auth_type?: McpAuthType | null;
  override_auth_header_name?: string | null;
  override_has_secret?: boolean | null;
  override_oauth_app_id?: string | null;
  opted_in_tenants_count?: number | null;
  health_status: string;
  tenant_health_status?: string | null;
  last_error?: string | null;
  tenant_last_error?: string | null;
  last_tested_at?: string | null;
  tenant_last_tested_at?: string | null;
  last_synced_at?: string | null;
  tenant_last_synced_at?: string | null;
  auto_sync_enabled?: boolean;
  auto_sync_interval_hours?: number;
  next_sync_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface McpServerListResponse {
  items: McpServerSummary[];
  total: number;
}

export interface CreateMcpServerPayload {
  name: string;
  slug: string;
  description?: string | null;
  scope: McpServerScope;
  server_kind?: McpServerKind;
  require_auth_for_list?: boolean;
  customer_id?: string | null;
  endpoint_url?: string | null;
  allowed_hosts?: string[];
  auth_type: McpAuthType;
  auth_header_name?: string | null;
  auth_secret?: string | null;
  oauth_app_id?: string | null;
  is_enabled?: boolean;
}

export interface UpdateMcpServerPayload {
  name?: string;
  description?: string | null;
  endpoint_url?: string;
  require_auth_for_list?: boolean;
  allowed_hosts?: string[];
  auth_type?: McpAuthType;
  auth_header_name?: string | null;
  auth_secret?: string | null;
  oauth_app_id?: string | null;
  is_enabled?: boolean;
  reason?: string | null;
}

export interface ToggleMcpServerPayload {
  is_enabled: boolean;
  customer_id?: string | null;
  reason?: string | null;
}

export interface McpTenantOverridePayload {
  customer_id?: string | null;
  is_enabled?: boolean;
  auth_mode: McpAuthMode;
  auth_type?: McpAuthType | null;
  auth_header_name?: string | null;
  auth_secret?: string | null;
  oauth_app_id?: string | null;
  reason?: string | null;
}

/* STORY-MCP-003 (Issue #12): Discovery, Sync, Schedule & In-UI Tool Testing */
export interface McpStageResult {
  stage: string;
  label: string;
  status: 'passed' | 'failed' | 'skipped' | 'warning';
  latency_ms: number;
  detail?: string | null;
}

export interface TestMcpConnectionResponse {
  server_id: string;
  health_status: string;
  latency_ms: number;
  protocol_version?: string | null;
  capabilities: Record<string, unknown>;
  last_tested_at: string;
  error?: string | null;
  error_code?: string | null;
  stages: McpStageResult[];
}

export interface SyncMcpServerResponse {
  server_id: string;
  scope_mode: 'global' | 'tenant' | 'tenant_connectivity_only';
  health_status: string;
  added: number;
  updated: number;
  schema_changed: number;
  marked_stale: number;
  resources_count: number;
  last_synced_at?: string | null;
  last_tested_at: string;
  warnings: string[];
  error?: string | null;
  error_code?: string | null;
  stages: McpStageResult[];
}

export interface UpdateMcpSchedulePayload {
  auto_sync_enabled: boolean;
  auto_sync_interval_hours: number;
}

export interface McpServerToolSummary {
  id: string;
  server_id: string;
  name: string;
  category?: string | null;
  description?: string | null;
  input_schema: Record<string, unknown>;
  schema_hash: string;
  global_enabled_for_agent: boolean;
  global_exposed_via_gateway: boolean;
  tenant_enabled_for_agent?: boolean | null;
  tenant_exposed_via_gateway?: boolean | null;
  enabled_for_agent: boolean;
  exposed_via_gateway: boolean;
  is_stale: boolean;
  schema_changed_at?: string | null;
  removed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface McpServerToolListResponse {
  items: McpServerToolSummary[];
  total: number;
  context_mode: 'global' | 'tenant';
  customer_id?: string | null;
  customer_name?: string | null;
}

export interface ToggleMcpToolPayload {
  customer_id?: string | null;
  enabled_for_agent?: boolean;
  exposed_via_gateway?: boolean;
}

/* EPIC-MCP-HOSTED-001: Hosted MCP Server Tool Bindings */
export interface McpServerToolBindingSummary {
  id: string;
  server_id: string;
  target_type: McpBindingTargetType;
  target_id: string;
  tool_name?: string | null;
  tool_name_override?: string | null;
  description?: string | null;
  required_scopes: string[];
  is_enabled: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface McpServerToolBindingListResponse {
  items: McpServerToolBindingSummary[];
  total: number;
}

export interface CreateMcpServerToolBindingPayload {
  target_type?: McpBindingTargetType;
  target_id: string;
  tool_name_override?: string | null;
  required_scopes?: string[];
  is_enabled?: boolean;
}

export interface UpdateMcpServerToolBindingPayload {
  tool_name_override?: string | null;
  required_scopes?: string[];
  is_enabled?: boolean;
}

export interface BulkToggleMcpToolsPayload {
  tool_ids: string[];
  customer_id?: string | null;
  enabled_for_agent?: boolean;
  exposed_via_gateway?: boolean;
}

export interface BulkToggleMcpToolsResponse {
  server_id: string;
  updated: number;
  skipped: number;
}

export interface McpServerResourceSummary {
  id: string;
  server_id: string;
  uri: string;
  name: string;
  mime_type?: string | null;
  description?: string | null;
  is_stale: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface McpServerResourceListResponse {
  items: McpServerResourceSummary[];
  total: number;
}

export interface TestMcpToolPayload {
  customer_id?: string | null;
  arguments: Record<string, unknown>;
  reason?: string | null;
}

export interface TestMcpToolResponse {
  tool_id: string;
  tool_name: string;
  content: Array<Record<string, unknown>>;
  is_error: boolean;
  protocol_error?: string | null;
  error_code?: string | null;
  latency_ms: number;
  trace_id: string;
  truncated: boolean;
}

/* STORY-MCP-004 (Issue #13): Agent-Available External MCP Tools */
export interface AvailableMcpToolSummary {
  id: string;
  server_id: string;
  server_name: string;
  server_slug: string;
  server_scope: McpServerScope;
  server_health_status: string;
  name: string;
  llm_tool_name: string;
  category?: string | null;
  description?: string | null;
  input_schema: Record<string, unknown>;
  exposed_param_names: string[];
  schema_hash: string;
  updated_at?: string | null;
}

export interface AvailableMcpToolsResponse {
  items: AvailableMcpToolSummary[];
  total: number;
}

export interface McpServerTenantAssignmentSummary {
  customer_id: string;
  customer_name: string;
  customer_domain?: string | null;
  is_enabled: boolean;
  auth_mode: McpAuthMode;
  has_override_secret: boolean;
  health_status: string;
  last_error?: string | null;
  enabled_tools_count: number;
  total_tools_count: number;
}

export interface McpServerTenantAssignmentsResponse {
  server_id: string;
  server_name: string;
  global_enabled: boolean;
  items: McpServerTenantAssignmentSummary[];
  total: number;
}

export interface BulkAssignMcpTenantsPayload {
  assignments: Array<{ customer_id: string; is_enabled: boolean }>;
  reason?: string | null;
}

export interface BulkAssignMcpTenantsResponse {
  server_id: string;
  updated: number;
  skipped: Array<{ customer_id: string; reason: string }>;
}

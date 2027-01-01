import { LoginPayload, RegisterPayload } from '@/lib/types/login';

import type {
  AvailableMcpToolsResponse,
  BaseToolBlueprintResponse,
  BulkAssignMcpTenantsPayload,
  BulkAssignMcpTenantsResponse,
  BulkToggleMcpToolsPayload,
  BulkToggleMcpToolsResponse,
  ConfiguredToolDetailResponse,
  CreateConfiguredToolPayload,
  DeleteConfiguredToolResponse,
  DuplicateWorkflowResponse,
  PinAssetResponse,
  StudioAssetListResponse,
  StudioAssetProfileResponse,
  StudioOverviewResponse,
  StudioRunsListResponse,
  StudioSearchResponse,
  StudioToolsCatalogResponse,
  TestConfiguredToolPayload,
  TestConfiguredToolResponse,
  UpdateConfiguredToolPayload,
  ContextResourceDetailResponse,
  CreateMcpServerPayload,
  McpServerListResponse,
  McpServerResourceListResponse,
  McpServerSummary,
  McpServerTenantAssignmentsResponse,
  McpServerToolListResponse,
  McpServerToolSummary,
  McpTenantOverridePayload,
  SyncMcpServerResponse,
  TestMcpConnectionResponse,
  TestMcpToolPayload,
  TestMcpToolResponse,
  ToggleMcpServerPayload,
  ToggleMcpToolPayload,
  UpdateMcpSchedulePayload,
  UpdateMcpServerPayload,
  ContextResourceListResponse,
  CreateContextResourcePayload,
  KnowledgeBaseOptionListResponse,
  UpdateContextResourcePayload,
  CreateTenantResourcePayload,
  UpdateTenantResourcePayload,
  TenantResourceDetailResponse,
  TenantResourceListResponse,
  CreateV2ToolPayload,
  UpdateV2ToolPayload,
  TenantToolDetailResponse,
  TenantToolListResponse,
  AgentConfigResponse,
  CreateAgentPayload,
  UpdateAgentPayload,
  AgentTestResponse,
  DraftAgentInstructionsPayload,
  DraftAgentInstructionsResponse,
  DraftToolDescriptionPayload,
  DraftToolDescriptionResponse,
  ApprovalsDashboardResponse,
  DecidePendingActionPayload,
  PendingActionSummary,
} from '@/lib/types/studio';

export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:8000';
import { CategoryItem, AgentPayload } from '@/app/components/component-categoriees';

/* ==============================================================================
   BLOCK COMMENT: TYPED API ERROR & CENTRAL AUTH CREDENTIALS CLIENT
   Attaches HTTP status to errors so TanStack Query can skip retries on 4xx.
   ============================================================================== */
export class ApiError extends Error {
  status: number;
  url: string;
  code?: string;

  constructor(message: string, status: number, url = '', code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.url = url;
    this.code = code;
  }
}

/**
 * Converts unknown thrown errors (ApiError, network TypeError, etc.) into a
 * clear, user-facing message instead of raw browser messages like "Failed to fetch".
 */
export const formatApiError = (err: unknown, fallback = 'Request failed'): string => {
  if (err instanceof ApiError) {
    return err.message || fallback;
  }
  if (err instanceof Error) {
    if (/failed to fetch|load failed|networkerror/i.test(err.message)) {
      return 'Unable to reach the server. Please check your connection or try again.';
    }
    return err.message || fallback;
  }
  return fallback;
};

let inMemoryToken: string | null = null;

export const setAccessToken = (token: string | null) => {
  inMemoryToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      sessionStorage.setItem('token', token);
      document.cookie = `token=${token}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
    } else {
      sessionStorage.removeItem('token');
      localStorage.removeItem('token');
      document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
    }
  }
};

export const getAccessToken = (): string | null => {
  if (inMemoryToken) return inMemoryToken;
  if (typeof window !== 'undefined') {
    return sessionStorage.getItem('token') || localStorage.getItem('token');
  }
  return null;
};

/**
 * Checks whether the browser has a client-visible auth token or cookie hint.
 * Used to avoid firing unauthenticated /auth/me calls on public pages when logged out.
 */
export const hasAuthTokenHint = (): boolean => {
  if (getAccessToken()) return true;
  if (typeof document === 'undefined') return false;
  return document.cookie
    .split(';')
    .some((c) => {
      const trimmed = c.trim();
      return trimmed.startsWith('token=') || trimmed.startsWith('gateway-api-key=');
    });
};

export const getHeaders = (headers: Record<string, string> = {}): Record<string, string> => {
  const token = getAccessToken();
  return {
    ...headers,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const getToken = () => {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : null;
};

export const apiFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
  const headers = getHeaders((init.headers as Record<string, string>) || {});
  return fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });
};

export const handleResponse = async (res: Response, defaultMessage = 'Request failed') => {
  let data: any = {};
  let rawText = '';
  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => ({}));
  } else {
    rawText = await res.text().catch(() => '');
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }
  }

  if (!res.ok || data?.status === 'error') {
    let errorDetail = data?.detail ?? data?.details ?? data?.message;
    if (typeof errorDetail === 'object' && errorDetail !== null) {
      if (Array.isArray(errorDetail)) {
        errorDetail = errorDetail
          .map((d: any) => {
            if (typeof d === 'string') return d;
            const field = Array.isArray(d?.loc)
              ? d.loc.filter((part: any) => part !== 'body' && part !== 'query').join('.')
              : '';
            const msg = d?.msg || JSON.stringify(d);
            return field ? `${field}: ${msg}` : msg;
          })
          .join('; ');
      } else {
        errorDetail = errorDetail.message || JSON.stringify(errorDetail);
      }
    }

    if (!errorDetail) {
      // Avoid dumping raw HTML error pages into the UI
      const cleanText = rawText.trim();
      if (cleanText && !cleanText.startsWith('<')) {
        errorDetail = cleanText.slice(0, 240);
      } else {
        errorDetail = res.status >= 500
          ? `${defaultMessage} (Server error ${res.status})`
          : defaultMessage;
      }
    }

    const errorCode = typeof data?.error_code === 'string' ? data.error_code : undefined;
    console.error(`[API Error ${res.status || ''}] ${res.url}:`, errorDetail);
    throw new ApiError(String(errorDetail), res.status || 500, res.url || '', errorCode);
  }
  return data;
};

export const api = {
  /** Authentication */

  login: async (credentials: LoginPayload) => {
    const res = await fetch(`${BACKEND_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(credentials),
    });
    const data = await handleResponse(res, 'Login failed');
    if (data.token) {
      setAccessToken(data.token);
    }
    return data;
  },

  getCurrentUser: async (signal?: AbortSignal) => {
    const res = await fetch(`${BACKEND_URL}/auth/me`, {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    if (res.status === 401) {
      setAccessToken(null);
    }
    return handleResponse(res, 'Failed to fetch user details');
  },

  logout: async () => {
    try {
      await fetch(`${BACKEND_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      }).catch(() => {});
    } finally {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');

        // Clear all accessible cookies
        document.cookie.split(';').forEach((cookie) => {
          const name = cookie.split('=')[0].trim();
          if (name) {
            document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
          }
        });
      }
    }
  },

  register: async (data: RegisterPayload) => {
    const res = await fetch(`${BACKEND_URL}/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Registration failed');
  },

  /** Fetches all available agent definitions that can be used as components */
  getNodes: async (options?: { designerOnly?: boolean }): Promise<{ agents: any[] }> => {
    const query = options?.designerOnly ? '?designer_only=true' : '';
    const res = await fetch(`${BACKEND_URL}/nodes${query}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    return res.json();
  },

  getNodesByName: async (name: string): Promise<any> => {
    const res = await fetch(`${BACKEND_URL}/nodes/${name}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    return res.json();
  },

  getNodesById: async (id: number): Promise<any> => {
    const res = await fetch(`${BACKEND_URL}/nodes/${id}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    return res.json();
  },

  getNodesForCategories: async (
    category_id: string,
    options?: { designerOnly?: boolean },
  ): Promise<{ nodes: CategoryItem[] }> => {
    const query = options?.designerOnly ? '?designer_only=true' : '';
    const res = await fetch(`${BACKEND_URL}/nodes/categories/${category_id}${query}`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return res.json();
  },

  /** Retrieves defined categories to organize workflows in the UI */
  getNodesCategories: async (): Promise<string[] | { categories: string[] }> => {
    const res = await fetch(`${BACKEND_URL}/categories`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return res.json();
  },

  getCategory: async (category_id: string): Promise<{ category: CategoryItem }> => {
    const res = await fetch(`${BACKEND_URL}/categories/${category_id}`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return res.json();
  },

  /** Triggers a workflow execution by sending a message to the backend */
  executeChat: async (message: string, agentId: string = 'default') => {
    const res = await fetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message, workflow_id: agentId }),
    });
    return res.json();
  },

  /** Fetches the full graph data (nodes/edges) for a specific agent ID */
  getAgentById: async (agentId: string = 'default', signal?: AbortSignal) => {
    const res = await fetch(`${BACKEND_URL}/workflows/${agentId}`, {
      headers: getHeaders(),
      credentials: 'include',
      method: 'GET',
      signal,
    });
    return handleResponse(res, 'Failed to fetch workflow definition');
  },

  /** Fetches observability execution trace details by trace ID */
  getTraceById: async (traceId: string, signal?: AbortSignal) => {
    const res = await fetch(`${BACKEND_URL}/api/observability/traces/${traceId}`, {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to fetch trace details');
  },

  /** Sends stop signal to a running workflow execution trace */
  stopTrace: async (traceId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/observability/traces/${traceId}/stop`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to stop workflow execution');
  },

  /** Replays a completed or failed execution trace using its original inputs */
  restartTrace: async (traceId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/observability/traces/${encodeURIComponent(traceId)}/restart`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to replay workflow execution');
  },

  /** Reads persisted properties for one node instance inside a workflow */
  getAgentNodeProperties: async (agentId: string, nodeId: string) => {
    const res = await fetch(`${BACKEND_URL}/workflows/${agentId}/nodes/${nodeId}/properties`, {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to load workflow node properties');
  },

  /** Writes persisted properties for one node instance inside a workflow */
  updateAgentNodeProperties: async (
    agentId: string,
    nodeId: string,
    properties: Record<string, any>,
  ) => {
    const res = await fetch(`${BACKEND_URL}/workflows/${agentId}/nodes/${nodeId}/properties`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(properties),
    });
    return handleResponse(res, 'Failed to update workflow node properties');
  },

  /** Lists all saved workflows stored in the database */
  getSavedAgents: async (customerId?: string | number) => {
    const url = new URL(`${BACKEND_URL}/workflows`);
    if (
      customerId !== undefined &&
      customerId !== null &&
      String(customerId) !== 'all' &&
      String(customerId) !== 'NaN' &&
      String(customerId) !== 'undefined' &&
      String(customerId) !== 'null' &&
      !Number.isNaN(customerId)
    ) {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
      method: 'GET',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  getAgentsByUser: async (userId: string) => {
    const res = await fetch(`${BACKEND_URL}/agents/user/${userId}`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return res.json();
  },

  // Save agent
  saveAgent: async (agent: AgentPayload) => {
    const res = await fetch(`${BACKEND_URL}/workflows`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(agent),
    });
    return res.json();
  },

  /* ==============================================================================
     BLOCK COMMENT: WORKFLOW INVOCATION SPEC FETCHER
     Reference: EPIC-WORKFLOW-ENDPOINT-001 / STORY-WF-INVOKE-SPEC
     Description:
       Fetches execution endpoint path (/run/workflows/{customer_id}/{workflow_id}),
       required headers, entry input_contract, and generated sample payload.
     ============================================================================== */
  getWorkflowInvocationSpec: async (workflowId: string) => {
    const res = await fetch(
      `${BACKEND_URL}/workflows/${encodeURIComponent(workflowId)}/invocation-spec`,
      {
        method: 'GET',
        headers: getHeaders(),
      },
    );
    return handleResponse(res, 'Failed to fetch workflow invocation spec');
  },

  /** Toggles the is_enabled status of a workflow */
  toggleWorkflowStatus: async (workflowId: string) => {
    const res = await fetch(`${BACKEND_URL}/workflows/${encodeURIComponent(workflowId)}/toggle`, {
      method: 'PATCH',
      headers: getHeaders({
        'Content-Type': 'application/json',
      }),
    });
    return handleResponse(res, 'Failed to toggle workflow status');
  },

  /** Deletes a workflow */
  deleteWorkflow: async (workflowId: string) => {
    const res = await fetch(`${BACKEND_URL}/workflows/${workflowId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete workflow');
    return true;
  },

  /** Exports a single workflow backup bundle */
  exportWorkflow: async (workflowId: string) => {
    const res = await fetch(`${BACKEND_URL}/workflows/${encodeURIComponent(workflowId)}/export`, {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to export workflow');
  },

  /** Exports multiple or all workflows in a single backup bundle */
  exportWorkflows: async (workflowIds?: string[]) => {
    const res = await fetch(`${BACKEND_URL}/workflows/export`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ workflow_ids: workflowIds && workflowIds.length > 0 ? workflowIds : null }),
    });
    return handleResponse(res, 'Failed to export workflows');
  },

  /** Exports a secret-scrubbed tenant bundle of all agents, linked tools, node configs, and optional workflows (#67) */
  exportAgentsBundle: async (customerId?: string | number | null, includeWorkflows: boolean = true) => {
    const url = new URL(`${BACKEND_URL}/studio/agents/export-bundle`);
    url.searchParams.set('include_workflows', String(includeWorkflows));
    if (
      customerId !== undefined &&
      customerId !== null &&
      String(customerId) !== '' &&
      String(customerId) !== 'all'
    ) {
      url.searchParams.set('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to export agents bundle');
  },

  /** Imports a tenant_agents_bundle JSON safely in copy mode (never overwrites existing records) (#67) */
  importAgentsBundle: async (payload: any, customerId?: string | number | null) => {
    const url = new URL(`${BACKEND_URL}/studio/agents/import-bundle`);
    if (
      customerId !== undefined &&
      customerId !== null &&
      String(customerId) !== '' &&
      String(customerId) !== 'all'
    ) {
      url.searchParams.set('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to import agents bundle');
  },

  /** Restores / imports workflows from a backup JSON (supports target customer_id for system_admin) */
  importWorkflows: async (payload: any, customerId?: string | number | null) => {
    const url = new URL(`${BACKEND_URL}/workflows/import`);
    if (
      customerId !== undefined &&
      customerId !== null &&
      String(customerId) !== '' &&
      String(customerId) !== 'all' &&
      String(customerId) !== 'null' &&
      String(customerId) !== 'undefined'
    ) {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to import workflows');
  },

  // =============================================================================
  // BLOCK COMMENT: DOMAIN-AGNOSTIC WORKFLOW EXECUTION CLIENT (EPIC-ARCH-001)
  // Allows frontend plants (legal, education, admin) to execute workflows via
  // the Gateway REST API and query trace observability results.
  // =============================================================================
  executeWorkflow: async (
    workflowIdOrSlug: string,
    inputData: any,
    options?: {
      executionMode?: 'sync' | 'async';
      traceId?: string;
      metadata?: Record<string, any>;
    },
  ) => {
    const payload = {
      input_data: inputData,
      execution_mode: options?.executionMode || 'sync',
      trace_id: options?.traceId,
      metadata: options?.metadata || {},
    };
    const res = await fetch(
      `${BACKEND_URL}/workflows/${encodeURIComponent(workflowIdOrSlug)}/execute`,
      {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, `Failed to execute workflow '${workflowIdOrSlug}'`);
  },

  getWorkflowTrace: async (traceId: string) => {
    const res = await fetch(`${BACKEND_URL}/workflows/traces/${encodeURIComponent(traceId)}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(res, `Failed to fetch trace '${traceId}'`);
  },

  /** Updates a node definition in the registry (catalog) */
  updateNode: async (node: any) => {
    const res = await fetch(`${BACKEND_URL}/nodes/${node.name}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(node),
    });
    return handleResponse(res, 'Failed to update node');
  },

  /** Updates a node definition in the registry (catalog) */
  createNode: async (node: any) => {
    const res = await fetch(`${BACKEND_URL}/nodes`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(node),
    });
    return handleResponse(res, 'Failed to create node');
  },

  /** Deletes a node definition from the registry */
  deleteNode: async (nodeName: string, force: boolean = false) => {
    const res = await fetch(`${BACKEND_URL}/nodes/${nodeName}?force=${force}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete node');
    return true;
  },

  /** Creates a new node category */
  createCategory: async (category: {
    label?: string;
    group?: string;
    icon?: string;
    color?: string;
    description?: string;
    [key: string]: any;
  }) => {
    const res = await fetch(`${BACKEND_URL}/categories`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(category),
    });
    return handleResponse(res, 'Failed to create category');
  },

  /** Updates an existing category */
  updateCategory: async (id: string, category: any) => {
    const res = await fetch(`${BACKEND_URL}/categories/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(category),
    });
    return res.json();
  },

  /** Deletes a category */
  deleteCategory: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/categories/${id}`, {
      method: 'DELETE',
      headers: getHeaders({
        'Content-Type': 'application/json',
      }),
    });
    return res.ok;
  },

  /** User Management */
  getUsers: async (customerId?: string, signal?: AbortSignal) => {
    const url = new URL(`${BACKEND_URL}/admin/users`);
    if (customerId !== undefined && customerId !== null && String(customerId) !== 'all') {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
      credentials: 'include',
      method: 'GET',
      signal,
    });
    const data = await handleResponse(res, 'Failed to fetch users');
    return Array.isArray(data) ? data : [];
  },

  createUser: async (user: any) => {
    const res = await fetch(`${BACKEND_URL}/admin/users`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(user),
    });
    return handleResponse(res, 'Failed to create user');
  },

  updateUserRole: async (
    userId: string,
    data: { name?: string; role?: string; role_id?: string; customer_id?: string | number | null },
  ) => {
    const res = await fetch(`${BACKEND_URL}/admin/users/${userId}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to update user role');
  },

  deleteUser: async (id: number) => {
    const res = await fetch(`${BACKEND_URL}/admin/users/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete user');
    return true;
  },

  getAuditLogs: async (params: { customerId?: string; action?: string; limit?: number } = {}) => {
    const url = new URL(`${BACKEND_URL}/admin/audit-logs/`);
    url.searchParams.append('limit', String(params.limit || 100));
    if (params.customerId && params.customerId !== 'all') {
      url.searchParams.append('customer_id', params.customerId);
    }
    if (params.action) {
      url.searchParams.append('action', params.action);
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to load audit logs');
  },

  getCustomers: async (signal?: AbortSignal) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers`, {
      headers: getHeaders(),
      credentials: 'include',
      method: 'GET',
      signal,
    });
    const data = await handleResponse(res, 'Failed to fetch customers');
    return Array.isArray(data) ? data : [];
  },

  getCustomer: async (id: string | number, signal?: AbortSignal) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/${id}`, {
      headers: getHeaders(),
      credentials: 'include',
      method: 'GET',
      signal,
    });
    return handleResponse(res, 'Failed to fetch customer details');
  },

  getCustomerSystemSettings: async (
    signal?: AbortSignal,
  ): Promise<{ environment: string; allow_bulk_tenant_delete: boolean }> => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/system-settings`, {
      headers: getHeaders(),
      credentials: 'include',
      method: 'GET',
      signal,
    });
    return handleResponse(res, 'Failed to fetch customer system settings');
  },

  getMcpPlatformSettings: async (signal?: AbortSignal): Promise<{
    mcp_observation_max_chars: number;
    mcp_description_max_chars: number;
    defaults: { mcp_observation_max_chars: number; mcp_description_max_chars: number };
    bounds: {
      mcp_observation_max_chars: { min: number; max: number };
      mcp_description_max_chars: { min: number; max: number };
    };
  }> => {
    const res = await fetch(`${BACKEND_URL}/admin/platform-settings/mcp`, {
      headers: getHeaders(),
      credentials: 'include',
      method: 'GET',
      signal,
    });
    return handleResponse(res, 'Failed to fetch MCP platform settings');
  },

  updateMcpPlatformSettings: async (payload: {
    mcp_observation_max_chars: number;
    mcp_description_max_chars: number;
  }): Promise<{
    status: string;
    mcp_observation_max_chars: number;
    mcp_description_max_chars: number;
  }> => {
    const res = await fetch(`${BACKEND_URL}/admin/platform-settings/mcp`, {
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to save MCP platform settings');
  },

  createCustomer: async (customer: any) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(customer),
    });
    return handleResponse(res, 'Failed to create customer');
  },

  updateCustomer: async (id: string, customer: any) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/${id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(customer),
    });
    return handleResponse(res, 'Failed to update customer');
  },

  deleteCustomer: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: getHeaders({
        'Content-Type': 'application/json',
      }),
    });
    return handleResponse(res, 'Failed to delete customer');
  },

  bulkDeleteCustomers: async (
    customerIds: string[],
  ): Promise<{
    deleted_ids: string[];
    skipped: { id: string; name?: string | null; reason: string }[];
  }> => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/bulk-delete`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ customer_ids: customerIds }),
    });
    return handleResponse(res, 'Failed to bulk delete customers');
  },

  createCustomerUser: async (customerId: string, user: any) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/${customerId}/users`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(user),
    });
    return res.json();
  },

  getCustomerNodesAdmin: async (customerId: string) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/${customerId}/nodes`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return res.json();
  },

  configureCustomerNodesAdmin: async (customerId: string, nodes: any[]) => {
    const res = await fetch(`${BACKEND_URL}/admin/customers/${customerId}/nodes`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ nodes }),
    });
    return res.json();
  },

  // Admin Trigger Management
  getTriggerInstances: async (): Promise<any[]> => {
    const res = await fetch(`${BACKEND_URL}/admin/triggers`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return res.json();
  },

  activateTrigger: async (nodeName: string, agentNodeId: string, workflowConfig: any) => {
    const res = await fetch(
      `${BACKEND_URL}/admin/triggers/${nodeName}/activate?agent_node_id=${agentNodeId}`,
      {
        method: 'POST',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(workflowConfig),
      },
    );
    return res.json();
  },

  deactivateTrigger: async (nodeName: string, agentNodeId: string) => {
    const res = await fetch(
      `${BACKEND_URL}/admin/triggers/${nodeName}/deactivate?agent_node_id=${agentNodeId}`,
      {
        method: 'POST',
        headers: getHeaders({
          'Content-Type': 'application/json',
        }),
      },
    );
    return res.json();
  },

  stopAllTriggers: async (nodeName: string) => {
    const res = await fetch(`${BACKEND_URL}/admin/triggers/${nodeName}/stop_all`, {
      method: 'POST',
      headers: getHeaders({
        'Content-Type': 'application/json',
      }),
    });
    return res.json();
  },

  updateTokensInDB: async (tokens: any) => {
    console.log('updateTokensInDB', tokens);
    const res = await fetch(`${BACKEND_URL}/webhooks/email/refresh-token`, {
      method: 'PUT',
      body: JSON.stringify(tokens),
      headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    const result = await res.json();
    console.log(result);
    return result;
  },

  setCredentials: async (tokens: any) => {
    console.log('Get Credentials', tokens);
    const res = await fetch(`${BACKEND_URL}/webhooks/email/refresh-token`, {
      method: 'PUT',
      body: JSON.stringify(tokens),
      headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    const result = await res.json();
    console.log(result);
    return result;
  },

  getProviders: async () => {
    const res = await fetch(`${BACKEND_URL}/admin/oauth/providers`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch OAuth providers');
  },

  createProvider: async (provider: any) => {
    const res = await fetch(`${BACKEND_URL}/admin/oauth/providers`, {
      method: 'POST',
      body: JSON.stringify(provider),
      headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    return handleResponse(res, 'Failed to create OAuth provider');
  },

  updateProvider: async (providerName: string, provider: any) => {
    const res = await fetch(
      `${BACKEND_URL}/admin/oauth/providers/${encodeURIComponent(providerName)}`,
      {
        method: 'PUT',
        body: JSON.stringify(provider),
        headers: getHeaders({ 'Content-Type': 'application/json' }),
      },
    );
    return handleResponse(res, 'Failed to update OAuth provider');
  },

  // Provider Presets API
  getProviderPresets: async () => {
    const res = await fetch(`${BACKEND_URL}/api/provider-presets`, {
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  getAdminProviderPresets: async () => {
    const res = await fetch(`${BACKEND_URL}/api/admin/provider-presets`, {
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  createProviderPreset: async (payload: any) => {
    const res = await fetch(`${BACKEND_URL}/api/admin/provider-presets`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create provider preset');
  },

  updateProviderPreset: async (id: string, payload: any) => {
    const res = await fetch(`${BACKEND_URL}/api/admin/provider-presets/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update provider preset');
  },

  deleteProviderPreset: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/api/admin/provider-presets/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete provider preset');
    return true;
  },

  // ==============================================================================
  // BLOCK COMMENT: TENANT API KEY CLIENT METHODS (EPIC-AUTH-001 / STORY-1.4)
  // ==============================================================================
  getApiKeys: async (customerId?: string) => {
    const url = new URL(`${BACKEND_URL}/admin/api-keys`);
    if (customerId && customerId !== 'all') {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  createApiKey: async (payload: {
    name: string;
    customer_id?: string;
    role_id?: string;
    scopes?: string[];
    allowed_workflow_ids?: string[];
    rate_limit_rpm?: number;
    expires_at?: string | null;
  }) => {
    const res = await fetch(`${BACKEND_URL}/admin/api-keys`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create API key');
  },

  updateApiKey: async (
    id: string,
    payload: {
      name?: string;
      role_id?: string;
      is_active?: boolean;
      scopes?: string[];
      allowed_workflow_ids?: string[];
      rate_limit_rpm?: number;
    },
  ) => {
    const res = await fetch(`${BACKEND_URL}/admin/api-keys/${id}`, {
      method: 'PATCH',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update API key');
  },

  deleteApiKey: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/admin/api-keys/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return res.ok;
  },

  seedProviderPresets: async () => {
    const res = await fetch(`${BACKEND_URL}/api/admin/provider-presets/seed`, {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to seed provider presets');
  },

  getCustomerNodeConfigs: async (customerId?: string | number) => {
    const url = customerId
      ? `${BACKEND_URL}/nodes/customer/config?customer_id=${customerId}`
      : `${BACKEND_URL}/nodes/customer/config`;
    const res = await fetch(url, {
      headers: getHeaders({
        'Content-Type': 'application/json',
      }),
    });
    return res.json();
  },

  configureCustomerNode: async (nodeName: string, config: any, customerId?: string | number) => {
    const url = customerId
      ? `${BACKEND_URL}/nodes/customer/config/${nodeName}?customer_id=${customerId}`
      : `${BACKEND_URL}/nodes/customer/config/${nodeName}`;
    const res = await fetch(url, {
      method: 'PUT',
      body: JSON.stringify(config),
      headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    return res.json();
  },

  /* ==============================================================================
     BLOCK COMMENT: TENANT ADMIN CLONE NODE API (EPIC-PROPS-CONTRACT-001 / STORY-PROPS-002)
     ============================================================================== */
  cloneCustomerNode: async (payload: {
    base_node_name: string;
    name: string;
    label: string;
    description?: string;
    properties?: Record<string, any>;
    user_properties?: Record<string, any>;
    system_properties?: Record<string, any>;
    input_contract?: any;
    output_contract?: any;
  }, customerId?: string | number) => {
    const url = customerId
      ? `${BACKEND_URL}/nodes/customer/clone?customer_id=${customerId}`
      : `${BACKEND_URL}/nodes/customer/clone`;
    const res = await fetch(url, {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    return handleResponse(res, 'Failed to clone node configuration');
  },

  /* BLOCK: Allow customer_id filter for knowledge bases */
  getKnowledgeBases: async (customerId?: string | number) => {
    const url = new URL(`${BACKEND_URL}/api/knowledge/bases`);
    if (customerId && customerId !== 'all') {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch knowledge bases');
  },
  /* END BLOCK */

  /* BLOCK: Domain Schemas API */
  getDomainSchemas: async () => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/domains`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch domain schemas');
  },

  getDomainSchema: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/domains/${id}`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch domain schema');
  },

  createDomainSchema: async (payload: {
    name: string;
    domain_key: string;
    description?: string;
    scope?: string;
    default_path?: string;
    icon?: string;
    theme_color?: string;
    status?: string;
    config?: any;
    fields?: Array<{
      key: string;
      label: string;
      description?: string;
      type?: string;
      weight: number;
      importance: string;
      required?: boolean;
    }>;
    system_prompt?: string;
    user_prompt?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/domains`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create domain schema');
  },

  updateDomainSchema: async (
    id: string,
    payload: {
      name?: string;
      domain_key?: string;
      description?: string;
      default_path?: string;
      icon?: string;
      theme_color?: string;
      status?: string;
      config?: any;
      fields?: Array<{
        key: string;
        label: string;
        description?: string;
        type?: string;
        weight: number;
        importance: string;
        required?: boolean;
      }>;
      system_prompt?: string;
      user_prompt?: string;
    },
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/domains/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update domain schema');
  },

  deleteDomainSchema: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/domains/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to delete domain schema');
  },
  /* END BLOCK */

  createKnowledgeBase: async (payload: {
    name: string;
    description?: string;
    domain_id?: string;
    scope?: 'SYSTEM' | 'TENANT';
    is_system?: boolean;
    settings?: any;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create knowledge base');
  },

  deleteKnowledgeBase: async (id: number | string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to delete knowledge base');
  },

  updateKnowledgeBase: async (
    id: number | string,
    payload: {
      name?: string;
      description?: string;
      domain_id?: string;
      status?: string;
      scope?: 'SYSTEM' | 'TENANT';
      is_system?: boolean;
      settings?: any;
    },
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update knowledge base');
  },

  updateDocument: async (
    kbId: number | string,
    docId: number | string,
    payload: { name?: string; metadata?: any; tags?: any[]; status?: string },
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/documents/${docId}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update document');
  },

  reprocessDocument: async (kbId: number | string, docId: number | string) => {
    const res = await fetch(
      `${BACKEND_URL}/api/knowledge/bases/${kbId}/documents/${docId}/reprocess`,
      {
        method: 'POST',
        headers: getHeaders(),
      },
    );
    return handleResponse(res, 'Failed to queue document for reprocessing');
  },

  getKnowledgeBaseDocuments: async (kbId: number | string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/documents`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch documents');
  },

  uploadDocument: async (
    kbId: string,
    file: File,
    metadata?: {
      description?: string;
      tags?: string;
      doc_type?: string;
      parser_strategy?: string;
      enable_dedup?: boolean;
    },
  ) => {
    const formData = new FormData();
    formData.append('file', file);
    if (metadata?.description) formData.append('description', metadata.description);
    if (metadata?.tags) formData.append('tags', metadata.tags);
    if (metadata?.doc_type) formData.append('doc_type', metadata.doc_type);
    if (metadata?.parser_strategy) formData.append('parser_strategy', metadata.parser_strategy);
    if (metadata?.enable_dedup !== undefined)
      formData.append('enable_dedup', String(metadata.enable_dedup));

    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/upload`, {
      method: 'POST',
      headers: getHeaders(), // Let browser set boundary for multipart/form-data
      body: formData,
    });
    return handleResponse(res, 'Failed to upload document');
  },

  deleteDocument: async (kbId: string, docId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/documents/${docId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to delete document');
  },

  getDocumentStatus: async (kbId: string, docId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/documents/${docId}`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch document status');
  },

  getDocumentViews: async (kbId: string | number, docId: string | number) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/documents/${docId}/views`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch document views');
  },

  updateDocumentViews: async (
    kbId: string | number,
    docId: string | number,
    payload: { normalized_text?: string; structured_json?: any },
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/bases/${kbId}/documents/${docId}/views`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update document views');
  },

  retrieveKnowledge: async (payload: {
    query: string;
    knowledge_base_ids: string[];
    profile_id?: string;
    top_k?: number;
    min_score?: number;
    enable_reranking?: boolean;
    rerank_model?: string;
    rerank_limit?: number;
    approach?: string;
    enable_rrf?: boolean;
    metadata?: Record<string, any>;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/retrieve`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to retrieve knowledge');
  },

  generateResponse: async (payload: {
    query: string;
    context: any;
    temperature?: number;
    max_generation_tokens?: number;
    system_prompt?: string;
    profile_id?: string;
    llm_profile_id?: string;
    llm_config?: any;
    llm_config_id?: number | string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/generate`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to generate response');
  },

  getDocumentTypes: async (): Promise<string[]> => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/document-types`, {
      headers: getHeaders(),
      method: 'GET',
    });
    return handleResponse(res, 'Failed to fetch document types');
  },

  updateDocumentTypes: async (types: string[]): Promise<string[]> => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/document-types`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(types),
    });
    return handleResponse(res, 'Failed to update document types');
  },

  getCompanySettings: async (customerId?: string | number) => {
    const url = new URL(`${BACKEND_URL}/api/admin/company/settings`);
    if (customerId) {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to fetch company settings');
  },

  updateCompanySettings: async (settings: any, customerId?: string | number) => {
    const url = new URL(`${BACKEND_URL}/api/admin/company/settings`);
    if (customerId) {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(settings),
    });
    return handleResponse(res, 'Failed to update company settings');
  },

  getLlmProfile: async (profileId: string | number) => {
    const res = await fetch(`${BACKEND_URL}/api/profiles/${profileId}`, {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to fetch LLM profile');
  },

  getLlmProfiles: async (customerId?: string | number) => {
    const url = new URL(`${BACKEND_URL}/api/profiles`);
    if (customerId && customerId !== 'all') {
      url.searchParams.append('customer_id', String(customerId));
    }
    const res = await fetch(url.toString(), {
      headers: getHeaders(),
    });
    if (!res.ok) {
      // Fallback to /api/llm-profiles
      const fallbackUrl = new URL(`${BACKEND_URL}/api/llm-profiles`);
      if (customerId && customerId !== 'all')
        fallbackUrl.searchParams.append('customer_id', String(customerId));
      const fbRes = await fetch(fallbackUrl.toString(), { headers: getHeaders() });
      return handleResponse(fbRes, 'Failed to fetch LLM profiles');
    }
    return res.json();
  },

  createLlmProfile: async (profile: any, customerId?: string) => {
    const url = new URL(`${BACKEND_URL}/api/profiles`);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(profile),
    });
    return handleResponse(res, 'Failed to create LLM profile');
  },

  updateLlmProfile: async (id: string, profile: any, customerId?: string) => {
    const url = new URL(`${BACKEND_URL}/api/profiles/${id}`);
    const res = await fetch(url.toString(), {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(profile),
    });
    return handleResponse(res, 'Failed to update LLM profile');
  },

  deleteLlmProfile: async (id: string, customerId?: string) => {
    const url = new URL(`${BACKEND_URL}/api/profiles/${id}`);

    const res = await fetch(url.toString(), {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (res.status === 204) return true;
    await handleResponse(res, 'Failed to delete LLM profile');
    return true;
  },

  activateLlmProfile: async (id: number | string, customerId?: string | number) => {
    const url = new URL(`${BACKEND_URL}/api/profiles/${id}/set-default`);
    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to activate LLM profile');
  },

  runPlaygroundTest: async (payload: any) => {
    const res = await fetch(`${BACKEND_URL}/api/v1/playground/test`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Playground test execution failed');
  },

  testLlmConnection: async (payload: any) => {
    const res = await fetch(`${BACKEND_URL}/api/admin/company/settings/test-connection`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Connection test failed');
  },

  testNode: async (payload: { node_name: string; config: any; data: any; context?: any }) => {
    const res = await fetch(`${BACKEND_URL}/nodes/test-node`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to execute node test');
  },

  getJsonSamples: async (schema: any) => {
    const res = await fetch(`${BACKEND_URL}/nodes/json-samples`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ schema }),
    });
    return handleResponse(res, 'Failed to generate JSON sample');
  },

  getConfiguredLLMProfiles: async () => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/configured-profiles`, {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  // BLOCK COMMENT: LEGAL & DOMAIN RESEARCH SEARCH API ENDPOINT
  // Routes to /api/knowledge/legal/search or /api/knowledge/search
  searchLegalCases: async (payload: {
    query: string;
    court_code?: string;
    courts?: string[];
    judge?: string;
    statute?: string;
    statutes?: string[];
    disposition?: string;
    outcome_tags?: string[];
    year_min?: number;
    year_max?: number;
    limit?: number;
    search_system_prompt?: string;
    search_user_prompt?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/search`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Legal search failed');
  },

  searchDomainKnowledge: async (payload: {
    query: string;
    domain?: string;
    knowledge_base_id?: string;
    filters?: Record<string, any>;
    concepts?: string[];
    approach?: string;
    weights?: Record<string, number>;
    include_summary?: boolean;
    page?: number;
    limit?: number;
    llm_profile_id?: string;
    profile_id?: string;
    search_system_prompt?: string;
    search_user_prompt?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/search`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Domain search failed');
  },

  getTaxonomySuggestions: async (
    query: string,
    category?: string,
    limit: number = 12,
  ): Promise<{
    suggestions: Array<{
      id: string;
      category: string;
      canonical_name: string;
      code?: string;
      usage_count: number;
      is_auto_discovered: boolean;
    }>;
    query: string;
  }> => {
    try {
      const params = new URLSearchParams({ q: query, limit: String(limit) });
      if (category) params.append('category', category);
      const res = await fetch(
        `${BACKEND_URL}/api/knowledge/taxonomy/suggest?${params.toString()}`,
        {
          headers: getHeaders(),
        },
      );
      if (!res.ok) return { suggestions: [], query };
      return res.json();
    } catch {
      return { suggestions: [], query };
    }
  },

  synthesizeDomainResearch: async (payload: {
    instruction: string;
    domain?: string;
    knowledge_base_id?: string;
    document_ids?: string[];
    case_cnrs?: string[];
    user_notes?: string;
    raw_context?: string;
    filing_type?: string;
    llm_profile_id?: string;
    drafting_system_prompt?: string;
    drafting_user_prompt?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/synthesize`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Research drafting failed');
  },

  getLegalFilterOptions: async () => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/filter-options`, {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) return null;
    return res.json();
  },

  getSavedQueries: async () => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/saved-queries`, {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) return { private_queries: [], public_queries: [] };
    return res.json();
  },

  saveQuery: async (payload: {
    title: string;
    query_text?: string;
    filters_json?: any;
    is_public: boolean;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/saved-queries`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to save query');
  },

  getLegalAuditLogs: async () => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/audit-logs`, {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  getCaseDetail: async (cnr: string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/case/${cnr}`, {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to fetch case detail');
  },

  ingestLegalDocument: async (payload: {
    title?: string;
    case_id?: string;
    document_text?: string;
    corpus_type?: string;
    metadata?: any;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/ingest`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Document ingestion failed');
  },

  triggerWebhookWorkflow: async (webhookPath: string, payload: any) => {
    const cleanPath = webhookPath.startsWith('/') ? webhookPath.slice(1) : webhookPath;
    const res = await fetch(`${BACKEND_URL}/webhooks/run/${cleanPath}`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Webhook workflow execution failed');
  },

  getCasePrecedents: async (caseId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/knowledge/legal/cases/${caseId}/precedents`, {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  /** Generic API request wrapper */
  request: async (path: string, options: RequestInit = {}) => {
    const url = path.startsWith('/') ? `${BACKEND_URL}${path}` : `${BACKEND_URL}/${path}`;
    const headers = getHeaders((options.headers as any) || { 'Content-Type': 'application/json' });
    const res = await fetch(url, { ...options, headers });
    if (res.status === 204) return null;
    return handleResponse(res, 'API request failed');
  },

  /** Roles & Permissions API */
  getRoles: async (customerId?: string, signal?: AbortSignal) => {
    const url = customerId
      ? `${BACKEND_URL}/roles?customer_id=${customerId}`
      : `${BACKEND_URL}/roles`;
    const res = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
      credentials: 'include',
      signal,
    });
    const data = await handleResponse(res, 'Failed to fetch roles');
    return Array.isArray(data) ? data : [];
  },

  getPermissionsRegistry: async () => {
    const res = await fetch(`${BACKEND_URL}/roles/permissions`, {
      method: 'GET',
      headers: getHeaders(),
    });
    if (!res.ok) return { permissions: [], grouped_by_module: {} };
    return res.json();
  },

  createRole: async (
    data: {
      role_name: string;
      role_type?: string;
      description?: string;
      permission_ids?: string[];
    },
    customerId?: string,
  ) => {
    const url = customerId
      ? `${BACKEND_URL}/roles?customer_id=${customerId}`
      : `${BACKEND_URL}/roles`;
    const res = await fetch(url, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to create role');
  },

  updateRole: async (
    roleId: string,
    data: { role_name?: string; description?: string; permission_ids?: string[] },
  ) => {
    const res = await fetch(`${BACKEND_URL}/roles/${roleId}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to update role');
  },

  deleteRole: async (roleId: string) => {
    const res = await fetch(`${BACKEND_URL}/roles/${roleId}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete role');
    return true;
  },

  // BLOCK COMMENT: CANONICAL MODULE SOT API CLIENT METHODS
  getModules: async (customerId?: string) => {
    const url = customerId
      ? `${BACKEND_URL}/roles/modules?customer_id=${encodeURIComponent(customerId)}`
      : `${BACKEND_URL}/roles/modules`;
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  createCustomModule: async (data: {
    id: string;
    customer_id?: string;
    module: string;
    submodule?: string;
    label: string;
    description?: string;
    route_patterns: string[];
    icon?: string;
    display_order?: number;
    actions?: Array<{
      action: string;
      is_route_guard?: boolean;
      api_path?: string;
      http_methods?: string[];
      label: string;
      description?: string;
    }>;
  }) => {
    const res = await fetch(`${BACKEND_URL}/roles/modules/custom`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to create custom module');
  },

  deleteCustomModule: async (moduleId: string) => {
    const res = await fetch(`${BACKEND_URL}/roles/modules/${encodeURIComponent(moduleId)}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete module');
    return true;
  },

  getRoutePermissions: async (customerId?: string) => {
    const url = customerId
      ? `${BACKEND_URL}/roles/route-permissions?customer_id=${encodeURIComponent(customerId)}`
      : `${BACKEND_URL}/roles/route-permissions`;
    const res = await fetch(url, {
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  createPermission: async (data: {
    id: string;
    module: string;
    submodule?: string;
    label: string;
    description?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/roles/permissions`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to create permission');
  },

  createModulePermissions: async (data: {
    module_name: string;
    submodule_name?: string;
    permissions: Array<{ id: string; submodule?: string; label: string; description?: string }>;
  }) => {
    const res = await fetch(`${BACKEND_URL}/roles/modules`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to register module permissions');
  },

  createRoutePermissionBinding: async (data: {
    pattern: string;
    permission_id: string;
    module?: string;
    submodule?: string;
    label?: string;
    description?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/roles/route-permissions`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to create route permission binding');
  },

  updateRoutePermissionBinding: async (
    id: string,
    data: {
      pattern: string;
      permission_id: string;
      module?: string;
      submodule?: string;
      label?: string;
      description?: string;
    },
  ) => {
    const res = await fetch(`${BACKEND_URL}/roles/route-permissions/${id}`, {
      method: 'PUT',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
    });
    return handleResponse(res, 'Failed to update route permission binding');
  },

  deleteRoutePermissionBinding: async (id: string) => {
    const res = await fetch(`${BACKEND_URL}/roles/route-permissions/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    await handleResponse(res, 'Failed to delete route permission binding');
    return true;
  },

  // BLOCK COMMENT: SYNC / RESEED DEFAULT ROUTE PERMISSIONS API METHOD
  syncDefaultRoutePermissions: async () => {
    const res = await fetch(`${BACKEND_URL}/roles/route-permissions/sync-defaults`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    return handleResponse(res, 'Failed to sync default route permissions');
  },

  // BLOCK COMMENT: REQUIREMENT 3 SYSTEM SQL BACKUP DUMP EXPORTER METHOD
  exportSqlBackup: async () => {
    const res = await fetch(`${BACKEND_URL}/api/admin/backup/export?download=true`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      await handleResponse(res, 'Failed to generate SQL data backup');
    }

    // Extract filename from header or generate default matching ekb_data_dd_mm_yyyy_sss.sql format
    const contentDisposition = res.headers.get('Content-Disposition');
    let filename = 'ekb_data_dump.sql';
    if (contentDisposition) {
      const match = contentDisposition.match(/filename="?([^";]+)"?/);
      if (match && match[1]) {
        filename = match[1];
      }
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    return filename;
  },

  getSqlBackupsHistory: async (): Promise<
    Array<{ filename: string; filepath: string; size_bytes: number; created_at: number }>
  > => {
    const res = await fetch(`${BACKEND_URL}/api/admin/backup/history`, {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to fetch SQL backup history');
  },

  downloadSqlBackupFile: async (filename: string) => {
    const res = await fetch(
      `${BACKEND_URL}/api/admin/backup/download/${encodeURIComponent(filename)}`,
      {
        headers: getHeaders(),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to download SQL backup file');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    return filename;
  },

  /* ==============================================================================
     BLOCK COMMENT: MULTILINGUAL VOICE LEGAL ASSISTANT APIS
     Epic: epic_system_tenant_common_knowledge_bases.md
     Story: STORY-SYSKB-04 (Multilingual Voice Conversational Knowledge Assistant)
     ============================================================================== */
  startAssistantSession: async (title?: string, language: string = 'en') => {
    const res = await fetch(`${BACKEND_URL}/api/chat/assistant/session`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title: title || 'Legal Assistant Session', language }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to initialize assistant session');
    }
    return res.json();
  },

  sendAssistantMessage: async (
    sessionId: string,
    message: string,
    language?: string,
    audioUsed: boolean = false,
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/chat/assistant/message`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        session_id: sessionId,
        message,
        language: language || null,
        audio_used: audioUsed,
      }),
    });
    return handleResponse(res, 'Failed to send message to assistant');
  },

  sendInactivityEvent: async (
    sessionId: string,
    eventType: 'ping' | 'bye',
    language: string = 'en',
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/chat/assistant/inactivity-event`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ session_id: sessionId, event_type: eventType, language }),
    });
    return handleResponse(res, 'Failed to post inactivity event');
  },

  getAssistantHistory: async (limit: number = 10, sessionId?: string) => {
    const query = new URLSearchParams({ limit: String(limit) });
    if (sessionId) query.set('session_id', sessionId);
    const res = await fetch(`${BACKEND_URL}/api/chat/assistant/history?${query.toString()}`, {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to fetch assistant conversation history');
  },

  /* ==============================================================================
     BLOCK COMMENT: LEGAL INTELLIGENCE & MATTER INTAKE API (EPIC 3.3)
     Integrates with /api/v1/legal backend endpoints for matter analysis,
     provenance tracking, 1-click case conversion, and draft scaffolding.
     ============================================================================== */
  legalIntake: async (payload: {
    input_mode: string;
    raw_text?: string;
    instructions?: string;
    file_name?: string;
  }) => {
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/analysis/intake`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to process matter intake');
  },

  legalUploadIntake: async (formData: FormData) => {
    const headers = getHeaders();
    // Do not set Content-Type header manually for multipart FormData
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/analysis/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return handleResponse(res, 'Failed to process document upload intake');
  },

  getLegalAnalysis: async (analysisId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/analysis/${analysisId}`, {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to fetch analysis details');
  },

  overrideLegalFields: async (
    analysisId: string,
    overrides: Array<{ field_name: string; value: string }>,
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/analysis/${analysisId}/fields`, {
      method: 'PATCH',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ overrides }),
    });
    return handleResponse(res, 'Failed to update field overrides');
  },

  convertAnalysisToCase: async (analysisId: string, payload: any) => {
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/analysis/${analysisId}/convert-case`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to convert analysis to case');
  },

  generateLegalDraftScaffold: async (
    analysisId: string,
    payload: { draft_type?: string; user_instructions?: string },
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/analysis/${analysisId}/draft`, {
      method: 'POST',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to scaffold legal draft');
  },

  listLegalCases: async () => {
    const res = await fetch(`${BACKEND_URL}/api/v1/legal/cases`, {
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to list tenant cases');
  },

  /* ==============================================================================
     BLOCK COMMENT: UNIFIED STUDIO CONTROL PANEL API (STORY-AGENT-001)
     All read methods forward AbortSignal and route through handleResponse.
     ============================================================================== */
  getStudioOverview: async (
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<StudioOverviewResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/overview`);
    if (customerId && customerId !== 'all') {
      url.searchParams.set('customer_id', customerId);
    }
    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Studio overview');
  },

  getStudioAssets: async (
    params: {
      assetType?: 'all' | 'agent' | 'workflow';
      scope?: 'all' | 'mine';
      status?: 'all' | 'enabled' | 'disabled';
      modelProfileId?: string | null;
      q?: string;
      customerId?: string | null;
      limit?: number;
      offset?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<StudioAssetListResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/assets`);
    if (params.assetType) url.searchParams.set('asset_type', params.assetType);
    if (params.scope) url.searchParams.set('scope', params.scope);
    if (params.status) url.searchParams.set('status', params.status);
    if (params.modelProfileId && params.modelProfileId !== 'all') {
      url.searchParams.set('model_profile_id', params.modelProfileId);
    }
    if (params.q?.trim()) url.searchParams.set('q', params.q.trim());
    if (params.customerId && params.customerId !== 'all') {
      url.searchParams.set('customer_id', params.customerId);
    }
    if (params.limit !== undefined) url.searchParams.set('limit', String(params.limit));
    if (params.offset !== undefined) url.searchParams.set('offset', String(params.offset));

    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Studio assets');
  },

  getStudioAssetProfile: async (
    workflowId: string,
    options: { minutes?: number; limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<StudioAssetProfileResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/assets/${encodeURIComponent(workflowId)}/profile`);
    if (options.minutes !== undefined) url.searchParams.set('minutes', String(options.minutes));
    if (options.limit !== undefined) url.searchParams.set('limit', String(options.limit));
    if (options.offset !== undefined) url.searchParams.set('offset', String(options.offset));

    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load asset profile');
  },

  getStudioTools: async (
    params: {
      tab?: 'all' | 'base' | 'configured' | 'mcp';
      taxonomy?: 'all' | 'triggers' | 'models' | 'tools' | 'agents';
      q?: string;
      customerId?: string | null;
      limit?: number;
      offset?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<StudioToolsCatalogResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/tools`);
    if (params.tab) url.searchParams.set('tab', params.tab);
    if (params.taxonomy) url.searchParams.set('taxonomy', params.taxonomy);
    if (params.q?.trim()) url.searchParams.set('q', params.q.trim());
    if (params.customerId && params.customerId !== 'all') {
      url.searchParams.set('customer_id', params.customerId);
    }
    if (params.limit !== undefined) url.searchParams.set('limit', String(params.limit));
    if (params.offset !== undefined) url.searchParams.set('offset', String(params.offset));

    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Tools & MCP catalog');
  },

  getStudioRuns: async (
    params: {
      minutes?: number;
      workflowId?: string | null;
      assetType?: 'all' | 'agent' | 'workflow';
      status?: 'all' | 'completed' | 'failed' | 'running';
      scope?: 'all' | 'mine';
      customerId?: string | null;
      limit?: number;
      offset?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<StudioRunsListResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/runs`);
    if (params.minutes !== undefined) url.searchParams.set('minutes', String(params.minutes));
    if (params.workflowId && params.workflowId !== 'all') {
      url.searchParams.set('workflow_id', params.workflowId);
    }
    if (params.assetType) url.searchParams.set('asset_type', params.assetType);
    if (params.status) url.searchParams.set('status', params.status);
    if (params.scope) url.searchParams.set('scope', params.scope);
    if (params.customerId && params.customerId !== 'all') {
      url.searchParams.set('customer_id', params.customerId);
    }
    if (params.limit !== undefined) url.searchParams.set('limit', String(params.limit));
    if (params.offset !== undefined) url.searchParams.set('offset', String(params.offset));

    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Studio runs');
  },

  searchStudio: async (
    q: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<StudioSearchResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/search`);
    url.searchParams.set('q', q);
    if (customerId && customerId !== 'all') {
      url.searchParams.set('customer_id', customerId);
    }
    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to search Studio catalog');
  },

  pinStudioAsset: async (workflowId: string): Promise<PinAssetResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/pins`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ workflow_id: workflowId }),
    });
    return handleResponse(res, 'Failed to pin asset');
  },

  unpinStudioAsset: async (workflowId: string): Promise<PinAssetResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/pins/${encodeURIComponent(workflowId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to unpin asset');
  },

  duplicateWorkflow: async (workflowId: string): Promise<DuplicateWorkflowResponse> => {
    const res = await fetch(`${BACKEND_URL}/workflows/${encodeURIComponent(workflowId)}/duplicate`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to duplicate workflow');
  },

  /* ============================================================================
     STORY-AGENT-002: Single-Purpose Configured Tools & Anthropic MCP APIs
     ============================================================================ */
  getBaseToolBlueprint: async (
    baseNodeName: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<BaseToolBlueprintResponse> => {
    const url = new URL(
      `${BACKEND_URL}/api/studio/tools/base/${encodeURIComponent(baseNodeName)}/blueprint`,
    );
    if (customerId && customerId !== 'all') {
      url.searchParams.set('customer_id', customerId);
    }
    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Base Tool blueprint');
  },

  getConfiguredToolDetail: async (
    toolId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<ConfiguredToolDetailResponse> => {
    const url = new URL(`${BACKEND_URL}/api/studio/tools/configured/${encodeURIComponent(toolId)}`);
    if (customerId && customerId !== 'all') {
      url.searchParams.set('customer_id', customerId);
    }
    const res = await fetch(url.toString(), {
      method: 'GET',
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Configured Tool details');
  },

  createConfiguredTool: async (
    payload: CreateConfiguredToolPayload,
  ): Promise<ConfiguredToolDetailResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/tools/configured`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create Configured Tool');
  },

  updateConfiguredTool: async (
    toolId: string,
    payload: UpdateConfiguredToolPayload,
  ): Promise<ConfiguredToolDetailResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/tools/configured/${encodeURIComponent(toolId)}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update Configured Tool');
  },

  toggleConfiguredToolMcp: async (
    toolId: string,
    isMcpExposed: boolean,
    customerId?: string | null,
  ): Promise<ConfiguredToolDetailResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/tools/configured/${encodeURIComponent(toolId)}/mcp`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          is_mcp_exposed: isMcpExposed,
          ...(customerId && customerId !== 'all' ? { customer_id: customerId } : {}),
        }),
      },
    );
    return handleResponse(res, 'Failed to update MCP Registry exposure');
  },

  cloneConfiguredTool: async (
    toolId: string,
    payload: { name?: string; tool_slug?: string; customer_id?: string | null } = {},
  ): Promise<ConfiguredToolDetailResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/tools/configured/${encodeURIComponent(toolId)}/clone`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to clone Configured Tool');
  },

  deleteConfiguredTool: async (toolId: string): Promise<DeleteConfiguredToolResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/tools/configured/${encodeURIComponent(toolId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getHeaders(),
      },
    );
    return handleResponse(res, 'Failed to delete Configured Tool');
  },

  testConfiguredTool: async (
    payload: TestConfiguredToolPayload,
  ): Promise<TestConfiguredToolResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/tools/configured/test`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to test Configured Tool');
  },

  /* ============================================================================
     EPIC-RESOURCE-001 (Phase A): Tier-1 Tenant Resources & Tier-2 Versioned Tools
     ============================================================================ */

  listStudioResources: async (
    params: { customerId?: string; resourceMode?: string; categoryId?: string; baseNodeName?: string; q?: string; limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<TenantResourceListResponse> => {
    const qs = new URLSearchParams();
    if (params.customerId) qs.set('customer_id', params.customerId);
    if (params.resourceMode) qs.set('resource_mode', params.resourceMode);
    if (params.categoryId) qs.set('category_id', params.categoryId);
    if (params.baseNodeName) qs.set('base_node_name', params.baseNodeName);
    if (params.q) qs.set('q', params.q);
    if (params.limit != null) qs.set('limit', String(params.limit));
    if (params.offset != null) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${BACKEND_URL}/api/studio/node-configs${query}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Node Configs');
  },

  getStudioResource: async (
    resourceId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<TenantResourceDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/node-configs/${encodeURIComponent(resourceId)}${query}`,
      { credentials: 'include', headers: getHeaders(), signal },
    );
    return handleResponse(res, 'Failed to load Node Config');
  },

  createStudioResource: async (
    payload: CreateTenantResourcePayload,
  ): Promise<TenantResourceDetailResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/node-configs`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create Node Config');
  },

  updateStudioResource: async (
    resourceId: string,
    payload: UpdateTenantResourcePayload,
    customerId?: string,
  ): Promise<TenantResourceDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/node-configs/${encodeURIComponent(resourceId)}${query}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update Node Config');
  },

  deleteStudioResource: async (
    resourceId: string,
    force = false,
    customerId?: string,
  ): Promise<{ id: string; deleted: boolean }> => {
    const qs = new URLSearchParams();
    if (force) qs.set('force', 'true');
    if (customerId) qs.set('customer_id', customerId);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/node-configs/${encodeURIComponent(resourceId)}${query}`,
      { method: 'DELETE', credentials: 'include', headers: getHeaders() },
    );
    return handleResponse(res, 'Failed to delete Node Config');
  },

  /* Anthropic/MCP Read-Only Context Resources (/api/studio/resources) */
  listContextResources: async (
    params: { customerId?: string; sourceType?: string; categoryId?: string; mcpOnly?: boolean; q?: string; limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<ContextResourceListResponse> => {
    const qs = new URLSearchParams();
    if (params.customerId) qs.set('customer_id', params.customerId);
    if (params.sourceType && params.sourceType !== 'all') qs.set('source_type', params.sourceType);
    if (params.categoryId) qs.set('category_id', params.categoryId);
    if (params.mcpOnly) qs.set('mcp_only', 'true');
    if (params.q) qs.set('q', params.q);
    if (params.limit != null) qs.set('limit', String(params.limit));
    if (params.offset != null) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${BACKEND_URL}/api/studio/resources${query}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Resources');
  },

  getContextResource: async (
    resourceId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<ContextResourceDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/resources/${encodeURIComponent(resourceId)}${query}`,
      { credentials: 'include', headers: getHeaders(), signal },
    );
    return handleResponse(res, 'Failed to load Resource');
  },

  createContextResource: async (
    payload: CreateContextResourcePayload,
  ): Promise<ContextResourceDetailResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/resources`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create Resource');
  },

  updateContextResource: async (
    resourceId: string,
    payload: UpdateContextResourcePayload,
    customerId?: string,
  ): Promise<ContextResourceDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/resources/${encodeURIComponent(resourceId)}${query}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update Resource');
  },

  deleteContextResource: async (
    resourceId: string,
    customerId?: string,
  ): Promise<{ id: string; deleted: boolean }> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/resources/${encodeURIComponent(resourceId)}${query}`,
      { method: 'DELETE', credentials: 'include', headers: getHeaders() },
    );
    return handleResponse(res, 'Failed to delete Resource');
  },

  /* EPIC-MCP-001 / STORY-MCP-002 (Issue #11): External MCP Server Registry */
  listMcpServers: async (
    params: { scope?: 'all' | 'generic' | 'tenant'; customerId?: string } = {},
    signal?: AbortSignal,
  ): Promise<McpServerListResponse> => {
    const sp = new URLSearchParams();
    if (params.scope) sp.set('scope', params.scope);
    if (params.customerId && params.customerId !== 'all') sp.set('customer_id', params.customerId);
    const qs = sp.toString();
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-servers${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load MCP servers');
  },

  createMcpServer: async (payload: CreateMcpServerPayload): Promise<McpServerSummary> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-servers`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create MCP server');
  },

  updateMcpServer: async (
    serverId: string,
    payload: UpdateMcpServerPayload,
  ): Promise<McpServerSummary> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update MCP server');
  },

  toggleMcpServer: async (
    serverId: string,
    payload: ToggleMcpServerPayload,
  ): Promise<McpServerSummary> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/toggle`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to toggle MCP server');
  },

  upsertMcpServerOverride: async (
    serverId: string,
    payload: McpTenantOverridePayload,
  ): Promise<McpServerSummary> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/override`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update tenant override');
  },

  deleteMcpServer: async (serverId: string): Promise<{ id: string; deleted: boolean }> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to delete MCP server');
  },

  /* EPIC-MCP-HOSTED-001: Hosted MCP Server Tool Bindings */
  listMcpServerBindings: async (serverId: string, signal?: AbortSignal) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/bindings`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load hosted MCP tool bindings');
  },

  createMcpServerBinding: async (
    serverId: string,
    payload: {
      target_type?: 'TIER2_TOOL' | 'WORKFLOW' | 'RESOURCE';
      target_id: string;
      tool_name_override?: string | null;
      required_scopes?: string[];
      is_enabled?: boolean;
    },
  ) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/bindings`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to attach tool to hosted MCP server');
  },

  updateMcpServerBinding: async (
    serverId: string,
    bindingId: string,
    payload: {
      tool_name_override?: string | null;
      required_scopes?: string[];
      is_enabled?: boolean;
    },
  ) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/bindings/${encodeURIComponent(bindingId)}`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update tool binding');
  },

  deleteMcpServerBinding: async (serverId: string, bindingId: string) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/bindings/${encodeURIComponent(bindingId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getHeaders(),
      },
    );
    return handleResponse(res, 'Failed to detach tool from hosted MCP server');
  },

  /* STORY-MCP-007 (Issue #16) / Issue #84: DB-backed OAuth presets & tenant-scoped named OAuth 2.0 apps */
  listMcpOAuthPresets: async (includeDisabled = false, signal?: AbortSignal) => {
    const sp = new URLSearchParams();
    if (includeDisabled) sp.set('include_disabled', 'true');
    const qs = sp.toString();
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps/presets${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load OAuth presets');
  },

  createMcpOAuthPreset: async (payload: import('./types/studio').CreateMcpOAuthPresetPayload) => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps/presets`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create OAuth preset');
  },

  updateMcpOAuthPreset: async (
    key: string,
    payload: import('./types/studio').UpdateMcpOAuthPresetPayload,
  ) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-oauth-apps/presets/${encodeURIComponent(key)}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update OAuth preset');
  },

  deleteMcpOAuthPreset: async (key: string) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-oauth-apps/presets/${encodeURIComponent(key)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getHeaders(),
      },
    );
    return handleResponse(res, 'Failed to delete OAuth preset');
  },

  seedMcpOAuthPresets: async () => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps/presets/seed`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to restore default OAuth presets');
  },

  testMcpOAuthAppConfig: async (payload: {
    auth_url: string;
    token_url: string;
    issuer?: string | null;
    jwks_url?: string | null;
    introspection_url?: string | null;
    provider_preset?: string;
  }): Promise<{
    ok: boolean;
    message: string;
    discovery_url?: string | null;
    discovered_issuer?: string | null;
    discovered_jwks_url?: string | null;
    scopes_supported: string[];
  }> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps/test`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to test OAuth configuration');
  },

  listMcpOAuthApps: async (customerId?: string, signal?: AbortSignal) => {
    const sp = new URLSearchParams();
    if (customerId) sp.set('customer_id', customerId);
    const qs = sp.toString();
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load OAuth apps');
  },

  createMcpOAuthApp: async (payload: import('./types/studio').CreateMcpOAuthAppPayload) => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create OAuth app');
  },

  updateMcpOAuthApp: async (
    appId: string,
    payload: import('./types/studio').UpdateMcpOAuthAppPayload,
  ) => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps/${encodeURIComponent(appId)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to update OAuth app');
  },

  deleteMcpOAuthApp: async (appId: string) => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-oauth-apps/${encodeURIComponent(appId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: getHeaders(),
    });
    return handleResponse(res, 'Failed to delete OAuth app');
  },

  authorizeMcpServerOAuth: async (
    serverId: string,
    payload: { customer_id?: string | null; oauth_app_id?: string | null; reason?: string | null } = {},
  ): Promise<{ authorize_url: string; redirect_uri: string; state_ttl_seconds: number }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/oauth/authorize`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to start OAuth authorization');
  },

  disconnectMcpServerOAuth: async (
    serverId: string,
    payload: { customer_id?: string | null; reason?: string | null } = {},
  ) => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/oauth/disconnect`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to disconnect OAuth');
  },

  /* STORY-MCP-003 (Issue #12): Discovery, Sync, Schedule & Tool Testing */
  testMcpServer: async (
    serverId: string,
    customerId?: string,
  ): Promise<TestMcpConnectionResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/test`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ customer_id: customerId || undefined }),
      },
    );
    return handleResponse(res, 'MCP connection test failed');
  },

  syncMcpServer: async (
    serverId: string,
    customerId?: string,
  ): Promise<SyncMcpServerResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/sync`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ customer_id: customerId || undefined }),
      },
    );
    return handleResponse(res, 'MCP sync failed');
  },

  updateMcpSchedule: async (
    serverId: string,
    payload: UpdateMcpSchedulePayload,
  ): Promise<{ server_id: string; auto_sync_enabled: boolean; auto_sync_interval_hours: number; next_sync_at?: string | null }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/schedule`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update auto-sync schedule');
  },

  listMcpServerTools: async (
    serverId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<McpServerToolListResponse> => {
    const sp = new URLSearchParams();
    if (customerId && customerId !== 'all') sp.set('customer_id', customerId);
    const qs = sp.toString();
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tools${qs ? `?${qs}` : ''}`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load discovered MCP tools');
  },

  toggleMcpServerTool: async (
    serverId: string,
    toolId: string,
    payload: ToggleMcpToolPayload,
  ): Promise<McpServerToolSummary> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tools/${encodeURIComponent(toolId)}`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update MCP tool toggle');
  },

  bulkToggleMcpServerTools: async (
    serverId: string,
    payload: BulkToggleMcpToolsPayload,
  ): Promise<BulkToggleMcpToolsResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tools/bulk-toggle`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to bulk update MCP tools');
  },

  deleteStaleMcpTool: async (
    serverId: string,
    toolId: string,
  ): Promise<{ id: string; deleted: boolean }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tools/${encodeURIComponent(toolId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: getHeaders(),
      },
    );
    return handleResponse(res, 'Failed to remove stale MCP tool');
  },

  testMcpServerTool: async (
    serverId: string,
    toolId: string,
    payload: TestMcpToolPayload,
  ): Promise<TestMcpToolResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tools/${encodeURIComponent(toolId)}/test`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'MCP tool test call failed');
  },

  listMcpServerResources: async (
    serverId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<McpServerResourceListResponse> => {
    const sp = new URLSearchParams();
    if (customerId && customerId !== 'all') sp.set('customer_id', customerId);
    const qs = sp.toString();
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/resources${qs ? `?${qs}` : ''}`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load discovered MCP resources');
  },

  /* STORY-MCP-004 (Issue #13): Picker API for Agent-Enabled External MCP Tools */
  listAvailableMcpTools: async (
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<AvailableMcpToolsResponse> => {
    const sp = new URLSearchParams();
    if (customerId && customerId !== 'all') sp.set('customer_id', customerId);
    const qs = sp.toString();
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-tools/available${qs ? `?${qs}` : ''}`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load available MCP tools');
  },

  listMcpServerTenants: async (
    serverId: string,
    signal?: AbortSignal,
  ): Promise<McpServerTenantAssignmentsResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tenants`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load tenant assignments');
  },

  bulkAssignMcpServerTenants: async (
    serverId: string,
    payload: BulkAssignMcpTenantsPayload,
  ): Promise<BulkAssignMcpTenantsResponse> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/${encodeURIComponent(serverId)}/tenants`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update tenant assignments');
  },

  getMcpConnectionDetails: async (
    customerId?: string | null,
    signal?: AbortSignal,
  ): Promise<{
    endpoint_url: string;
    endpoint_path: string;
    transport: string;
    method: string;
    protocol_version: string;
    server_info: { name: string; version: string };
    tenant_id: string | null;
    auth: {
      type: string;
      header: string;
      api_key_note: string;
      permission_required: string;
    };
    tools_count: number;
    tools: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }>;
    resources_count: number;
    resources: Array<{ uri: string; name?: string; description?: string; mimeType?: string }>;
    snippets: {
      mcp_json: string;
      curl_tools_list: string;
    };
  }> => {
    const sp = new URLSearchParams();
    if (customerId && customerId !== 'all') sp.set('customer_id', customerId);
    const qs = sp.toString();
    const res = await fetch(`${BACKEND_URL}/api/mcp/details${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load MCP connection details');
  },

  getMcpRuntimeLimits: async (
    customerId?: string | null,
    signal?: AbortSignal,
  ): Promise<import('@/lib/types/studio').McpRuntimeLimitsResponse> => {
    const sp = new URLSearchParams();
    if (customerId && customerId !== 'all') sp.set('customer_id', customerId);
    const qs = sp.toString();
    const res = await fetch(
      `${BACKEND_URL}/api/studio/mcp-servers/runtime-limits${qs ? `?${qs}` : ''}`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load MCP runtime limits');
  },

  updateMcpRuntimeLimits: async (payload: {
    scope: 'platform' | 'tenant';
    customer_id?: string | null;
    observation_max_chars?: number | null;
    observation_ceiling_chars?: number;
    description_max_chars?: number | null;
  }): Promise<{
    status: string;
    customer_id: string | null;
    observation: import('@/lib/types/studio').McpRuntimeLimitObservation;
    description: import('@/lib/types/studio').McpRuntimeLimitDescription;
  }> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/mcp-servers/runtime-limits`, {
      method: 'PUT',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to save MCP runtime limits');
  },

  listResourceKnowledgeBases: async (
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<KnowledgeBaseOptionListResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`${BACKEND_URL}/api/studio/resources/knowledge-bases${query}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Knowledge Bases');
  },

  listStudioV2Tools: async (
    params: { customerId?: string; parentResourceId?: string; categoryId?: string; baseNodeName?: string; lifecycleStatus?: string; q?: string; limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<TenantToolListResponse> => {
    const qs = new URLSearchParams();
    if (params.customerId) qs.set('customer_id', params.customerId);
    if (params.parentResourceId) qs.set('parent_resource_id', params.parentResourceId);
    if (params.categoryId) qs.set('category_id', params.categoryId);
    if (params.baseNodeName) qs.set('base_node_name', params.baseNodeName);
    if (params.lifecycleStatus) qs.set('lifecycle_status', params.lifecycleStatus);
    if (params.q) qs.set('q', params.q);
    if (params.limit != null) qs.set('limit', String(params.limit));
    if (params.offset != null) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${BACKEND_URL}/api/studio/v2/tools${query}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Tools');
  },

  getStudioV2Tool: async (
    toolId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<TenantToolDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/v2/tools/${encodeURIComponent(toolId)}${query}`,
      { credentials: 'include', headers: getHeaders(), signal },
    );
    return handleResponse(res, 'Failed to load Tool details');
  },

  createStudioV2Tool: async (
    payload: CreateV2ToolPayload,
    customerId?: string,
  ): Promise<TenantToolDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`${BACKEND_URL}/api/studio/v2/tools${query}`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create Tool');
  },

  updateStudioV2Tool: async (
    toolId: string,
    payload: UpdateV2ToolPayload,
    customerId?: string,
  ): Promise<TenantToolDetailResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/v2/tools/${encodeURIComponent(toolId)}${query}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update Tool');
  },

  deleteStudioV2Tool: async (
    toolId: string,
    customerId?: string,
  ): Promise<{ id: string; deleted: boolean }> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/v2/tools/${encodeURIComponent(toolId)}${query}`,
      { method: 'DELETE', credentials: 'include', headers: getHeaders() },
    );
    return handleResponse(res, 'Failed to delete Tool');
  },

  executeStudioV2Tool: async (
    toolId: string,
    runtimeInputs: Record<string, any>,
    customerId?: string,
    versionNumber?: number,
  ): Promise<{
    tool_id: string;
    tool_slug: string;
    version_number: number;
    base_node_name: string;
    status: string;
    output?: any;
    error?: string | null;
    latency_ms: number;
    pending_action_id?: string | null;
    pending_action_short_code?: string | null;
    sla_seconds?: number | null;
  }> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/v2/tools/${encodeURIComponent(toolId)}/execute${query}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          runtime_inputs: runtimeInputs,
          ...(versionNumber !== undefined ? { version_number: versionNumber } : {}),
        }),
      },
    );
    return handleResponse(res, 'Failed to execute Tool');
  },

  /* ============================================================================
     End-User Workspace (`/home`): Least-Privilege Agent List, Invoke & Per-User OAuth
     ============================================================================ */

  getMyStudioAgents: async (
    hours = 24,
    signal?: AbortSignal,
  ): Promise<{
    items: Array<{
      id: string;
      name: string;
      description?: string | null;
      tags: string[];
      oauth_requirements: Array<{
        server_id: string;
        server_name: string;
        server_slug: string;
        status: 'connected' | 'needs_reauth' | 'disconnected';
        connected_email?: string | null;
        last_error?: string | null;
      }>;
      ready: boolean;
      run_count: number;
      last_run_status?: string | null;
      last_run_at?: string | null;
      recent_runs: Array<{
        id: string;
        status: string;
        latency_ms: number;
        error_code?: string | null;
        error_message?: string | null;
        started_at: string;
      }>;
    }>;
    total: number;
    hours: number;
  }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/me/agents?hours=${encodeURIComponent(String(hours))}`,
      {
        credentials: 'include',
        headers: getHeaders(),
        signal,
      },
    );
    return handleResponse(res, 'Failed to load available agents');
  },

  invokeStudioAgent: async (
    agentId: string,
    payload: { message: string; session_id?: string; context?: Record<string, any> },
  ): Promise<{
    session_id?: string | null;
    status: string;
    final_answer?: string | null;
    latency_ms?: number | null;
    steps?: Array<any>;
  }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/me/agents/${encodeURIComponent(agentId)}/invoke`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to run agent');
  },

  authorizeMyMcpServerOAuth: async (
    serverId: string,
  ): Promise<{ authorize_url: string; redirect_uri: string; state_ttl_seconds: number }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/me/mcp-servers/${encodeURIComponent(serverId)}/oauth/authorize`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      },
    );
    return handleResponse(res, 'Failed to start OAuth authorization');
  },

  disconnectMyMcpServerOAuth: async (
    serverId: string,
  ): Promise<{
    server_id: string;
    customer_id: string;
    status: 'connected' | 'needs_reauth' | 'disconnected';
    revoked_upstream: boolean;
  }> => {
    const res = await fetch(
      `${BACKEND_URL}/api/studio/me/mcp-servers/${encodeURIComponent(serverId)}/oauth/disconnect`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      },
    );
    return handleResponse(res, 'Failed to disconnect account');
  },

  /* ============================================================================
     EPIC-RESOURCE-001 (Phase B): Dedicated No-Graph Agent Builder APIs
     ============================================================================ */

  createStudioAgent: async (payload: CreateAgentPayload): Promise<AgentConfigResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/agents`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to create Agent');
  },

  getStudioAgent: async (
    agentId: string,
    customerId?: string,
    signal?: AbortSignal,
  ): Promise<AgentConfigResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/agents/${encodeURIComponent(agentId)}${query}`,
      { credentials: 'include', headers: getHeaders(), signal },
    );
    return handleResponse(res, 'Failed to load Agent configuration');
  },

  updateStudioAgent: async (
    agentId: string,
    payload: UpdateAgentPayload,
    customerId?: string,
  ): Promise<AgentConfigResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/agents/${encodeURIComponent(agentId)}${query}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to update Agent');
  },

  testStudioAgent: async (
    agentId: string,
    payload: { message: string; session_id?: string; session_context?: Record<string, any> },
    customerId?: string,
  ): Promise<AgentTestResponse> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/agents/${encodeURIComponent(agentId)}/test${query}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to run Agent test');
  },

  draftStudioAgentInstructions: async (
    payload: DraftAgentInstructionsPayload,
  ): Promise<DraftAgentInstructionsResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/agents/draft-instructions`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to draft Agent instructions');
  },

  draftStudioToolDescription: async (
    payload: DraftToolDescriptionPayload,
  ): Promise<DraftToolDescriptionResponse> => {
    const res = await fetch(`${BACKEND_URL}/api/studio/v2/tools/draft-description`, {
      method: 'POST',
      credentials: 'include',
      headers: getHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return handleResponse(res, 'Failed to draft Tool description');
  },

  /* ============================================================================
     EPIC-RESOURCE-001 (Phase C): Unified HITL & Tool Publish Approvals APIs
     ============================================================================ */

  getStudioApprovals: async (
    params: { status?: string; customerId?: string; limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<ApprovalsDashboardResponse> => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.customerId) qs.set('customer_id', params.customerId);
    if (params.limit != null) qs.set('limit', String(params.limit));
    if (params.offset != null) qs.set('offset', String(params.offset));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`${BACKEND_URL}/api/studio/approvals${query}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Pending Actions');
  },

  decideStudioApproval: async (
    actionId: string,
    payload: DecidePendingActionPayload,
    customerId?: string,
  ): Promise<PendingActionSummary> => {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(
      `${BACKEND_URL}/api/studio/approvals/${encodeURIComponent(actionId)}/decide${query}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
    );
    return handleResponse(res, 'Failed to submit decision');
  },

  getMetricsKpi: async (
    params: import('./types/metrics').MetricsKpiQueryParams,
    signal?: AbortSignal,
  ): Promise<import('./types/metrics').MetricsKpiResponse> => {
    const qs = new URLSearchParams();
    qs.set('range', params.range);
    if (params.customerId && params.customerId !== 'all') qs.set('customer_id', params.customerId);
    if (params.workflowId && params.workflowId !== 'all') qs.set('workflow_id', params.workflowId);
    if (params.agentId && params.agentId !== 'all') qs.set('agent_id', params.agentId);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.environment) qs.set('environment', params.environment);
    if (params.dimension) qs.set('dimension', params.dimension);
    if (params.percentile) qs.set('percentile', params.percentile);
    if (params.tools && params.tools.length > 0) {
      for (const tool of params.tools) qs.append('tools', tool);
    }
    const res = await fetch(`${BACKEND_URL}/api/observability/metrics-kpi?${qs.toString()}`, {
      credentials: 'include',
      headers: getHeaders(),
      signal,
    });
    return handleResponse(res, 'Failed to load Metrics / KPI data');
  },
};

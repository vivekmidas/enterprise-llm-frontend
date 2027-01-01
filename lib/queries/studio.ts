import { keepPreviousData, queryOptions, skipToken } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface StudioAssetsFilterParams {
  assetType?: 'all' | 'agent' | 'workflow';
  scope?: 'all' | 'mine';
  status?: 'all' | 'enabled' | 'disabled';
  modelProfileId?: string | null;
  q?: string;
  customerId?: string | null;
  limit?: number;
  offset?: number;
}

export interface StudioToolsFilterParams {
  tab?: 'all' | 'base' | 'configured' | 'mcp';
  taxonomy?: 'all' | 'triggers' | 'models' | 'tools' | 'agents';
  q?: string;
  customerId?: string | null;
  limit?: number;
  offset?: number;
}

export interface StudioRunsFilterParams {
  minutes?: number;
  workflowId?: string | null;
  assetType?: 'all' | 'agent' | 'workflow';
  status?: 'all' | 'completed' | 'failed' | 'running';
  scope?: 'all' | 'mine';
  customerId?: string | null;
  limit?: number;
  offset?: number;
}

/**
 * Centralized TanStack Query v5 factories for Unified Studio Control Panel (STORY-AGENT-001).
 * All keys include tenant scope (`customerId`) and active filter parameters to guarantee isolation.
 */
export const studioQueries = {
  all: () => ['studio'] as const,

  overview: (customerId?: string | null) =>
    queryOptions({
      queryKey: [...studioQueries.all(), 'overview', { customerId: customerId ?? 'default' }] as const,
      queryFn: ({ signal }) => api.getStudioOverview(customerId ?? undefined, signal),
      staleTime: 30 * 1000,
    }),

  assets: (params: StudioAssetsFilterParams = {}) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'assets',
        {
          assetType: params.assetType ?? 'all',
          scope: params.scope ?? 'all',
          status: params.status ?? 'all',
          modelProfileId: params.modelProfileId ?? 'all',
          q: params.q ?? '',
          customerId: params.customerId ?? 'default',
          limit: params.limit ?? 24,
          offset: params.offset ?? 0,
        },
      ] as const,
      queryFn: ({ signal }) => api.getStudioAssets(params, signal),
      staleTime: 30 * 1000,
      placeholderData: keepPreviousData,
    }),

  assetProfile: (
    workflowId?: string | null,
    options: { minutes?: number; limit?: number; offset?: number } = {},
  ) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'profile',
        workflowId ?? 'none',
        {
          minutes: options.minutes ?? 1440,
          limit: options.limit ?? 25,
          offset: options.offset ?? 0,
        },
      ] as const,
      queryFn: workflowId
        ? ({ signal }) => api.getStudioAssetProfile(workflowId, options, signal)
        : skipToken,
      staleTime: 15 * 1000,
      placeholderData: keepPreviousData,
    }),

  tools: (params: StudioToolsFilterParams = {}) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'tools',
        {
          tab: params.tab ?? 'all',
          taxonomy: params.taxonomy ?? 'all',
          q: params.q ?? '',
          customerId: params.customerId ?? 'default',
          limit: params.limit ?? 50,
          offset: params.offset ?? 0,
        },
      ] as const,
      queryFn: ({ signal }) => api.getStudioTools(params, signal),
      staleTime: 60 * 1000,
      placeholderData: keepPreviousData,
    }),

  runs: (params: StudioRunsFilterParams = {}) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'runs',
        {
          minutes: params.minutes ?? 1440,
          workflowId: params.workflowId ?? 'all',
          assetType: params.assetType ?? 'all',
          status: params.status ?? 'all',
          scope: params.scope ?? 'all',
          customerId: params.customerId ?? 'default',
          limit: params.limit ?? 25,
          offset: params.offset ?? 0,
        },
      ] as const,
      queryFn: ({ signal }) => api.getStudioRuns(params, signal),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),

  search: (q: string, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'search',
        { q: q.trim(), customerId: customerId ?? 'default' },
      ] as const,
      queryFn:
        q.trim().length > 0
          ? ({ signal }) => api.searchStudio(q.trim(), customerId ?? undefined, signal)
          : skipToken,
      staleTime: 15 * 1000,
    }),

  baseToolBlueprint: (baseNodeName?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'tool-blueprint',
        baseNodeName ?? 'none',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: baseNodeName
        ? ({ signal }) => api.getBaseToolBlueprint(baseNodeName, customerId ?? undefined, signal)
        : skipToken,
      staleTime: 30 * 1000,
    }),

  configuredToolDetail: (toolId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'configured-tool',
        toolId ?? 'none',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: toolId
        ? ({ signal }) => api.getConfiguredToolDetail(toolId, customerId ?? undefined, signal)
        : skipToken,
      staleTime: 15 * 1000,
    }),

  /* EPIC-RESOURCE-001 (Phase A): Tier-1 Resources & Tier-2 Versioned Tools */
  resources: (
    params: {
      customerId?: string | null;
      resourceMode?: string;
      categoryId?: string | null;
      baseNodeName?: string | null;
      q?: string;
    } = {},
  ) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'resources',
        {
          customerId: params.customerId ?? 'default',
          resourceMode: params.resourceMode ?? 'all',
          categoryId: params.categoryId ?? 'all',
          baseNodeName: params.baseNodeName ?? 'all',
          q: params.q ?? '',
        },
      ] as const,
      queryFn: ({ signal }) =>
        api.listStudioResources(
          {
            customerId: params.customerId ?? undefined,
            resourceMode: params.resourceMode,
            categoryId: params.categoryId ?? undefined,
            baseNodeName: params.baseNodeName ?? undefined,
            q: params.q,
          },
          signal,
        ),
      staleTime: 30 * 1000,
      placeholderData: keepPreviousData,
    }),

  resourceDetail: (resourceId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'resource-detail',
        resourceId ?? 'none',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: resourceId
        ? ({ signal }) => api.getStudioResource(resourceId, customerId ?? undefined, signal)
        : skipToken,
      staleTime: 15 * 1000,
    }),

  /* EPIC-RESOURCE-001 (v1.1.0): Anthropic/MCP Read-Only Context Resources */
  contextResources: (params: { customerId?: string | null; sourceType?: string; q?: string; mcpOnly?: boolean } = {}) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'context-resources',
        {
          customerId: params.customerId ?? 'default',
          sourceType: params.sourceType ?? 'all',
          q: params.q ?? '',
          mcpOnly: Boolean(params.mcpOnly),
        },
      ] as const,
      queryFn: ({ signal }) =>
        api.listContextResources(
          {
            customerId: params.customerId ?? undefined,
            sourceType: params.sourceType,
            q: params.q,
            mcpOnly: params.mcpOnly,
          },
          signal,
        ),
      staleTime: 30 * 1000,
      placeholderData: keepPreviousData,
    }),

  contextResourceDetail: (resourceId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'context-resource-detail',
        resourceId ?? 'none',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: resourceId
        ? ({ signal }) => api.getContextResource(resourceId, customerId ?? undefined, signal)
        : skipToken,
      staleTime: 15 * 1000,
    }),

  mcpOAuthPresets: (includeDisabled = false) =>
    queryOptions({
      queryKey: [...studioQueries.all(), 'mcp-oauth-presets', { includeDisabled }] as const,
      queryFn: ({ signal }) => api.listMcpOAuthPresets(includeDisabled, signal),
      staleTime: includeDisabled ? 30 * 1000 : 10 * 60 * 1000,
    }),

  mcpOAuthApps: (customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'mcp-oauth-apps',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: ({ signal }) =>
        api.listMcpOAuthApps(
          customerId && customerId !== 'all' ? customerId : undefined,
          signal,
        ),
      staleTime: 30 * 1000,
      placeholderData: keepPreviousData,
    }),

  mcpServers: (params: { scope?: 'all' | 'generic' | 'tenant'; customerId?: string | null } = {}) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'mcp-servers',
        {
          scope: params.scope ?? 'all',
          customerId: params.customerId ?? 'default',
        },
      ] as const,
      queryFn: ({ signal }) =>
        api.listMcpServers(
          {
            scope: params.scope ?? 'all',
            customerId: params.customerId && params.customerId !== 'all' ? params.customerId : undefined,
          },
          signal,
        ),
      staleTime: 30 * 1000,
      placeholderData: keepPreviousData,
    }),

  mcpServerTools: (serverId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'mcp-server-tools',
        { serverId: serverId ?? 'none', customerId: customerId ?? 'default' },
      ] as const,
      queryFn: serverId
        ? ({ signal }) =>
            api.listMcpServerTools(
              serverId,
              customerId && customerId !== 'all' ? customerId : undefined,
              signal,
            )
        : skipToken,
      staleTime: 15 * 1000,
    }),

  mcpServerResources: (serverId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'mcp-server-resources',
        { serverId: serverId ?? 'none', customerId: customerId ?? 'default' },
      ] as const,
      queryFn: serverId
        ? ({ signal }) =>
            api.listMcpServerResources(
              serverId,
              customerId && customerId !== 'all' ? customerId : undefined,
              signal,
            )
        : skipToken,
      staleTime: 15 * 1000,
    }),

  availableMcpTools: (customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'mcp-tools-available',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: ({ signal }) =>
        api.listAvailableMcpTools(
          customerId && customerId !== 'all' ? customerId : undefined,
          signal,
        ),
      staleTime: 15 * 1000,
    }),

  mcpServerTenants: (serverId?: string | null) =>
    queryOptions({
      queryKey: [...studioQueries.all(), 'mcp-server-tenants', serverId ?? 'none'] as const,
      queryFn: serverId
        ? ({ signal }) => api.listMcpServerTenants(serverId, signal)
        : skipToken,
      staleTime: 15 * 1000,
    }),

  resourceKnowledgeBases: (customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'resource-kbs',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: ({ signal }) => api.listResourceKnowledgeBases(customerId ?? undefined, signal),
      staleTime: 60 * 1000,
    }),

  v2Tools: (
    params: {
      customerId?: string | null;
      parentResourceId?: string | null;
      categoryId?: string | null;
      baseNodeName?: string | null;
      q?: string;
      limit?: number;
    } = {},
  ) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'v2-tools',
        {
          customerId: params.customerId ?? 'default',
          parentResourceId: params.parentResourceId ?? 'all',
          categoryId: params.categoryId ?? 'all',
          baseNodeName: params.baseNodeName ?? 'all',
          q: params.q ?? '',
          limit: params.limit ?? 50,
        },
      ] as const,
      queryFn: ({ signal }) =>
        api.listStudioV2Tools(
          {
            customerId: params.customerId ?? undefined,
            parentResourceId: params.parentResourceId ?? undefined,
            categoryId: params.categoryId ?? undefined,
            baseNodeName: params.baseNodeName ?? undefined,
            q: params.q,
            limit: params.limit,
          },
          signal,
        ),
      staleTime: 30 * 1000,
      placeholderData: keepPreviousData,
    }),

  v2ToolDetail: (toolId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'v2-tool-detail',
        toolId ?? 'none',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: toolId
        ? ({ signal }) => api.getStudioV2Tool(toolId, customerId ?? undefined, signal)
        : skipToken,
      staleTime: 15 * 1000,
    }),

  /* End-User Workspace (`/home`): Available agents, caller's OAuth status & recent runs */
  myAgents: (hours = 24) =>
    queryOptions({
      queryKey: [...studioQueries.all(), 'my-agents', { hours }] as const,
      queryFn: ({ signal }) => api.getMyStudioAgents(hours, signal),
      staleTime: 15 * 1000,
    }),

  /* EPIC-RESOURCE-001 (Phase B): Dedicated No-Graph Agent Detail */
  agentDetail: (agentId?: string | null, customerId?: string | null) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'agent-detail',
        agentId ?? 'none',
        { customerId: customerId ?? 'default' },
      ] as const,
      queryFn: agentId
        ? ({ signal }) => api.getStudioAgent(agentId, customerId ?? undefined, signal)
        : skipToken,
      staleTime: 15 * 1000,
    }),

  /* EPIC-RESOURCE-001 (Phase C): Unified HITL & Tool Publish Approvals */
  approvals: (params: { status?: string; customerId?: string | null } = {}) =>
    queryOptions({
      queryKey: [
        ...studioQueries.all(),
        'approvals',
        { status: params.status ?? 'ALL', customerId: params.customerId ?? 'default' },
      ] as const,
      queryFn: ({ signal }) =>
        api.getStudioApprovals(
          { status: params.status ?? 'ALL', customerId: params.customerId ?? undefined },
          signal,
        ),
      staleTime: 15 * 1000,
      placeholderData: keepPreviousData,
    }),
};

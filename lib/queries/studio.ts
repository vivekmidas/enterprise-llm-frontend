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
};

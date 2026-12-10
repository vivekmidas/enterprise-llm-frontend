import { queryOptions, skipToken } from '@tanstack/react-query';
import { api } from '@/lib/api';

/**
 * Query factories for workflow graph definitions and observability execution traces.
 */
export const workflowQueries = {
  all: () => ['workflows'] as const,

  detail: (workflowId?: string | null) =>
    queryOptions({
      queryKey: [...workflowQueries.all(), 'detail', workflowId ?? 'none'] as const,
      queryFn: workflowId ? ({ signal }) => api.getAgentById(workflowId, signal) : skipToken,
      staleTime: 60 * 1000,
    }),
};

export const traceQueries = {
  all: () => ['traces'] as const,

  detail: (traceId?: string | null) =>
    queryOptions({
      queryKey: [...traceQueries.all(), 'detail', traceId ?? 'none'] as const,
      queryFn: traceId ? ({ signal }) => api.getTraceById(traceId, signal) : skipToken,
      staleTime: 0, // Live execution status should always revalidate on demand
    }),
};

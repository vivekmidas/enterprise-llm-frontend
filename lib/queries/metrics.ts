import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { MetricsKpiQueryParams } from '@/lib/types/metrics';

export const metricsQueries = {
  all: () => ['metrics-kpi'] as const,
  kpi: (params: MetricsKpiQueryParams) =>
    queryOptions({
      queryKey: [
        ...metricsQueries.all(),
        {
          range: params.range,
          customerId: params.customerId ?? 'all',
          workflowId: params.workflowId ?? 'all',
          agentId: params.agentId ?? 'all',
          tools: params.tools ? [...params.tools].sort() : [],
          status: params.status ?? 'all',
          environment: params.environment ?? 'all',
          dimension: params.dimension ?? 'tool',
          percentile: params.percentile ?? 'p95',
        },
      ] as const,
      queryFn: ({ signal }) => api.getMetricsKpi(params, signal),
      placeholderData: keepPreviousData,
      staleTime: 15_000,
    }),
};

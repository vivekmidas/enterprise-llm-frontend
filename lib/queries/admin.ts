import { keepPreviousData, queryOptions, skipToken } from '@tanstack/react-query';
import { api } from '@/lib/api';

/**
 * Tenant-scoped query factories for admin entities (users, roles, customers).
 * Every key includes tenant scope so switching tenants never leaks cached rows.
 */
export const userQueries = {
  all: () => ['users'] as const,

  list: (customerId?: string | null) =>
    queryOptions({
      queryKey: [...userQueries.all(), 'list', { customerId: customerId ?? 'all' }] as const,
      queryFn: ({ signal }) => api.getUsers(customerId ?? undefined, signal),
      staleTime: 60 * 1000,
      placeholderData: keepPreviousData,
    }),
};

export const roleQueries = {
  all: () => ['roles'] as const,

  list: (customerId?: string | null) =>
    queryOptions({
      queryKey: [...roleQueries.all(), 'list', { customerId: customerId ?? 'all' }] as const,
      queryFn: ({ signal }) => api.getRoles(customerId ?? undefined, signal),
      staleTime: 5 * 60 * 1000,
    }),
};

export const customerQueries = {
  all: () => ['customers'] as const,

  list: () =>
    queryOptions({
      queryKey: [...customerQueries.all(), 'list'] as const,
      queryFn: ({ signal }) => api.getCustomers(signal),
      staleTime: 5 * 60 * 1000,
    }),

  detail: (customerId?: string | number | null) =>
    queryOptions({
      queryKey: [...customerQueries.all(), 'detail', customerId ?? 'none'] as const,
      queryFn: customerId ? ({ signal }) => api.getCustomer(customerId, signal) : skipToken,
      staleTime: 5 * 60 * 1000,
    }),

  systemSettings: () =>
    queryOptions({
      queryKey: [...customerQueries.all(), 'system-settings'] as const,
      queryFn: ({ signal }) => api.getCustomerSystemSettings(signal),
      staleTime: 5 * 60 * 1000,
    }),
};

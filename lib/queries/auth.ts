import { queryOptions, skipToken } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { loadRoutePermissionsFromDB } from '@/lib/config/route_permissions';

/**
 * Shared authentication and RBAC route-permission query factories.
 * Centralizing these collapses duplicate /auth/me and /roles/routes calls across
 * Header, AdminLayout, AdminSidebar, and pages into a single cached request.
 */
export const authQueries = {
  all: () => ['auth'] as const,

  me: (enabled = true) =>
    queryOptions({
      queryKey: [...authQueries.all(), 'me'] as const,
      queryFn: enabled ? ({ signal }) => api.getCurrentUser(signal) : skipToken,
      staleTime: 5 * 60 * 1000, // 5 min; invalidated on login and cleared on logout
      retry: false,
    }),

  routePermissions: () =>
    queryOptions({
      queryKey: [...authQueries.all(), 'route-permissions'] as const,
      queryFn: () => loadRoutePermissionsFromDB(),
      staleTime: 5 * 60 * 1000,
    }),
};

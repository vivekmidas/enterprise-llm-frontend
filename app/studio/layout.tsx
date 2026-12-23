'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { authQueries, customerQueries, studioQueries } from '@/lib/queries';
import {
  getDefaultRedirectForPermissions,
  hasPermissionScope,
} from '@/lib/config/route_permissions';
import { Snackbar } from '@/app/components/ui/snackbar';
import RunVisualizerModal from '@/app/components/RunVisualizerModal';
import type { StudioAssetType } from '@/lib/types/studio';
import { StudioProvider, type StudioToast } from './context/StudioContext';
import StudioSidebar from './components/StudioSidebar';
import StudioTopBar from './components/StudioTopBar';
import StudioQuickRunnerDrawer from './components/StudioQuickRunnerDrawer';
import StudioApiDetailsModal from './components/StudioApiDetailsModal';

function StudioLayoutInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '/studio';
  const searchParams = useSearchParams();

  const [isMounted, setIsMounted] = useState(false);
  const [mobileGovernanceOpen, setMobileGovernanceOpen] = useState(false);
  const [runnerAsset, setRunnerAsset] = useState<{
    id: string;
    name: string;
    asset_type: StudioAssetType;
    is_enabled: boolean;
    is_runnable: boolean;
  } | null>(null);
  const [apiAsset, setApiAsset] = useState<{
    id: string;
    name: string;
    asset_type: StudioAssetType;
    is_enabled: boolean;
  } | null>(null);
  const [activeTrace, setActiveTrace] = useState<any | null>(null);
  const [toast, setToast] = useState<StudioToast | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const meQuery = useQuery(authQueries.me(isMounted));
  const userData = meQuery.data;
  const userPermissions: string[] = useMemo(
    () => userData?.permissions ?? [],
    [userData?.permissions],
  );
  const userRole = String(userData?.role || '');
  const userRoleType = String(userData?.role_type || '');
  const userId: string | null = userData?.id ? String(userData.id) : null;

  const isSystemAdmin =
    userRole.toLowerCase() === 'system_admin' ||
    userRoleType.toLowerCase() === 'system_admin' ||
    hasPermissionScope(userPermissions, '*:*:*');

  const isTenantAdmin =
    userRole.toLowerCase() === 'tenant_admin' ||
    userRole.toLowerCase() === 'admin' ||
    userRoleType.toLowerCase() === 'tenant_admin';

  const canAccessStudio = useMemo(
    () =>
      isSystemAdmin ||
      isTenantAdmin ||
      userRole.toLowerCase() === 'workflow_designer' ||
      hasPermissionScope(userPermissions, 'studio:hub:view') ||
      hasPermissionScope(userPermissions, 'workflows:builder:view') ||
      hasPermissionScope(userPermissions, 'admin:workflows:view'),
    [isSystemAdmin, isTenantAdmin, userRole, userPermissions],
  );

  const canCreate = useMemo(
    () =>
      isSystemAdmin ||
      isTenantAdmin ||
      hasPermissionScope(userPermissions, 'workflows:builder:create') ||
      hasPermissionScope(userPermissions, 'admin:workflows:create'),
    [isSystemAdmin, isTenantAdmin, userPermissions],
  );

  const canEdit = useMemo(
    () =>
      isSystemAdmin ||
      isTenantAdmin ||
      hasPermissionScope(userPermissions, 'workflows:builder:edit') ||
      hasPermissionScope(userPermissions, 'admin:workflows:edit'),
    [isSystemAdmin, isTenantAdmin, userPermissions],
  );

  const canDelete = useMemo(
    () =>
      isSystemAdmin ||
      isTenantAdmin ||
      hasPermissionScope(userPermissions, 'workflows:builder:delete') ||
      hasPermissionScope(userPermissions, 'admin:workflows:delete'),
    [isSystemAdmin, isTenantAdmin, userPermissions],
  );

  const canExecute = useMemo(
    () =>
      isSystemAdmin ||
      isTenantAdmin ||
      hasPermissionScope(userPermissions, 'workflows:builder:execute') ||
      hasPermissionScope(userPermissions, 'admin:workflows:execute'),
    [isSystemAdmin, isTenantAdmin, userPermissions],
  );

  // Selected customer scope: sysadmin can switch via ?customer_id=, others locked to own tenant
  const urlCustomerId = searchParams?.get('customer_id');
  const ownCustomerId =
    userData?.customer_id !== null && userData?.customer_id !== undefined
      ? String(userData.customer_id)
      : null;
  const selectedCustomerId = isSystemAdmin ? urlCustomerId || null : ownCustomerId;

  const setSelectedCustomerId = useCallback(
    (cid: string | null) => {
      if (!isSystemAdmin) return;
      const params = new URLSearchParams(searchParams?.toString() || '');
      if (cid && cid !== 'all') {
        params.set('customer_id', cid);
      } else {
        params.delete('customer_id');
      }
      const qs = params.toString();
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`);
    },
    [isSystemAdmin, pathname, router, searchParams],
  );

  const isAuthenticated = Boolean(userData?.id && canAccessStudio);

  // Fetch customer list for system_admin switcher
  const customersQuery = useQuery({
    ...customerQueries.list(),
    enabled: isAuthenticated && isSystemAdmin,
  });

  // Fetch own tenant details (and brand theme) when scoped to a customer
  const tenantDetailQuery = useQuery(
    customerQueries.detail(isAuthenticated ? selectedCustomerId : null),
  );

  // Share cached overview counts with sidebar badges
  const overviewQuery = useQuery({
    ...studioQueries.overview(selectedCustomerId),
    enabled: isAuthenticated,
  });

  // Redirect unauthenticated or unauthorized users once /auth/me settles
  useEffect(() => {
    if (!isMounted || meQuery.isPending) return;
    if (meQuery.isError || !userData?.id) {
      router.push('/login');
      return;
    }
    if (!canAccessStudio) {
      const fallback = getDefaultRedirectForPermissions(userPermissions, userData.role) || '/';
      router.push(fallback !== '/studio' ? fallback : '/');
    }
  }, [
    isMounted,
    meQuery.isPending,
    meQuery.isError,
    userData,
    canAccessStudio,
    userPermissions,
    router,
  ]);

  const showToast = useCallback((next: Omit<StudioToast, 'id'>) => {
    const id = `${Date.now()}`;
    setToast({ ...next, id });
    setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 5000);
  }, []);

  if (!isMounted || meQuery.isPending) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] w-full items-center justify-center bg-background text-muted-foreground">
        <div className="text-center" role="status" aria-live="polite">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-3" />
          <p className="text-xs font-semibold tracking-wide">Loading Studio Control Panel...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] w-full items-center justify-center bg-background text-muted-foreground">
        <p className="text-sm font-medium">Redirecting...</p>
      </div>
    );
  }

  const customersList = Array.isArray(customersQuery.data)
    ? customersQuery.data.map((c: any) => ({
        id: String(c.id),
        name: String(c.name || c.id),
        domain: c.domain || null,
      }))
    : [];

  const tenantName =
    overviewQuery.data?.tenant_name ||
    tenantDetailQuery.data?.name ||
    (isSystemAdmin ? 'All Tenants' : 'Workspace');
  const tenantDomain = overviewQuery.data?.tenant_domain || tenantDetailQuery.data?.domain || null;

  const sidebarCounts = overviewQuery.data
    ? {
        agents: overviewQuery.data.kpis.total_agents,
        workflows: overviewQuery.data.kpis.total_workflows,
        tools:
          overviewQuery.data.kpis.base_tools_count + overviewQuery.data.kpis.configured_tools_count,
      }
    : undefined;

  return (
    <StudioProvider
      value={{
        userId,
        userRole,
        userPermissions,
        isSystemAdmin,
        isTenantAdmin,
        canCreate,
        canEdit,
        canDelete,
        canExecute,
        selectedCustomerId,
        setSelectedCustomerId,
        customers: customersList,
        tenantName,
        tenantDomain,
        openQuickRunner: (asset) => setRunnerAsset(asset),
        openApiDetails: (asset) => setApiAsset(asset),
        inspectTrace: (run) => setActiveTrace(run),
        showToast,
      }}
    >
      <div className="studio-shell min-h-[calc(100vh-4rem)] bg-background text-foreground flex flex-col md:flex-row">
        <StudioSidebar
          counts={sidebarCounts}
          mobileGovernanceOpen={mobileGovernanceOpen}
          onCloseMobileGovernance={() => setMobileGovernanceOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8">
          <StudioTopBar onOpenMobileGovernance={() => setMobileGovernanceOpen(true)} />
          {/* Keep Studio main content full-width with compact inline margins (12px mobile, 24px sm+) aligned to StudioTopBar */}
          <main id="main-content" className="flex-1 min-w-0 mx-3 sm:mx-6 py-6">
            {children}
          </main>
        </div>

        {/* Global Studio Overlays */}
        <StudioQuickRunnerDrawer
          asset={runnerAsset}
          onClose={() => setRunnerAsset(null)}
          onInspectTrace={(run) => {
            setRunnerAsset(null);
            setActiveTrace(run);
          }}
        />

        <StudioApiDetailsModal asset={apiAsset} onClose={() => setApiAsset(null)} />

        {activeTrace && (
          <RunVisualizerModal trace={activeTrace} isOpen onClose={() => setActiveTrace(null)} />
        )}

        {/* Studio Toast Notification (shared accessible Snackbar primitive) */}
        <Snackbar
          open={Boolean(toast)}
          message={toast?.message ?? ''}
          severity={toast?.severity ?? 'info'}
          actionLabel={toast?.actionLabel}
          actionHref={toast?.actionHref}
          position="bottom-right"
          autoHideDuration={null}
          onClose={() => setToast(null)}
        />
      </div>
    </StudioProvider>
  );
}

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-surface-container text-on-surface-variant">
          Loading Studio...
        </div>
      }
    >
      <StudioLayoutInner>{children}</StudioLayoutInner>
    </Suspense>
  );
}

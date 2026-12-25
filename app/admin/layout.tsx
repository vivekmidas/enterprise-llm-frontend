/* ==============================================================================
   BLOCK COMMENT: 1-TO-1 ROUTE-BASED ADMIN SHELL & NAVIGATION LAYOUT
   Reference: EPIC-RBAC-1TO1-001 / STORY-CANONICAL-ROUTE-PERMS-001
   Component: frontend/app/admin/layout.tsx
   Description:
     - Renders persistent Admin Navigation Bar across all /admin/<section> routes
       (/admin/roles, /admin/users, /admin/permissions, /admin/workflows, etc.).
     - Automatically redirects legacy /admin?tab=<section> URLs to /admin/<section>.
     - Enforces canonical route permissions (admin:<section>:view) per route.
   ============================================================================== */

'use client';

import React, { useEffect, useState, useRef, useCallback, useMemo, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { authQueries, customerQueries } from '@/lib/queries';
import {
  hasPermissionScope,
  getDefaultRedirectForPermissions,
  RoutePermissionRule,
} from '@/lib/config/route_permissions';
import { Check, ChevronDown } from 'lucide-react';

// Subpage components
import CustomersTab from './customers/page';
import NodesTab from './nodes/page';
import WorkflowsTab from './workflows/page';
import UsersTab from './users/page';
import OAuthTab from './oauth/page';
import LogsTab from './logs/page';
import MetricsTab from './metrics/page';
import KnowledgeBasesTab from './knowledge/page';
import CompanySettingsTab from './company-settings/page';
import PlaygroundTab from './playground/page';
import ProfilesTab from './profiles/page';
import ProviderPresetsTab from './provider-presets/page';
import RolesTab from './roles/page';
import PermissionsTab from './permissions/page';
import BackupTab from './backup/page';
import DomainsTab from './domains/page';
import ApiKeysTab from './api-keys/page';

export interface AdminTabItem {
  id: string;
  href: string;
  label: string;
  permission: string;
}

const TAB_ID_ALIASES: Record<string, string> = {
  settings: 'company-settings',
  'tenant-settings': 'company-settings',
};

const KNOWN_ADMIN_SECTIONS = new Set([
  'nodes',
  'workflows',
  'users',
  'roles',
  'permissions',
  'api-keys',
  'domains',
  'customers',
  'knowledge',
  'oauth',
  'logs',
  'metrics',
  'backup',
  'profiles',
  'provider-presets',
  'playground',
  'company-settings',
]);

function buildDynamicAdminTabs(routes: RoutePermissionRule[]): AdminTabItem[] {
  const tabsMap = new Map<string, AdminTabItem>();

  const defaultTabOrder = [
    'nodes',
    'workflows',
    'users',
    'roles',
    'permissions',
    'api-keys',
    'domains',
    'customers',
    'knowledge',
    'oauth',
    'logs',
    'metrics',
    'backup',
    'profiles',
    'provider-presets',
    'playground',
    'company-settings',
  ];

  routes.forEach((rule) => {
    if (!rule.pattern || rule.pattern.includes('*')) return;

    let rawTabId = '';
    if (rule.pattern.startsWith('/admin?tab=')) {
      rawTabId = rule.pattern.split('tab=')[1];
    } else if (rule.pattern.startsWith('/admin/')) {
      rawTabId = rule.pattern.replace('/admin/', '').split('/')[0];
    }

    if (!rawTabId) return;
    const tabId = TAB_ID_ALIASES[rawTabId] || rawTabId;

    const formattedLabel =
      rule.label || (rule.submodule ? rule.submodule.replace(/_/g, ' ') : tabId.replace(/-/g, ' '));
    const capitalizedLabel = formattedLabel.charAt(0).toUpperCase() + formattedLabel.slice(1);

    if (!tabsMap.has(tabId)) {
      tabsMap.set(tabId, {
        id: tabId,
        href: `/admin/${tabId}`,
        label: capitalizedLabel,
        permission: rule.permission,
      });
    }
  });

  if (!tabsMap.has('api-keys')) {
    tabsMap.set('api-keys', {
      id: 'api-keys',
      href: '/admin/api-keys',
      label: 'API Keys',
      permission: 'admin:api_keys:view',
    });
  }

  // Ensure Metrics / KPI link is always registered for authorized admins (EPIC-DASHBOARD-001 / #45)
  if (!tabsMap.has('metrics')) {
    tabsMap.set('metrics', {
      id: 'metrics',
      href: '/admin/metrics',
      label: 'Metrics / KPI',
      permission: 'admin:metrics:view',
    });
  } else {
    const existing = tabsMap.get('metrics')!;
    if (existing.label === 'Metrics & Telemetry') {
      tabsMap.set('metrics', { ...existing, label: 'Metrics / KPI' });
    }
  }

  return Array.from(tabsMap.values()).sort((a, b) => {
    const idxA = defaultTabOrder.indexOf(a.id);
    const idxB = defaultTabOrder.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.label.localeCompare(b.label);
  });
}

function resolveSectionFromPath(pathname: string, searchParams: URLSearchParams | null): string {
  const queryTab = searchParams?.get('tab');
  if (queryTab) {
    return TAB_ID_ALIASES[queryTab] || queryTab;
  }
  if (pathname && pathname.startsWith('/admin/')) {
    const seg = pathname.replace('/admin/', '').split('/')[0];
    if (seg) {
      return TAB_ID_ALIASES[seg] || seg;
    }
  }
  return '';
}

function AdminLayoutInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '/admin';
  const searchParams = useSearchParams();

  const [isMounted, setIsMounted] = useState(false);
  const [playgroundKbId, setPlaygroundKbId] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hiddenTabIds, setHiddenTabIds] = useState<Set<string>>(new Set());

  // Shared cached queries deduplicated with Header and AdminSidebar
  const routesQuery = useQuery(authQueries.routePermissions());
  const meQuery = useQuery(authQueries.me(isMounted));

  const userData = meQuery.data;
  const userPermissions: string[] = useMemo(
    () => userData?.permissions ?? [],
    [userData?.permissions],
  );
  const userRole: string | null = userData?.role ?? null;
  const userId: string | null = userData?.id ?? null;
  const userEmail: string | null = userData?.email ?? null;
  const customerId: string | null =
    userData?.customer_id !== null && userData?.customer_id !== undefined
      ? String(userData.customer_id)
      : null;

  const canAccessAdmin = useMemo(
    () =>
      hasPermissionScope(userPermissions, 'admin:dashboard:view') ||
      hasPermissionScope(userPermissions, 'admin:*:*') ||
      hasPermissionScope(userPermissions, '*:*:*'),
    [userPermissions],
  );

  const isAuthenticated = Boolean(userData?.id && canAccessAdmin);

  // Fetch tenant brand theme only when authenticated user belongs to a customer tenant
  const tenantQuery = useQuery(customerQueries.detail(isAuthenticated ? customerId : null));
  const tenantTheme = useMemo(() => {
    const tenant = tenantQuery.data;
    const brand = tenant?.settings?.brand_theme || tenant?.theme || {};
    // Fall back to globals.css theme variables so client rebranding applies when no tenant override is set
    return {
      primary: brand.primary || tenant?.color_schema || 'var(--primary)',
      secondary: brand.secondary || 'var(--secondary)',
    };
  }, [tenantQuery.data]);

  const availableTabs = useMemo(() => {
    if (!routesQuery.data || !userData?.id) return [];
    const allTabs = buildDynamicAdminTabs(routesQuery.data);
    return allTabs.filter((t) => hasPermissionScope(userPermissions, t.permission));
  }, [routesQuery.data, userData?.id, userPermissions]);

  const loading = !isMounted || meQuery.isPending || routesQuery.isPending;

  const navContainerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});

  const activeSection = resolveSectionFromPath(pathname, searchParams);

  const checkTabVisibility = useCallback(() => {
    const container = navContainerRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const newHidden = new Set<string>();

    availableTabs.forEach((tab) => {
      const el = tabRefs.current[tab.id];
      if (!el) return;
      const rect = el.getBoundingClientRect();

      if (rect.right > containerRect.right - 4 || rect.left < containerRect.left + 4) {
        newHidden.add(tab.id);
      }
    });

    setHiddenTabIds(newHidden);
  }, [availableTabs]);

  useEffect(() => {
    if (loading || !isAuthenticated) return;
    checkTabVisibility();
    window.addEventListener('resize', checkTabVisibility);
    return () => window.removeEventListener('resize', checkTabVisibility);
  }, [loading, isAuthenticated, checkTabVisibility]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Dismiss overflow menu on Escape for WCAG 2.2 AA keyboard operation
  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMenuOpen]);

  // Redirect unauthenticated or non-admin users once /auth/me settles
  useEffect(() => {
    if (!isMounted || meQuery.isPending) return;

    if (meQuery.isError || !userData?.id) {
      router.push('/login');
      return;
    }

    if (!canAccessAdmin) {
      const fallback = getDefaultRedirectForPermissions(userPermissions, userData.role) || '/';
      router.push(fallback !== '/admin' ? fallback : '/');
    }
  }, [
    isMounted,
    meQuery.isPending,
    meQuery.isError,
    userData,
    canAccessAdmin,
    userPermissions,
    router,
  ]);

  // Redirect legacy /admin?tab=<section> or root /admin to clean /admin/<section> URL
  useEffect(() => {
    if (loading || !isAuthenticated || availableTabs.length === 0) return;

    const queryTab = searchParams?.get('tab');
    if (queryTab) {
      const normalized = TAB_ID_ALIASES[queryTab] || queryTab;
      const extraParams = new URLSearchParams(searchParams.toString());
      extraParams.delete('tab');
      const qs = extraParams.toString();
      router.replace(`/admin/${normalized}${qs ? `?${qs}` : ''}`);
      return;
    }

    if (pathname === '/admin') {
      router.replace(`/admin/${availableTabs[0].id}`);
    }
  }, [loading, isAuthenticated, pathname, searchParams, availableTabs, router]);

  const handleNavigateSection = (sectionId: string) => {
    const normalized = TAB_ID_ALIASES[sectionId] || sectionId;
    if (normalized === 'playground') {
      setPlaygroundKbId(null);
    }
    router.push(`/admin/${normalized}`);
  };

  if (!isMounted) return null;

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background text-muted-foreground">
        <div className="text-center" role="status" aria-live="polite">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p className="text-xs font-semibold tracking-wide">Loading enterprise gateway...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-semibold text-muted-foreground">
            Redirecting to login...
          </span>
        </div>
      </div>
    );
  }

  const currentTabId = activeSection || availableTabs[0]?.id || 'nodes';
  const hiddenTabs = availableTabs.filter((t) => hiddenTabIds.has(t.id));

  const renderSectionComponent = () => {
    switch (currentTabId) {
      case 'customers':
        return <CustomersTab />;
      case 'nodes':
        return <NodesTab userRole={userRole} customerId={customerId ? String(customerId) : null} />;
      case 'workflows':
        return (
          <WorkflowsTab userRole={userRole} customerId={customerId ? String(customerId) : null} />
        );
      case 'users':
        return (
          <UsersTab
            userId={userId}
            loginEmail={userEmail || ''}
            customerId={customerId ? customerId : null}
            userRole={userRole}
          />
        );
      case 'roles':
        return <RolesTab userRole={userRole} customerId={customerId ? String(customerId) : null} />;
      case 'permissions':
        return <PermissionsTab />;
      case 'api-keys':
        return <ApiKeysTab />;
      case 'domains':
        return (
          <DomainsTab userRole={userRole} customerId={customerId ? String(customerId) : null} />
        );
      case 'oauth':
        return <OAuthTab />;
      case 'logs':
        return <LogsTab userRole={userRole} />;
      case 'metrics':
        return <MetricsTab userRole={userRole} />;
      case 'backup':
        return <BackupTab />;
      case 'knowledge':
        return (
          <KnowledgeBasesTab
            userRole={userRole || undefined}
            customerId={customerId ? String(customerId) : null}
            onSwitchToPlayground={(kbId: string) => {
              setPlaygroundKbId(kbId);
              router.push('/admin/playground');
            }}
          />
        );
      case 'profiles':
        return (
          <ProfilesTab userRole={userRole} customerId={customerId ? String(customerId) : null} />
        );
      case 'provider-presets':
        return <ProviderPresetsTab userRole={userRole} />;
      case 'company-settings':
        return <CompanySettingsTab userRole={userRole} customerId={customerId || undefined} />;
      case 'playground':
        return <PlaygroundTab initialKbId={playgroundKbId} />;
      default:
        return children;
    }
  };

  // Apply tenant brand overrides directly onto canonical globals.css tokens when customized
  const tenantStyle: React.CSSProperties = {};
  if (tenantTheme.primary && tenantTheme.primary !== 'var(--primary)') {
    (tenantStyle as Record<string, string>)['--primary'] = tenantTheme.primary;
  }
  if (tenantTheme.secondary && tenantTheme.secondary !== 'var(--secondary)') {
    (tenantStyle as Record<string, string>)['--secondary'] = tenantTheme.secondary;
  }

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col font-sans"
      style={tenantStyle}
    >
      <div className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-4">
        {/* Dynamic 1-to-1 Route Admin Navigation Bar */}
        <nav
          aria-label="Admin sections"
          className="sticky top-16 z-40 bg-surface-container-high/95 backdrop-blur border border-outline-variant rounded-card shadow-sm flex items-center justify-between gap-2 py-1 px-2"
        >
          <div
            ref={navContainerRef}
            className="flex items-center overflow-x-auto whitespace-nowrap flex-1 min-w-0"
          >
            {availableTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                data-tab-id={tab.id}
                aria-current={currentTabId === tab.id ? 'page' : undefined}
                onClick={() => handleNavigateSection(tab.id)}
                className={`px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-field border-b-2 ${
                  currentTabId === tab.id
                    ? 'text-primary bg-primary/10 border-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hiddenTabs.length > 0 && (
            <div className="relative shrink-0 pr-2">
              <button
                type="button"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-card border border-border text-card-foreground rounded-button transition-colors cursor-pointer hover:bg-surface-container"
                title="More admin sections"
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
              >
                <span>+{hiddenTabs.length} More</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 transition-transform duration-200 ${
                    isMenuOpen ? 'rotate-180 text-foreground' : 'text-muted-foreground'
                  }`}
                />
              </button>

              {isMenuOpen && (
                <>
                  <div
                    aria-hidden="true"
                    className="fixed inset-0 z-40"
                    onClick={() => setIsMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    aria-label="More admin sections"
                    className="absolute right-0 top-full mt-2 w-64 bg-popover text-popover-foreground border border-border rounded-menu shadow-lg py-1.5 z-50 max-h-96 overflow-y-auto"
                  >
                    <div className="px-4 py-2 text-xs font-medium text-muted-foreground border-b border-border">
                      More sections
                    </div>
                    {hiddenTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          handleNavigateSection(tab.id);
                          setIsMenuOpen(false);
                          setTimeout(() => {
                            tabRefs.current[tab.id]?.scrollIntoView({
                              behavior: 'smooth',
                              inline: 'nearest',
                              block: 'nearest',
                            });
                            checkTabVisibility();
                          }, 50);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                          currentTabId === tab.id
                            ? 'bg-primary/10 text-primary font-semibold'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {currentTabId === tab.id && (
                          <Check
                            className="h-4 w-4 shrink-0 ml-2 text-primary"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </nav>

        <main id="main-content" className="pt-2">
          {KNOWN_ADMIN_SECTIONS.has(currentTabId) ? renderSectionComponent() : children}
        </main>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-background text-muted-foreground">
          Loading admin console...
        </div>
      }
    >
      <AdminLayoutInner>{children}</AdminLayoutInner>
    </Suspense>
  );
}

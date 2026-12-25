'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Key,
  KeyRound,
  LayoutDashboard,
  MoreHorizontal,
  Plug,
  Shield,
  ShieldCheck,
  Sliders,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { studioQueries } from '@/lib/queries';
import { hasPermissionScope } from '@/lib/config/route_permissions';
import { useStudio } from '../context/StudioContext';

interface StudioSidebarProps {
  counts?: {
    agents: number;
    workflows: number;
    tools: number;
  };
  mobileGovernanceOpen: boolean;
  onCloseMobileGovernance: () => void;
}

export default function StudioSidebar({
  counts,
  mobileGovernanceOpen,
  onCloseMobileGovernance,
}: StudioSidebarProps) {
  const pathname = usePathname() || '/studio';
  const { userPermissions, isSystemAdmin, isTenantAdmin, selectedCustomerId } = useStudio();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMoreOpen]);
  const approvalsBadgeQuery = useQuery({
    ...studioQueries.approvals({ status: 'PENDING', customerId: selectedCustomerId }),
    staleTime: 30_000,
  });
  const pendingApprovalsCount = approvalsBadgeQuery.data?.kpis.pending_count ?? 0;

  const cidQuery =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `?customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';

  const coreItems = [
    {
      id: 'overview',
      label: 'Overview',
      href: `/studio${cidQuery}`,
      match: (p: string) => p === '/studio',
      icon: LayoutDashboard,
      badge: undefined,
    },
    {
      id: 'tools',
      label: 'Tools & Configs',
      href: `/studio/tools${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/tools'),
      icon: Wrench,
      badge: counts?.tools,
    },
    {
      id: 'resources',
      label: 'Resources',
      href: `/studio/resources${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/resources'),
      icon: BookOpen,
      badge: undefined,
    },
    {
      id: 'mcp',
      label: 'MCP Server',
      href: `/studio/mcp${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/mcp'),
      icon: Plug,
      badge: undefined,
    },
    ...(isSystemAdmin || isTenantAdmin
      ? [
          {
            id: 'oauth',
            label: 'OAuth Apps',
            href: `/studio/oauth${cidQuery}`,
            match: (p: string) => p.startsWith('/studio/oauth'),
            icon: KeyRound,
            badge: undefined,
          },
        ]
      : []),
    {
      id: 'workflows',
      label: 'Workflows',
      href: `/studio/workflows${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/workflows'),
      icon: Workflow,
      badge: counts?.workflows,
    },
    {
      id: 'agents',
      label: 'Agents',
      href: `/studio/agents${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/agents'),
      icon: Bot,
      badge: counts?.agents,
    },
    {
      id: 'runs',
      label: 'Runs & Profiling',
      href: `/studio/runs${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/runs') || p.startsWith('/studio/profile'),
      icon: Activity,
      badge: undefined,
    },
    ...(isSystemAdmin || isTenantAdmin
      ? [
          {
            id: 'metrics-kpi',
            label: 'Metrics / KPI',
            href: `/admin/metrics${cidQuery}`,
            match: (p: string) => p.startsWith('/admin/metrics'),
            icon: BarChart3,
            badge: undefined,
          },
        ]
      : []),
    {
      id: 'approvals',
      label: 'Approvals',
      href: `/studio/approvals${cidQuery}`,
      match: (p: string) => p.startsWith('/studio/approvals'),
      icon: ShieldCheck,
      badge: pendingApprovalsCount > 0 ? pendingApprovalsCount : undefined,
    },
  ];

  const governanceItems = [
    {
      label: 'Model Profiles',
      href: '/admin/profiles',
      icon: Sliders,
      permission: 'admin:profiles:view',
    },
    {
      label: 'Tool Entitlements',
      href: '/admin/nodes',
      icon: Shield,
      permission: 'admin:nodes:manage',
    },
    {
      label: 'API Keys',
      href: '/admin/api-keys',
      icon: Key,
      permission: 'admin:api_keys:view',
    },
    {
      label: 'Team Users',
      href: '/admin/users',
      icon: Users,
      permission: 'admin:users:view',
    },
  ].filter(
    (item) =>
      (isSystemAdmin || isTenantAdmin) &&
      (isSystemAdmin || hasPermissionScope(userPermissions, item.permission)),
  );

  return (
    <>
      {/* Desktop (>=1280px) & Tablet (768px-1279px) Left Navigation Rail */}
      <aside
        aria-label="Studio navigation"
        className={`hidden md:flex flex-col shrink-0 bg-surface-container-low border-r border-outline-variant transition-all duration-200 ${
          isCollapsed ? 'w-16' : 'md:w-16 xl:w-60'
        }`}
      >
        <div className="flex-1 py-4 px-2.5 space-y-6 overflow-y-auto">
          <div>
            <div
              className={`px-2.5 mb-2 text-label-small font-bold uppercase tracking-wider text-muted-foreground ${
                isCollapsed ? 'hidden' : 'hidden xl:block'
              }`}
            >
              Studio
            </div>
            <nav className="space-y-1">
              {coreItems.map((item) => {
                const active = item.match(pathname);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    title={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-2.5 py-2 min-h-11 rounded-field text-sm font-medium transition-all ${
                      active
                        ? 'bg-primary/10 text-primary border border-primary/20 shadow-xs'
                        : 'text-on-surface-variant hover:bg-secondary hover:text-on-surface border border-transparent'
                    } ${isCollapsed ? 'justify-center' : 'justify-center xl:justify-start'}`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-primary' : 'text-muted-foreground'}`}
                    />
                    <span
                      className={`truncate flex-1 ${isCollapsed ? 'hidden' : 'hidden xl:inline'}`}
                    >
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-label-small font-semibold px-2 py-0.5 rounded-full ${
                          active
                            ? 'bg-primary/15 text-primary'
                            : 'bg-secondary text-on-surface-variant'
                        } ${isCollapsed ? 'hidden' : 'hidden xl:inline-flex'}`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {governanceItems.length > 0 && (
            <div className="pt-4 border-t border-outline-variant">
              <div
                className={`px-2.5 mb-2 text-label-small font-bold uppercase tracking-wider text-muted-foreground ${
                  isCollapsed ? 'hidden' : 'hidden xl:block'
                }`}
              >
                Workspace Governance
              </div>
              <nav aria-label="Workspace governance" className="space-y-1">
                {governanceItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      className={`flex items-center gap-3 px-2.5 py-2 min-h-11 rounded-field text-sm font-medium text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors ${
                        isCollapsed ? 'justify-center' : 'justify-center xl:justify-start'
                      }`}
                    >
                      <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className={`truncate ${isCollapsed ? 'hidden' : 'hidden xl:inline'}`}>
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          )}
        </div>

        {/* Collapse toggle (Desktop only) */}
        <div className="hidden xl:flex p-2.5 border-t border-outline-variant justify-end">
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="flex items-center gap-1.5 px-2.5 py-2 min-h-10 rounded-field text-xs font-medium text-muted-foreground hover:bg-surface-container-high hover:text-on-surface transition-colors cursor-pointer"
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile (<768px) Sticky Bottom Navigation: 4 primary destinations + More */}
      <nav
        aria-label="Mobile Studio navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-low/95 backdrop-blur border-t border-outline-variant px-1 py-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] flex items-stretch justify-around shadow-lg"
      >
        {coreItems.slice(0, 4).map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 px-1 min-h-12 rounded-field text-xs font-semibold transition-colors ${
                active
                  ? 'text-primary bg-primary/10'
                  : 'text-muted-foreground hover:text-on-surface'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate max-w-full">
                {item.id === 'tools' ? 'Tools' : item.label}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={mobileMoreOpen}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 px-1 min-h-12 rounded-field text-xs font-semibold text-muted-foreground hover:text-on-surface cursor-pointer"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" sheet: full navigation without cramming 8 items into the tab bar */}
      {mobileMoreOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-scrim backdrop-blur-xs"
            onClick={() => setMobileMoreOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All Studio destinations"
            className="relative z-10 max-h-[80vh] overflow-y-auto rounded-t-card bg-surface-container-low border-t border-outline-variant shadow-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
              <span className="type-title-medium text-on-surface">Studio</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground hover:text-foreground hover:bg-surface-container-high cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="All Studio pages" className="mt-3 grid gap-1">
              {coreItems.map((item) => {
                const active = item.match(pathname);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 min-h-11 rounded-field text-sm font-medium ${
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-chip bg-secondary text-on-surface-variant">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {governanceItems.length > 0 && (
              <nav
                aria-label="Workspace governance"
                className="mt-4 pt-4 border-t border-outline-variant grid gap-1"
              >
                {governanceItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMoreOpen(false)}
                      className="flex items-center gap-3 px-3 min-h-11 rounded-field text-sm font-medium text-on-surface hover:bg-surface-container-high"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Drawer for Admin Governance */}
      {mobileGovernanceOpen && governanceItems.length > 0 && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-scrim backdrop-blur-xs"
            onClick={onCloseMobileGovernance}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Workspace governance"
            className="relative z-10 w-72 max-w-[85vw] bg-surface-container-low h-full shadow-2xl p-5 flex flex-col"
          >
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant">
              <span className="text-sm font-bold text-on-surface">Workspace Governance</span>
              <button
                type="button"
                onClick={onCloseMobileGovernance}
                aria-label="Close governance menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground hover:text-foreground hover:bg-surface-container-high cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav className="mt-4 space-y-1">
              {governanceItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobileGovernance}
                    className="flex items-center gap-3 px-3 min-h-11 rounded-field text-sm font-medium text-foreground hover:bg-surface-container-high"
                  >
                    <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}

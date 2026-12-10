'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Workflow, LogOut, User, Shield, ArrowLeftRight, LayoutDashboard } from 'lucide-react';
import { api, hasAuthTokenHint, setAccessToken } from '@/lib/api';
import { authQueries } from '@/lib/queries';
import { hasPermissionScope } from '@/lib/config/route_permissions';

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  // Client-only hint so public pages avoid firing /auth/me when logged out
  const [hasToken, setHasToken] = useState(false);

  useEffect(() => {
    const syncAuthHint = () => {
      setHasToken(hasAuthTokenHint());
    };
    syncAuthHint();
    // Sync auth state across browser tabs via storage events
    window.addEventListener('storage', syncAuthHint);
    return () => window.removeEventListener('storage', syncAuthHint);
  }, [pathname]);

  // Shared cached queries — deduplicated with AdminLayout, AdminSidebar, and subpages
  useQuery(authQueries.routePermissions());
  const meQuery = useQuery(authQueries.me(hasToken));

  // Clear invalid/expired token cookie if /auth/me rejects credentials
  useEffect(() => {
    if (meQuery.isError) {
      setAccessToken(null);
      setHasToken(false);
    }
  }, [meQuery.isError]);

  const userData = hasToken && !meQuery.isError ? meQuery.data : null;
  const isAuthenticated = Boolean(hasToken && !meQuery.isError && userData?.id);
  const userName: string | null = userData?.name ?? null;
  const userRole: string | null = userData?.role ?? null;
  const userId: string | null = userData?.id ?? null;
  const userPermissions: string[] = userData?.permissions ?? [];

  const handleLogout = async () => {
    await api.logout();
    // Wipe cached server data so private tenant records never leak across accounts
    queryClient.clear();
    setAccessToken(null);
    setHasToken(false);
    router.push('/login');
  };

  // ===============================================================================
  // BLOCK COMMENT: STORY 2 - ROLE SWITCHER PRIVILEGE EVALUATION
  // Evaluates if user possesses both Admin rights AND Workflow Designer rights.
  // When dual-privileged, enables seamless 1-click toggling between /admin and /workflow-builder.
  // ===============================================================================
  const hasAdminRights =
    ['system_admin', 'tenant_admin'].includes((userRole || '').toLowerCase()) ||
    hasPermissionScope(userPermissions, '*:*:*') ||
    hasPermissionScope(userPermissions, 'admin:*:*') ||
    hasPermissionScope(userPermissions, 'admin:dashboard:view') ||
    userPermissions.some((p) => p.startsWith('admin:'));

  const hasWorkflowView =
    hasPermissionScope(userPermissions, 'workflows:builder:view') ||
    hasPermissionScope(userPermissions, 'workflows:*:*') ||
    hasPermissionScope(userPermissions, '*:*:*');

  const hasWorkflowDesign =
    hasPermissionScope(userPermissions, 'workflows:builder:edit') ||
    hasPermissionScope(userPermissions, 'workflows:builder:create') ||
    hasPermissionScope(userPermissions, 'workflows:builder:manage') ||
    hasPermissionScope(userPermissions, 'workflows:*:*') ||
    hasPermissionScope(userPermissions, '*:*:*');

  const hasDesignerRights =
    (userRole || '').toLowerCase() === 'workflow_designer' ||
    (hasWorkflowView && hasWorkflowDesign);

  const hasStudioRights =
    hasDesignerRights ||
    hasPermissionScope(userPermissions, 'studio:hub:view') ||
    hasPermissionScope(userPermissions, 'studio:*:*');

  const canSwitchRole = hasAdminRights && hasStudioRights;
  const isAdminPath = pathname?.startsWith('/admin');
  const isStudioPath = pathname?.startsWith('/studio');
  const isBuilderPath = pathname?.startsWith('/workflow-builder');

  const handleToggleRole = () => {
    if (isAdminPath) {
      router.push('/studio');
    } else {
      router.push('/admin');
    }
  };

  return (
    <>
      <a href="#main-content" className="sr-only sr-only-focusable">
        Skip to main content
      </a>
      <nav
        aria-label="Global navigation"
        className="flex items-center justify-between px-4 sm:px-8 h-16 bg-nav-bg border-b border-nav-border text-nav-fg sticky top-0 z-50 shrink-0 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2 rounded-lg">
            {/* Brand mark and wordmark follow globals.css primary/primary-foreground for client rebranding */}
            <div className="bg-primary p-1.5 rounded-lg">
              <Workflow className="h-5 w-5 text-primary-foreground" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight text-primary">nFlow</span>
          </Link>
        </div>

        <div className="flex items-center gap-4 sm:gap-6">
          {isAuthenticated ? (
            <div className="flex items-center gap-3 sm:gap-4">
              {hasStudioRights && isBuilderPath && (
                <Link
                  href="/studio"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-button border text-xs font-semibold transition-colors bg-card hover:bg-primary/5 border-border text-card-foreground hover:border-primary/40 hover:text-primary shadow-2xs"
                  title="Return to Studio Control Panel (/studio)"
                >
                  <LayoutDashboard className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Studio</span>
                </Link>
              )}

              {canSwitchRole && (
                <button
                  type="button"
                  onClick={handleToggleRole}
                  title={
                    isAdminPath
                      ? 'Switch to Studio Control Panel (/studio)'
                      : 'Switch to Admin Console (/admin)'
                  }
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-button border text-xs font-semibold transition-colors cursor-pointer bg-card hover:bg-surface-container border-border text-card-foreground hover:border-primary/40 hover:text-primary shadow-2xs"
                >
                  {isAdminPath ? (
                    <>
                      <LayoutDashboard className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Studio</span>
                      <ArrowLeftRight className="h-3 w-3 text-muted-foreground shrink-0" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <Shield className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {isStudioPath ? 'Admin Console' : 'Admin'}
                      </span>
                      <ArrowLeftRight className="h-3 w-3 text-muted-foreground shrink-0" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}

              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-lg border border-border">
                <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span className="text-sm font-medium text-card-foreground">{userName || 'User'}</span>
                {userRole && (
                  <span className="text-xs font-medium text-muted-foreground">({userRole})</span>
                )}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-destructive px-3.5 py-2 rounded-button hover:bg-error-container transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />{' '}
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <Link
                href="/login"
                className="text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="bg-primary text-primary-foreground px-4 py-2 rounded-button text-sm font-semibold hover:bg-primary/90 transition-colors shadow-xs"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}

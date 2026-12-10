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
      <nav className="flex items-center justify-between px-8 h-16 bg-nav-bg border-b border-nav-border text-nav-fg sticky top-0 z-50 shrink-0 shadow-sm">
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2">
            <div className="bg-gradient-to-br from-violet-600 to-fuchsia-600 p-1.5 rounded-lg">
              <Workflow className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-violet-700">nFlow</span>
          </Link>
        </div>

        <div className="flex items-center gap-6">
          {/* <Link href="https://github.com" className="text-gray-400 hover:text-gray-600 transition-colors">
          <Github className="h-5 w-5" />
        </Link> */}

          {isAuthenticated ? (
            <div className="flex items-center gap-4">
              {/*
              ===============================================================================
              BLOCK COMMENT: STORY 2 - ROLE SWITCHER BUTTON
              Rendered adjacent to user badge for users with dual privileges.
              Relative positioning only, responsive design.
              ===============================================================================
              */}
              {hasStudioRights && isBuilderPath && (
                <Link
                  href="/studio"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all duration-200 bg-white hover:bg-violet-50 border-gray-200 text-gray-700 hover:border-violet-300 hover:text-violet-700 shadow-xs"
                  title="Return to Studio Control Panel (/studio)"
                >
                  <LayoutDashboard className="h-3.5 w-3.5 text-violet-600 shrink-0" />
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
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all duration-200 cursor-pointer bg-white hover:bg-gray-50 border-gray-200 text-gray-700 hover:border-violet-300 hover:text-violet-700 shadow-xs"
                >
                  {isAdminPath ? (
                    <>
                      <LayoutDashboard className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                      <span className="hidden sm:inline">Studio</span>
                      <ArrowLeftRight className="h-3 w-3 text-gray-400 shrink-0" />
                    </>
                  ) : (
                    <>
                      <Shield className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                      <span className="hidden sm:inline">
                        {isStudioPath ? 'Admin Console' : 'Admin'}
                      </span>
                      <ArrowLeftRight className="h-3 w-3 text-gray-400 shrink-0" />
                    </>
                  )}
                </button>
              )}

              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-100">
                <User className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-600">{userName || 'User'}</span>
                {userRole && (
                  <span className="text-sm font-medium text-gray-500 ml-2">({userRole})</span>
                )}
                {/* {userId && (
                  <span className="text-xs font-medium text-gray-500 ml-2">ID: {userId}</span>
                )} */}
              </div>

              {/*
              ===============================================================================
              BLOCK COMMENT: CLEAN TOP NAVIGATION HEADER
              Removed duplicate links (Workflows, Users, Manage Roles, Console).
              Header displays active user profile badge and Logout action.
              ===============================================================================
              */}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-red-600 px-3 py-2 rounded-lg hover:bg-red-50 transition-all duration-200"
              >
                <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <Link
                href="/login"
                className="text-sm font-semibold text-gray-600 hover:text-gray-900"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:from-violet-500 hover:to-fuchsia-500 hover:shadow-md hover:shadow-violet-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 shadow-sm"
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

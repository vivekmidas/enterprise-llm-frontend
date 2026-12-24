'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Lock, Pencil, Plug, Plus, Shield, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import StudioOAuthAppDrawer from '../components/StudioOAuthAppDrawer';
import type { McpOAuthAppSummary } from '@/lib/types/studio';

const CALLBACK_PATH = '/api/studio/mcp-servers/oauth/callback';

export default function StudioOAuthPage() {
  const queryClient = useQueryClient();
  const { selectedCustomerId, customers, isSystemAdmin, isTenantAdmin, tenantName } = useStudio();
  const canManage = isSystemAdmin || isTenantAdmin;

  const [editing, setEditing] = useState<McpOAuthAppSummary | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [origin, setOrigin] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const appsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(selectedCustomerId),
    enabled: canManage,
  });

  const apps = (appsQuery.data?.items ?? []) as McpOAuthAppSummary[];
  const callbackUrl = origin ? `${origin}${CALLBACK_PATH}` : CALLBACK_PATH;

  const cidQuery =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `?customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';

  const openDrawer = (app?: McpOAuthAppSummary) => {
    setError(null);
    setEditing(app ?? null);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditing(null);
  };

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      setCopiedCallback(false);
    }
  };

  const deleteMut = useMutation({
    mutationFn: (appId: string) => api.deleteMcpOAuthApp(appId),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-oauth-apps'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
    },
    onError: (err: any) => setError(err?.message || 'Failed to delete OAuth app.'),
  });

  if (!canManage) {
    return (
      <div className="rounded-card border border-outline-variant/50 bg-surface-container-low p-8 text-center space-y-2">
        <Lock className="h-6 w-6 text-muted-foreground mx-auto" />
        <h1 className="text-sm font-semibold text-foreground">Admin Access Required</h1>
        <p className="text-xs text-muted-foreground">
          Only Tenant Admins and System Admins can manage tenant OAuth 2.0 applications.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="type-headline-small text-foreground flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            <span>OAuth Apps</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Configure tenant-scoped OAuth 2.0 client credentials for{' '}
            <span className="font-medium text-foreground">{tenantName}</span> and reuse them across{' '}
            <Link
              href={`/studio/mcp${cidQuery}`}
              className="text-primary hover:underline font-medium"
            >
              MCP servers
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSystemAdmin && (
            <Link
              href="/admin/oauth"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container text-foreground text-xs font-semibold hover:bg-surface-container-high"
            >
              <Shield className="h-4 w-4 text-muted-foreground" />
              Admin OAuth
            </Link>
          )}
          <Link
            href={`/studio/mcp${cidQuery}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container text-foreground text-xs font-semibold hover:bg-surface-container-high"
          >
            <Plug className="h-4 w-4 text-primary" />
            MCP Servers
          </Link>
          <button
            type="button"
            onClick={() => openDrawer()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New OAuth App
          </button>
        </div>
      </div>

      {/* Callback URL Banner */}
      <div className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5 min-w-0">
          <div className="font-semibold text-foreground">Authorized Redirect / Callback URL</div>
          <div className="font-mono text-muted-foreground break-all">{callbackUrl}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-field border border-outline-variant/60 bg-surface-container font-mono">
            {apps.length} {apps.length === 1 ? 'app' : 'apps'}
          </span>
          <button
            type="button"
            onClick={handleCopyCallback}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-foreground font-medium hover:bg-surface-container-high cursor-pointer"
          >
            {copiedCallback ? (
              <>
                <Check className="h-3.5 w-3.5 text-primary" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy URL
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-field border border-error/40 bg-error/10 p-3 text-xs text-error"
        >
          {error}
        </div>
      )}

      {/* List View */}
      <section className="rounded-card border border-outline-variant/50 bg-surface-container-low overflow-hidden">
        {appsQuery.isLoading ? (
          <div className="p-6 text-xs text-muted-foreground">Loading OAuth apps...</div>
        ) : apps.length === 0 ? (
          <div className="p-8 text-center space-y-3 text-xs">
            <KeyRound className="h-7 w-7 text-muted-foreground mx-auto" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-foreground">
                No OAuth apps configured yet
              </div>
              <p className="text-muted-foreground max-w-md mx-auto">
                Register named OAuth 2.0 client credentials (Google, Microsoft, GitHub, or custom)
                to authenticate external MCP servers via browser sign-in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openDrawer()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First OAuth App
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-outline-variant/50 bg-surface-container text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">App Name</th>
                  <th className="px-4 py-2.5 font-semibold">Provider</th>
                  <th className="px-4 py-2.5 font-semibold">Client ID</th>
                  <th className="px-4 py-2.5 font-semibold">Secret</th>
                  <th className="px-4 py-2.5 font-semibold">PKCE</th>
                  <th className="px-4 py-2.5 font-semibold">Scopes</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {apps.map((app) => (
                  <tr key={app.id} className="hover:bg-surface-container/60 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{app.name}</div>
                      <div className="font-mono text-muted-foreground truncate max-w-[260px]">
                        {app.auth_url}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-chip bg-primary/10 text-primary font-medium capitalize">
                        {app.provider_preset}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-foreground whitespace-nowrap">
                      {app.client_id_hint}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-chip font-medium ${
                          app.has_client_secret
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'bg-secondary text-muted-foreground'
                        }`}
                      >
                        {app.has_client_secret ? 'Set' : 'None'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {app.use_pkce ? 'S256' : 'Off'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-[240px] truncate">
                      {app.scopes || 'default'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDrawer(app)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field border border-outline-variant/60 hover:bg-surface-container-high cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              confirm(
                                `Delete OAuth app "${app.name}"? Connected servers using it will require re-auth.`,
                              )
                            ) {
                              deleteMut.mutate(app.id);
                            }
                          }}
                          className="p-1.5 rounded-field border border-error/40 text-error hover:bg-error/10 cursor-pointer"
                          aria-label={`Delete ${app.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <StudioOAuthAppDrawer
        open={drawerOpen}
        editing={editing}
        defaultCustomerId={selectedCustomerId}
        customers={customers}
        showTenantSelect={isSystemAdmin}
        onClose={closeDrawer}
      />
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { authQueries, customerQueries, studioQueries } from '@/lib/queries';
import { IconMap } from '@/lib/icons';
import StudioOAuthAppDrawer from '@/app/studio/components/StudioOAuthAppDrawer';
import type { McpOAuthAppSummary } from '@/lib/types/studio';

export default function OAuthTab() {
  const queryClient = useQueryClient();
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingProvider, setEditingProvider] = useState<any | null>(null);
  const [tenantDrawerOpen, setTenantDrawerOpen] = useState(false);
  const [editingTenantApp, setEditingTenantApp] = useState<McpOAuthAppSummary | null>(null);
  const [tenantActionError, setTenantActionError] = useState<string | null>(null);

  const meQuery = useQuery(authQueries.me(true));
  const isSystemAdmin =
    String(meQuery.data?.role || '').toLowerCase() === 'system_admin' ||
    String(meQuery.data?.role_type || '').toLowerCase() === 'system_admin';

  const customersQuery = useQuery({
    ...customerQueries.list(),
    enabled: isSystemAdmin,
  });

  // Fetch all tenant OAuth apps (no customer_id => system_admin gets every tenant).
  // Shares the exact same table & React Query cache key as /studio/oauth.
  const tenantAppsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(null),
    enabled: isSystemAdmin,
  });

  const customers = useMemo(
    () =>
      Array.isArray(customersQuery.data)
        ? customersQuery.data.map((c: any) => ({
            id: String(c.id),
            name: String(c.name || c.id),
          }))
        : [],
    [customersQuery.data],
  );

  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customers) map.set(c.id, c.name);
    return map;
  }, [customers]);

  const tenantAppsByCustomer = useMemo(() => {
    const items = (tenantAppsQuery.data?.items ?? []) as McpOAuthAppSummary[];
    const groups = new Map<string, { customerName: string; apps: McpOAuthAppSummary[] }>();
    for (const app of items) {
      const cid = app.customer_id;
      if (!groups.has(cid)) {
        groups.set(cid, {
          customerName: customerNameById.get(cid) || cid,
          apps: [],
        });
      }
      groups.get(cid)!.apps.push(app);
    }
    return Array.from(groups.entries()).sort((a, b) =>
      a[1].customerName.localeCompare(b[1].customerName),
    );
  }, [tenantAppsQuery.data?.items, customerNameById]);

  const deleteTenantAppMut = useMutation({
    mutationFn: (appId: string) => api.deleteMcpOAuthApp(appId),
    onSuccess: () => {
      setTenantActionError(null);
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-oauth-apps'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
    },
    onError: (err: any) =>
      setTenantActionError(err?.message || 'Failed to delete tenant OAuth app.'),
  });

  const fetchProviders = async () => {
    setLoading(true);
    setError(null);
    try {
      const providersRes = await api.getProviders();
      setProviders(Array.isArray(providersRes) ? providersRes : []);
    } catch (err: any) {
      console.error('Failed to fetch providers', err);
      setProviders([]);
      setError(err?.message || 'Failed to load OAuth providers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviders();
  }, []);

  const handleSaveProvider = async () => {
    if (!editingProvider) return;
    try {
      const payload = {
        ...editingProvider,
        // Avoid overwriting an existing secret when left blank in the edit modal.
        client_secret: editingProvider.client_secret || undefined,
      };
      if (editingProvider.id) {
        await api.updateProvider(editingProvider.name, payload);
      } else {
        await api.createProvider(payload);
      }
      await fetchProviders();
      setEditingProvider(null);
    } catch (err: any) {
      console.error('Failed to save provider:', err);
      alert(err?.message || 'Failed to save provider configuration.');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-400 text-sm">Loading OAuth providers...</div>;
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <IconMap.network className="h-5 w-5 text-gray-400" />
          <h2 className="text-xl font-semibold text-black">OAuth Configuration</h2>
        </div>
        <button
          onClick={() =>
            setEditingProvider({
              name: '',
              label: '',
              auth_url: '',
              token_url: '',
              callback_url: '',
              default_scopes: '',
              client_id: '',
              client_secret: '',
              is_enabled: true,
              icon: 'mail',
            })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 shadow-sm transition-all cursor-pointer"
        >
          <IconMap.plus className="h-4 w-4" /> Add Provider
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!error && providers.length === 0 && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
          No OAuth providers configured yet.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((provider) => (
          <div
            key={provider.id}
            className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:shadow-md transition-all"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h3 className="font-bold text-black">{provider.label}</h3>
                <p className="text-xs text-gray-400 font-mono">{provider.name}</p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  provider.is_enabled !== false
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-gray-100 text-gray-500 border border-gray-200'
                }`}
              >
                {provider.is_enabled !== false ? 'Enabled' : 'Disabled'}
              </span>
            </div>
            <div className="space-y-2 mb-4">
              <div className="text-[10px] uppercase font-bold text-gray-400">Default Scopes</div>
              <div className="text-xs text-gray-600 break-all bg-gray-50 p-2 rounded">
                {provider.default_scopes || '—'}
              </div>
            </div>
            <div className="text-xs text-gray-500 mb-4">
              Credentials:{' '}
              <span className="font-medium text-gray-700">
                {provider.client_id && provider.has_client_secret
                  ? 'Configured'
                  : 'Missing client ID / secret'}
              </span>
            </div>
            <button
              onClick={() =>
                setEditingProvider({
                  ...provider,
                  client_id: provider.client_id || '',
                  client_secret: '',
                  is_enabled: provider.is_enabled !== false,
                })
              }
              className="w-full py-2 text-sm font-semibold text-primary border border-blue-100 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
            >
              Configure
            </button>
          </div>
        ))}
      </div>

      {/* Provider Modal */}
      {editingProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b bg-gray-50 px-4 py-3">
              <h3 className="text-xl font-bold text-black">
                {editingProvider.id ? 'Edit Provider' : 'New Provider'}
              </h3>
              <button
                onClick={() => setEditingProvider(null)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <IconMap.X className="h-6 w-6" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Provider Name (ID)
                </label>
                <input
                  disabled={Boolean(editingProvider.id)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white disabled:bg-gray-50 disabled:text-gray-500"
                  value={editingProvider.name}
                  onChange={(e) => setEditingProvider({ ...editingProvider, name: e.target.value })}
                  placeholder="google"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Display Label
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.label}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, label: e.target.value })
                  }
                  placeholder="Google / Gmail"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Client ID</label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.client_id || ''}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, client_id: e.target.value })
                  }
                  placeholder="OAuth app client ID"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Client Secret
                </label>
                <input
                  type="password"
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.client_secret || ''}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, client_secret: e.target.value })
                  }
                  placeholder={
                    editingProvider.has_client_secret
                      ? 'Leave blank to keep existing secret'
                      : 'Enter OAuth app client secret'
                  }
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Authorization URL
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.auth_url || ''}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, auth_url: e.target.value })
                  }
                  placeholder="https://accounts.google.com/o/oauth2/v2/auth"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Token URL</label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.token_url || ''}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, token_url: e.target.value })
                  }
                  placeholder="https://oauth2.googleapis.com/token"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Callback URL
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.callback_url || ''}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, callback_url: e.target.value })
                  }
                  placeholder="https://your-gateway.example.com/admin/oauth/callback/google"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Default Scopes
                </label>
                <textarea
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm h-20 text-black bg-white"
                  value={editingProvider.default_scopes || ''}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, default_scopes: e.target.value })
                  }
                  placeholder="https://www.googleapis.com/auth/gmail.readonly"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Icon Name</label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={editingProvider.icon || ''}
                  onChange={(e) => setEditingProvider({ ...editingProvider, icon: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 pt-5 text-sm font-medium text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProvider.is_enabled !== false}
                  onChange={(e) =>
                    setEditingProvider({ ...editingProvider, is_enabled: e.target.checked })
                  }
                />
                Provider Enabled
              </label>
            </div>
            <div className="border-t bg-gray-50 px-4 py-3 flex justify-end gap-3">
              <button
                onClick={() => setEditingProvider(null)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProvider}
                className="bg-primary px-6 py-2 text-sm font-bold text-primary-foreground rounded-lg shadow-md hover:bg-primary/90 transition-all cursor-pointer"
              >
                {editingProvider.id ? 'Update Provider' : 'Create Provider'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Tenant OAuth Apps (Studio) — live unified view over mcp_oauth_apps */}
      {isSystemAdmin && (
        <div className="pt-8 border-t border-outline-variant/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" />
                Tenant OAuth Apps (Studio)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Live view synced with{' '}
                <Link href="/studio/oauth" className="text-primary hover:underline font-medium">
                  /studio/oauth
                </Link>
                . Changes here immediately reflect in each tenant&apos;s Studio and vice versa.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTenantActionError(null);
                setEditingTenantApp(null);
                setTenantDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New Tenant OAuth App
            </button>
          </div>

          {tenantActionError && (
            <div className="rounded-lg border border-error/40 bg-error/10 px-4 py-2.5 text-xs text-error">
              {tenantActionError}
            </div>
          )}

          {tenantAppsQuery.isLoading ? (
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low p-6 text-xs text-muted-foreground">
              Loading tenant OAuth apps...
            </div>
          ) : tenantAppsByCustomer.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low p-6 text-center text-xs text-muted-foreground">
              No tenant OAuth apps configured in Studio yet.
            </div>
          ) : (
            <div className="space-y-4">
              {tenantAppsByCustomer.map(([cid, group]) => (
                <div
                  key={cid}
                  className="rounded-xl border border-outline-variant/50 bg-surface-container-low overflow-hidden"
                >
                  <div className="px-4 py-2.5 border-b border-outline-variant/50 bg-surface-container flex items-center justify-between text-xs">
                    <div className="font-semibold text-foreground">
                      {group.customerName}{' '}
                      <span className="font-normal text-muted-foreground">
                        ({group.apps.length})
                      </span>
                    </div>
                    <Link
                      href={`/studio/oauth?customer_id=${encodeURIComponent(cid)}`}
                      className="text-primary hover:underline font-medium"
                    >
                      Open in Studio
                    </Link>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-outline-variant/40 text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2 font-semibold">App Name</th>
                          <th className="px-4 py-2 font-semibold">Provider</th>
                          <th className="px-4 py-2 font-semibold">Client ID</th>
                          <th className="px-4 py-2 font-semibold">Secret</th>
                          <th className="px-4 py-2 font-semibold">PKCE</th>
                          <th className="px-4 py-2 font-semibold">Scopes</th>
                          <th className="px-4 py-2 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/40">
                        {group.apps.map((app) => (
                          <tr key={app.id} className="hover:bg-surface-container/60">
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-foreground">{app.name}</div>
                              <div className="font-mono text-muted-foreground truncate max-w-[240px]">
                                {app.auth_url}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="px-2 py-0.5 rounded-chip bg-primary/10 text-primary font-medium capitalize">
                                {app.provider_preset}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-foreground whitespace-nowrap">
                              {app.client_id_hint}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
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
                            <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                              {app.use_pkce ? 'S256' : 'Off'}
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground max-w-[220px] truncate">
                              {app.scopes || 'default'}
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTenantActionError(null);
                                    setEditingTenantApp(app);
                                    setTenantDrawerOpen(true);
                                  }}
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
                                      deleteTenantAppMut.mutate(app.id);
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
                </div>
              ))}
            </div>
          )}

          <StudioOAuthAppDrawer
            open={tenantDrawerOpen}
            editing={editingTenantApp}
            customers={customers}
            showTenantSelect
            onClose={() => {
              setTenantDrawerOpen(false);
              setEditingTenantApp(null);
            }}
          />
        </div>
      )}
    </section>
  );
}

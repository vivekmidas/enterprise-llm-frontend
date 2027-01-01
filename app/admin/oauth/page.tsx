'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Layers, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { authQueries, customerQueries, studioQueries } from '@/lib/queries';
import { IconMap } from '@/lib/icons';
import StudioOAuthAppDrawer from '@/app/studio/components/StudioOAuthAppDrawer';
import { buildOAuthPresetOptions, resolveOAuthPreset } from '@/app/studio/components/oauthPresets';
import type {
  McpOAuthAppSummary,
  McpOAuthPreset,
  McpOAuthPresetSummary,
} from '@/lib/types/studio';

interface PresetFormState {
  isNew: boolean;
  key: string;
  label: string;
  auth_url: string;
  token_url: string;
  revocation_url: string;
  default_scopes: string;
  use_pkce: boolean;
  hint: string;
  allowed_hosts_text: string;
  is_enabled: boolean;
  sort_order: string;
}

const isValidHttpUrl = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!trimmed || /<[^>]+>/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export default function OAuthTab() {
  const queryClient = useQueryClient();
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingProvider, setEditingProvider] = useState<any | null>(null);
  const [providerPreset, setProviderPreset] = useState<McpOAuthPreset>('custom');
  const [providerTestResult, setProviderTestResult] = useState<{
    ok: boolean;
    message: string;
    scopes_supported: string[];
  } | null>(null);
  const [providerTestError, setProviderTestError] = useState<string | null>(null);
  const [providerFieldErrors, setProviderFieldErrors] = useState<Record<string, string>>({});
  const [tenantDrawerOpen, setTenantDrawerOpen] = useState(false);
  const [editingTenantApp, setEditingTenantApp] = useState<McpOAuthAppSummary | null>(null);
  const [tenantActionError, setTenantActionError] = useState<string | null>(null);
  const [presetForm, setPresetForm] = useState<PresetFormState | null>(null);
  const [presetActionError, setPresetActionError] = useState<string | null>(null);
  const [presetActionNotice, setPresetActionNotice] = useState<string | null>(null);

  const meQuery = useQuery(authQueries.me(true));
  const isSystemAdmin =
    String(meQuery.data?.role || '').toLowerCase() === 'system_admin' ||
    String(meQuery.data?.role_type || '').toLowerCase() === 'system_admin';

  const customersQuery = useQuery({
    ...customerQueries.list(),
    enabled: isSystemAdmin,
  });

  // Enabled DB presets for dropdowns (also include disabled for system_admin preset management).
  const presetsQuery = useQuery({
    ...studioQueries.mcpOAuthPresets(false),
    enabled: Boolean(editingProvider),
  });
  const presets = (presetsQuery.data ?? []) as McpOAuthPresetSummary[];

  const adminPresetsQuery = useQuery({
    ...studioQueries.mcpOAuthPresets(true),
    enabled: isSystemAdmin,
  });
  const adminPresets = (adminPresetsQuery.data ?? []) as McpOAuthPresetSummary[];

  const invalidatePresets = () => {
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-oauth-presets'] });
  };

  const savePresetMut = useMutation({
    mutationFn: async (form: PresetFormState) => {
      const allowedHosts = form.allowed_hosts_text
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean);
      const parsedOrder = Number.parseInt(form.sort_order, 10);
      const sortOrder = Number.isFinite(parsedOrder) ? parsedOrder : 100;
      if (form.isNew) {
        return api.createMcpOAuthPreset({
          key: form.key.trim().toLowerCase(),
          label: form.label.trim(),
          auth_url: form.auth_url.trim(),
          token_url: form.token_url.trim(),
          revocation_url: form.revocation_url.trim(),
          default_scopes: form.default_scopes.trim(),
          use_pkce: form.use_pkce,
          hint: form.hint.trim() || null,
          allowed_hosts: allowedHosts,
          is_enabled: form.is_enabled,
          sort_order: sortOrder,
        });
      }
      return api.updateMcpOAuthPreset(form.key, {
        label: form.label.trim(),
        auth_url: form.auth_url.trim(),
        token_url: form.token_url.trim(),
        revocation_url: form.revocation_url.trim(),
        default_scopes: form.default_scopes.trim(),
        use_pkce: form.use_pkce,
        hint: form.hint.trim() || null,
        allowed_hosts: allowedHosts,
        is_enabled: form.is_enabled,
        sort_order: sortOrder,
      });
    },
    onSuccess: () => {
      setPresetActionError(null);
      setPresetActionNotice('Preset saved. Existing tenant OAuth apps were not modified.');
      setPresetForm(null);
      invalidatePresets();
    },
    onError: (err: any) => {
      setPresetActionError(err?.message || 'Failed to save OAuth preset.');
    },
  });

  const deletePresetMut = useMutation({
    mutationFn: (key: string) => api.deleteMcpOAuthPreset(key),
    onSuccess: () => {
      setPresetActionError(null);
      setPresetActionNotice('Preset deleted. Existing tenant OAuth apps retain their saved settings.');
      invalidatePresets();
    },
    onError: (err: any) => {
      setPresetActionError(err?.message || 'Failed to delete OAuth preset.');
    },
  });

  const seedPresetsMut = useMutation({
    mutationFn: () => api.seedMcpOAuthPresets(),
    onSuccess: (res: any) => {
      setPresetActionError(null);
      setPresetActionNotice(
        res?.seeded
          ? `Restored ${res.seeded} missing default preset(s).`
          : 'All default presets are already present.',
      );
      invalidatePresets();
    },
    onError: (err: any) => {
      setPresetActionError(err?.message || 'Failed to restore default presets.');
    },
  });

  const testProviderMut = useMutation({
    mutationFn: () =>
      api.testMcpOAuthAppConfig({
        auth_url: String(editingProvider?.auth_url || '').trim(),
        token_url: String(editingProvider?.token_url || '').trim(),
        provider_preset: providerPreset,
      }),
    onSuccess: (res) => {
      setProviderTestError(null);
      setProviderTestResult(res);
    },
    onError: (err: any) => {
      setProviderTestResult(null);
      setProviderTestError(err?.message || 'OAuth test connection failed.');
    },
  });

  const clearProviderFieldError = (key: string) => {
    setProviderFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const computeProviderErrors = (mode: 'test' | 'save'): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!editingProvider) return errs;
    if (mode === 'save') {
      if (!String(editingProvider.name || '').trim()) {
        errs.name = 'Provider name (ID) is required.';
      }
      if (!String(editingProvider.label || '').trim()) {
        errs.label = 'Display label is required.';
      }
      if (!String(editingProvider.client_id || '').trim()) {
        errs.client_id = 'Client ID is required.';
      }
      if (!editingProvider.has_client_secret && !String(editingProvider.client_secret || '').trim()) {
        errs.client_secret = 'Client Secret is required.';
      }
      const callbackUrl = String(editingProvider.callback_url || '').trim();
      if (!callbackUrl) {
        errs.callback_url = 'Callback URL is required.';
      } else if (!isValidHttpUrl(callbackUrl)) {
        errs.callback_url = 'Enter a valid Callback URL (replace any <placeholder>).';
      }
    }
    const authUrl = String(editingProvider.auth_url || '').trim();
    if (!authUrl) {
      errs.auth_url = 'Authorization URL is required.';
    } else if (!isValidHttpUrl(authUrl)) {
      errs.auth_url = 'Enter a valid Authorization URL (replace any <placeholder>).';
    }
    const tokenUrl = String(editingProvider.token_url || '').trim();
    if (!tokenUrl) {
      errs.token_url = 'Token URL is required.';
    } else if (!isValidHttpUrl(tokenUrl)) {
      errs.token_url = 'Enter a valid Token URL (replace any <placeholder>).';
    }
    return errs;
  };

  const openProviderModal = (provider: any) => {
    const isNew = !provider?.id;
    const rawName = String(provider?.name || '').toLowerCase();
    const availablePresets = presets.length > 0 ? presets : adminPresets;
    const matchedPreset: McpOAuthPreset = isNew
      ? availablePresets[0]?.key || 'google'
      : availablePresets.some((p) => p.key === rawName)
        ? rawName
        : 'custom';
    const presetDefaults = resolveOAuthPreset(matchedPreset, availablePresets);
    setProviderPreset(matchedPreset);
    setProviderTestResult(null);
    setProviderTestError(null);
    setProviderFieldErrors({});
    if (isNew && presetDefaults) {
      setEditingProvider({
        ...provider,
        auth_url: provider.auth_url || presetDefaults.auth_url,
        token_url: provider.token_url || presetDefaults.token_url,
        default_scopes: provider.default_scopes || presetDefaults.default_scopes,
      });
      return;
    }
    setEditingProvider(provider);
  };

  const applyProviderPreset = (key: McpOAuthPreset) => {
    setProviderPreset(key);
    setProviderTestResult(null);
    setProviderTestError(null);
    setProviderFieldErrors({});
    const match = resolveOAuthPreset(key, presets);
    if (!match) return;
    setEditingProvider((prev: any) => {
      if (!prev) return prev;
      const isNew = !prev.id;
      return {
        ...prev,
        ...(isNew && !String(prev.name || '').trim() && key !== 'custom' ? { name: key } : {}),
        ...(isNew && !String(prev.label || '').trim() && key !== 'custom'
          ? { label: match.label }
          : {}),
        auth_url: match.auth_url,
        token_url: match.token_url,
        default_scopes: match.default_scopes || '',
      };
    });
  };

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
    const errs = computeProviderErrors('save');
    setProviderFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setProviderTestResult(null);
      setProviderTestError('Please fix the highlighted required fields before saving.');
      return;
    }
    setProviderTestError(null);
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
      setProviderTestResult(null);
      setProviderTestError(null);
      setProviderFieldErrors({});
    } catch (err: any) {
      console.error('Failed to save provider:', err);
      setProviderTestResult(null);
      setProviderTestError(err?.message || 'Failed to save provider configuration.');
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
            openProviderModal({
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
                openProviderModal({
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
            {(providerTestError || providerTestResult) && (
              <div className="px-6 pt-3">
                {providerTestError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                  >
                    {providerTestError}
                  </div>
                )}
                {providerTestResult && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 space-y-1"
                  >
                    <div>{providerTestResult.message}</div>
                    {providerTestResult.scopes_supported.length > 0 && (
                      <div className="font-mono break-all">
                        Scopes: {providerTestResult.scopes_supported.slice(0, 12).join(', ')}
                        {providerTestResult.scopes_supported.length > 12
                          ? ` (+${providerTestResult.scopes_supported.length - 12} more)`
                          : ''}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="p-6 grid grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Provider Preset (all URLs editable)
                </label>
                <select
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={providerPreset}
                  onChange={(e) => applyProviderPreset(e.target.value as McpOAuthPreset)}
                >
                  {buildOAuthPresetOptions(presets.length > 0 ? presets : adminPresets, providerPreset).map(
                    (opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ),
                  )}
                </select>
                {(() => {
                  const activePreset = resolveOAuthPreset(
                    providerPreset,
                    presets.length > 0 ? presets : adminPresets,
                  );
                  if (activePreset?.hint) {
                    return <p className="text-xs text-gray-500">{activePreset.hint}</p>;
                  }
                  return null;
                })()}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Provider Name (ID) *
                </label>
                <input
                  required
                  disabled={Boolean(editingProvider.id)}
                  aria-invalid={Boolean(providerFieldErrors.name)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white disabled:bg-gray-50 disabled:text-gray-500 ${
                    providerFieldErrors.name ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.name}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, name: e.target.value });
                    clearProviderFieldError('name');
                  }}
                  placeholder="google"
                />
                {providerFieldErrors.name && (
                  <p className="text-xs text-red-600">{providerFieldErrors.name}</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Display Label *
                </label>
                <input
                  required
                  aria-invalid={Boolean(providerFieldErrors.label)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white ${
                    providerFieldErrors.label ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.label}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, label: e.target.value });
                    clearProviderFieldError('label');
                  }}
                  placeholder="Google / Gmail"
                />
                {providerFieldErrors.label && (
                  <p className="text-xs text-red-600">{providerFieldErrors.label}</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Client ID *
                </label>
                <input
                  required
                  aria-invalid={Boolean(providerFieldErrors.client_id)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white ${
                    providerFieldErrors.client_id ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.client_id || ''}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, client_id: e.target.value });
                    clearProviderFieldError('client_id');
                  }}
                  placeholder="OAuth app client ID"
                />
                {providerFieldErrors.client_id && (
                  <p className="text-xs text-red-600">{providerFieldErrors.client_id}</p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Client Secret {editingProvider.has_client_secret ? '' : '*'}
                </label>
                <input
                  required={!editingProvider.has_client_secret}
                  type="password"
                  aria-invalid={Boolean(providerFieldErrors.client_secret)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white ${
                    providerFieldErrors.client_secret ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.client_secret || ''}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, client_secret: e.target.value });
                    clearProviderFieldError('client_secret');
                  }}
                  placeholder={
                    editingProvider.has_client_secret
                      ? 'Leave blank to keep existing secret'
                      : 'Enter OAuth app client secret'
                  }
                />
                {providerFieldErrors.client_secret && (
                  <p className="text-xs text-red-600">{providerFieldErrors.client_secret}</p>
                )}
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Authorization URL *
                </label>
                <input
                  required
                  aria-invalid={Boolean(providerFieldErrors.auth_url)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white ${
                    providerFieldErrors.auth_url ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.auth_url || ''}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, auth_url: e.target.value });
                    clearProviderFieldError('auth_url');
                  }}
                  placeholder="https://..."
                />
                {providerFieldErrors.auth_url && (
                  <p className="text-xs text-red-600">{providerFieldErrors.auth_url}</p>
                )}
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Token URL *
                </label>
                <input
                  required
                  aria-invalid={Boolean(providerFieldErrors.token_url)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white ${
                    providerFieldErrors.token_url ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.token_url || ''}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, token_url: e.target.value });
                    clearProviderFieldError('token_url');
                  }}
                  placeholder="https://..."
                />
                {providerFieldErrors.token_url && (
                  <p className="text-xs text-red-600">{providerFieldErrors.token_url}</p>
                )}
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Callback URL *
                </label>
                <input
                  required
                  aria-invalid={Boolean(providerFieldErrors.callback_url)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-black bg-white ${
                    providerFieldErrors.callback_url ? 'border-red-500' : 'border-gray-200'
                  }`}
                  value={editingProvider.callback_url || ''}
                  onChange={(e) => {
                    setEditingProvider({ ...editingProvider, callback_url: e.target.value });
                    clearProviderFieldError('callback_url');
                  }}
                  placeholder="https://your-gateway.example.com/api/admin/oauth/callback/google"
                />
                {providerFieldErrors.callback_url && (
                  <p className="text-xs text-red-600">{providerFieldErrors.callback_url}</p>
                )}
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
            <div className="border-t bg-gray-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={testProviderMut.isPending}
                onClick={() => {
                  const errs = computeProviderErrors('test');
                  setProviderFieldErrors(errs);
                  if (Object.keys(errs).length > 0) {
                    setProviderTestResult(null);
                    setProviderTestError('Enter valid Authorization and Token URLs before testing.');
                    return;
                  }
                  testProviderMut.mutate();
                }}
                className="px-4 py-2 text-sm font-semibold text-primary border border-primary/40 bg-primary/10 rounded-lg hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {testProviderMut.isPending ? 'Testing...' : 'Test Connection'}
              </button>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setEditingProvider(null);
                    setProviderTestResult(null);
                    setProviderTestError(null);
                  }}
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
        </div>
      )}
      {/* Central OAuth Provider Presets (DB-backed templates) — system_admin only */}
      {isSystemAdmin && (
        <div className="pt-8 border-t border-outline-variant/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <Layers className="h-5 w-5 text-primary" />
                OAuth Provider Presets (Templates)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Central DB templates copied into new tenant OAuth apps. Editing or deleting a preset
                does <strong>not</strong> modify existing tenant OAuth apps or connections.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={seedPresetsMut.isPending}
                onClick={() => {
                  setPresetActionNotice(null);
                  setPresetActionError(null);
                  seedPresetsMut.mutate();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-low px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-container disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Defaults
              </button>
              <button
                type="button"
                onClick={() => {
                  setPresetActionNotice(null);
                  setPresetActionError(null);
                  setPresetForm({
                    isNew: true,
                    key: '',
                    label: '',
                    auth_url: '',
                    token_url: '',
                    revocation_url: '',
                    default_scopes: '',
                    use_pkce: true,
                    hint: '',
                    allowed_hosts_text: '',
                    is_enabled: true,
                    sort_order: '100',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Preset
              </button>
            </div>
          </div>

          {presetActionError && (
            <div className="rounded-lg border border-error/40 bg-error/10 px-4 py-2.5 text-xs text-error">
              {presetActionError}
            </div>
          )}
          {presetActionNotice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
              {presetActionNotice}
            </div>
          )}

          {adminPresetsQuery.isLoading ? (
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low p-6 text-xs text-muted-foreground">
              Loading OAuth provider presets...
            </div>
          ) : (
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-outline-variant/40 bg-surface-container text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Preset</th>
                      <th className="px-4 py-2 font-semibold">Auth / Token URLs</th>
                      <th className="px-4 py-2 font-semibold">PKCE</th>
                      <th className="px-4 py-2 font-semibold">Allowed Hosts</th>
                      <th className="px-4 py-2 font-semibold">Status</th>
                      <th className="px-4 py-2 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {adminPresets.map((p) => (
                      <tr key={p.key} className="hover:bg-surface-container/60">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-foreground">{p.label}</div>
                          <div className="font-mono text-muted-foreground">{p.key}</div>
                        </td>
                        <td className="px-4 py-2.5 max-w-[300px]">
                          <div className="font-mono text-foreground truncate" title={p.auth_url}>
                            {p.auth_url || '—'}
                          </div>
                          <div className="font-mono text-muted-foreground truncate" title={p.token_url}>
                            {p.token_url || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">
                          {p.use_pkce ? 'S256' : 'Off'}
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground max-w-[200px] truncate">
                          {p.allowed_hosts && p.allowed_hosts.length > 0
                            ? p.allowed_hosts.join(', ')
                            : 'Same domain'}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-chip font-medium ${
                              p.is_enabled !== false
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'bg-secondary text-muted-foreground'
                            }`}
                          >
                            {p.is_enabled !== false ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPresetActionNotice(null);
                                setPresetActionError(null);
                                setPresetForm({
                                  isNew: false,
                                  key: p.key,
                                  label: p.label,
                                  auth_url: p.auth_url || '',
                                  token_url: p.token_url || '',
                                  revocation_url: p.revocation_url || '',
                                  default_scopes: p.default_scopes || '',
                                  use_pkce: Boolean(p.use_pkce),
                                  hint: p.hint || '',
                                  allowed_hosts_text: (p.allowed_hosts || []).join(', '),
                                  is_enabled: p.is_enabled !== false,
                                  sort_order: String(p.sort_order ?? 100),
                                });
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
                                    `Delete preset "${p.label}" (${p.key})? Existing tenant OAuth apps using it will keep their copied URLs and credentials.`,
                                  )
                                ) {
                                  deletePresetMut.mutate(p.key);
                                }
                              }}
                              className="p-1.5 rounded-field border border-error/40 text-error hover:bg-error/10 cursor-pointer"
                              aria-label={`Delete preset ${p.key}`}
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
          )}
        </div>
      )}

      {/* Preset Create/Edit Modal */}
      {presetForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b bg-gray-50 px-4 py-3">
              <h3 className="text-lg font-bold text-black">
                {presetForm.isNew ? 'Add OAuth Provider Preset' : `Edit Preset: ${presetForm.key}`}
              </h3>
              <button
                type="button"
                onClick={() => setPresetForm(null)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <IconMap.X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto text-sm">
              {presetActionError && (
                <div className="col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {presetActionError}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Preset Key *</label>
                <input
                  required
                  disabled={!presetForm.isNew}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white disabled:bg-gray-50 disabled:text-gray-500 font-mono"
                  value={presetForm.key}
                  onChange={(e) => setPresetForm({ ...presetForm, key: e.target.value })}
                  placeholder="salesforce"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Display Label *</label>
                <input
                  required
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={presetForm.label}
                  onChange={(e) => setPresetForm({ ...presetForm, label: e.target.value })}
                  placeholder="Salesforce"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Authorization URL Template
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white font-mono"
                  value={presetForm.auth_url}
                  onChange={(e) => setPresetForm({ ...presetForm, auth_url: e.target.value })}
                  placeholder="https://login.salesforce.com/services/oauth2/authorize"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Token URL Template
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white font-mono"
                  value={presetForm.token_url}
                  onChange={(e) => setPresetForm({ ...presetForm, token_url: e.target.value })}
                  placeholder="https://login.salesforce.com/services/oauth2/token"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Revocation URL Template (optional)
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white font-mono"
                  value={presetForm.revocation_url}
                  onChange={(e) => setPresetForm({ ...presetForm, revocation_url: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Default Scopes</label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={presetForm.default_scopes}
                  onChange={(e) => setPresetForm({ ...presetForm, default_scopes: e.target.value })}
                  placeholder="openid email"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Allowed Hosts (comma-separated, optional)
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white font-mono"
                  value={presetForm.allowed_hosts_text}
                  onChange={(e) =>
                    setPresetForm({ ...presetForm, allowed_hosts_text: e.target.value })
                  }
                  placeholder="Leave blank to enforce same base domain"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">
                  Helper Hint (shown under dropdown)
                </label>
                <input
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={presetForm.hint}
                  onChange={(e) => setPresetForm({ ...presetForm, hint: e.target.value })}
                  placeholder="Optional guidance for tenant admins"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase">Sort Order</label>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-black bg-white"
                  value={presetForm.sort_order}
                  onChange={(e) => setPresetForm({ ...presetForm, sort_order: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-4 pt-5">
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={presetForm.use_pkce}
                    onChange={(e) => setPresetForm({ ...presetForm, use_pkce: e.target.checked })}
                  />
                  Use PKCE (S256)
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={presetForm.is_enabled}
                    onChange={(e) => setPresetForm({ ...presetForm, is_enabled: e.target.checked })}
                  />
                  Enabled
                </label>
              </div>
            </div>
            <div className="border-t bg-gray-50 px-4 py-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPresetForm(null)}
                className="px-4 py-2 text-sm font-semibold text-gray-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savePresetMut.isPending || !presetForm.key.trim() || !presetForm.label.trim()}
                onClick={() => savePresetMut.mutate(presetForm)}
                className="bg-primary px-6 py-2 text-sm font-bold text-primary-foreground rounded-lg shadow-md hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                {savePresetMut.isPending
                  ? 'Saving...'
                  : presetForm.isNew
                    ? 'Create Preset'
                    : 'Update Preset'}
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

'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import type {
  McpOAuthAppSummary,
  McpOAuthPreset,
  McpOAuthPresetSummary,
} from '@/lib/types/studio';
import { buildOAuthPresetOptions, resolveOAuthPreset } from './oauthPresets';
import { useModalFocus } from './useModalFocus';

interface StudioMcpOAuthAppsDrawerProps {
  open: boolean;
  selectedCustomerId?: string | null;
  onClose: () => void;
}

export default function StudioMcpOAuthAppsDrawer({
  open,
  selectedCustomerId,
  onClose,
}: StudioMcpOAuthAppsDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const queryClient = useQueryClient();
  const { customers, isSystemAdmin } = useStudio();
  const [editing, setEditing] = useState<McpOAuthAppSummary | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [targetCustomerId, setTargetCustomerId] = useState('');
  const [name, setName] = useState('');
  const [preset, setPreset] = useState<McpOAuthPreset>('google');
  const [authUrl, setAuthUrl] = useState('https://accounts.google.com/o/oauth2/v2/auth');
  const [tokenUrl, setTokenUrl] = useState('https://oauth2.googleapis.com/token');
  const [revocationUrl, setRevocationUrl] = useState('https://oauth2.googleapis.com/revoke');
  const [scopes, setScopes] = useState('openid email https://www.googleapis.com/auth/gmail.readonly');
  const [usePkce, setUsePkce] = useState(true);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [issuer, setIssuer] = useState('');
  const [audience, setAudience] = useState('');
  const [jwksUrl, setJwksUrl] = useState('');
  const [introspectionUrl, setIntrospectionUrl] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; scopes_supported: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || editing) return;
    if (selectedCustomerId && selectedCustomerId !== 'all') {
      setTargetCustomerId(selectedCustomerId);
    } else if (!targetCustomerId && customers.length > 0) {
      setTargetCustomerId(customers[0].id);
    }
  }, [open, editing, selectedCustomerId, customers, targetCustomerId]);

  const presetsQuery = useQuery({
    ...studioQueries.mcpOAuthPresets(),
    enabled: open,
  });
  const appsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(selectedCustomerId),
    enabled: open,
  });

  const presets = (presetsQuery.data ?? []) as McpOAuthPresetSummary[];
  const apps = (appsQuery.data?.items ?? []) as McpOAuthAppSummary[];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-oauth-apps'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
  };

  const resetForm = (app?: McpOAuthAppSummary) => {
    setError(null);
    setTestResult(null);
    setClientId('');
    setClientSecret('');
    if (app) {
      setEditing(app);
      setName(app.name);
      setPreset(app.provider_preset);
      setAuthUrl(app.auth_url);
      setTokenUrl(app.token_url);
      setRevocationUrl(app.revocation_url || '');
      setScopes(app.scopes || '');
      setUsePkce(app.use_pkce);
      setIssuer(app.issuer || '');
      setAudience(app.audience || '');
      setJwksUrl(app.jwks_url || '');
      setIntrospectionUrl(app.introspection_url || '');
    } else {
      setEditing(null);
      setName('');
      const google = presets.find((p) => p.key === 'google');
      setPreset('google');
      setAuthUrl(google?.auth_url || 'https://accounts.google.com/o/oauth2/v2/auth');
      setTokenUrl(google?.token_url || 'https://oauth2.googleapis.com/token');
      setRevocationUrl(google?.revocation_url || 'https://oauth2.googleapis.com/revoke');
      setScopes(google?.default_scopes || 'openid email https://www.googleapis.com/auth/gmail.readonly');
      setUsePkce(google?.use_pkce ?? true);
      setIssuer('');
      setAudience('');
      setJwksUrl('');
      setIntrospectionUrl('');
    }
    setShowForm(true);
  };

  const applyPreset = (key: McpOAuthPreset) => {
    setPreset(key);
    const match = resolveOAuthPreset(key, presets);
    if (!match) return;
    setAuthUrl(match.auth_url);
    setTokenUrl(match.token_url);
    setRevocationUrl(match.revocation_url || '');
    setScopes(match.default_scopes || '');
    setUsePkce(match.use_pkce);
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      if (editing) {
        return api.updateMcpOAuthApp(editing.id, {
          name: name.trim(),
          provider_preset: preset,
          auth_url: authUrl.trim(),
          token_url: tokenUrl.trim(),
          revocation_url: revocationUrl.trim() || null,
          scopes: scopes.trim() || null,
          use_pkce: usePkce,
          issuer: issuer.trim() || null,
          audience: audience.trim() || null,
          jwks_url: jwksUrl.trim() || null,
          introspection_url: introspectionUrl.trim() || null,
          ...(clientId.trim() ? { client_id: clientId.trim() } : {}),
          ...(clientSecret.trim() ? { client_secret: clientSecret.trim() } : {}),
        });
      }
      return api.createMcpOAuthApp({
        customer_id:
          targetCustomerId ||
          (selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined),
        name: name.trim(),
        provider_preset: preset,
        auth_url: authUrl.trim(),
        token_url: tokenUrl.trim(),
        revocation_url: revocationUrl.trim() || null,
        scopes: scopes.trim() || null,
        use_pkce: usePkce,
        issuer: issuer.trim() || null,
        audience: audience.trim() || null,
        jwks_url: jwksUrl.trim() || null,
        introspection_url: introspectionUrl.trim() || null,
        client_id: clientId.trim(),
        client_secret: clientSecret.trim() || null,
      });
    },
    onSuccess: () => {
      setShowForm(false);
      setEditing(null);
      setError(null);
      invalidate();
    },
    onError: (err: any) => setError(err?.message || 'Failed to save OAuth app.'),
  });

  const testMut = useMutation({
    mutationFn: () =>
      api.testMcpOAuthAppConfig({
        auth_url: authUrl.trim(),
        token_url: tokenUrl.trim(),
        issuer: issuer.trim() || null,
        jwks_url: jwksUrl.trim() || null,
        introspection_url: introspectionUrl.trim() || null,
        provider_preset: preset,
      }),
    onSuccess: (res) => {
      setError(null);
      setTestResult(res);
      if (res.discovered_issuer && !issuer.trim()) setIssuer(res.discovered_issuer);
      if (res.discovered_jwks_url && !jwksUrl.trim()) setJwksUrl(res.discovered_jwks_url);
    },
    onError: (err: any) => {
      setTestResult(null);
      setError(err?.message || 'OAuth test connection failed.');
    },
  });

  const deleteMut = useMutation({
    mutationFn: (appId: string) => api.deleteMcpOAuthApp(appId),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (err: any) => setError(err?.message || 'Failed to delete OAuth app.'),
  });

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="MCP OAuth apps"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full md:w-1/2 bg-card text-card-foreground border-l border-border h-full flex flex-col">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-primary" />
              Tenant OAuth 2.0 Apps
            </h2>
            <p className="text-xs text-muted-foreground">
              Save multiple named clientId/clientSecret configs per tenant.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close OAuth apps drawer"
            className="p-1.5 rounded-field hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {error && (
            <div className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error">
              {error}
            </div>
          )}

          {!showForm && (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                Callback URL:{' '}
                <span className="font-mono text-foreground">/api/studio/mcp-servers/oauth/callback</span>
              </span>
              <button
                type="button"
                onClick={() => resetForm()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New OAuth App
              </button>
            </div>
          )}

          {showForm ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMut.mutate();
              }}
              className="rounded-field border border-border bg-background p-4 space-y-3"
            >
              <div className="font-semibold text-foreground">
                {editing ? `Edit "${editing.name}"` : 'New Named OAuth App'}
              </div>

              {!editing && isSystemAdmin && (
                <label className="block space-y-1">
                  <span className="font-medium">Tenant *</span>
                  <select
                    required
                    value={targetCustomerId}
                    onChange={(e) => setTargetCustomerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-field border border-border bg-card"
                  >
                    <option value="">Select tenant...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block space-y-1">
                <span className="font-medium">App Name</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Support Gmail App"
                  className="w-full px-3 py-2 rounded-field border border-border bg-card"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Provider Preset (all URLs editable)</span>
                <select
                  value={preset}
                  onChange={(e) => applyPreset(e.target.value as McpOAuthPreset)}
                  className="w-full px-3 py-2 rounded-field border border-border bg-card"
                >
                  {buildOAuthPresetOptions(presets, preset).map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {(() => {
                  const activePreset = resolveOAuthPreset(preset, presets);
                  if (activePreset?.hint) {
                    return <p className="text-xs text-muted-foreground">{activePreset.hint}</p>;
                  }
                  return null;
                })()}
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Client ID</span>
                <input
                  required={!editing}
                  name="oauth_client_id"
                  autoComplete="off"
                  data-lpignore="true"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder={editing ? `${editing.client_id_hint} — leave blank to keep` : 'Paste client_id'}
                  className="w-full px-3 py-2 rounded-field border border-border bg-card font-mono"
                />
                {editing && (
                  <p className="text-xs text-muted-foreground">
                    Changing client_id invalidates existing tokens (Requires re-auth).
                  </p>
                )}
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Client Secret (optional for public PKCE)</span>
                <input
                  type="password"
                  name="oauth_client_secret"
                  autoComplete="new-password"
                  data-lpignore="true"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={editing?.has_client_secret ? 'Secret set — leave blank to keep' : 'Paste client_secret'}
                  className="w-full px-3 py-2 rounded-field border border-border bg-card font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Authorization URL</span>
                <input
                  required
                  value={authUrl}
                  onChange={(e) => setAuthUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-field border border-border bg-card font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Token URL</span>
                <input
                  required
                  value={tokenUrl}
                  onChange={(e) => setTokenUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-field border border-border bg-card font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Revocation URL (optional)</span>
                <input
                  value={revocationUrl}
                  onChange={(e) => setRevocationUrl(e.target.value)}
                  placeholder="https://oauth2.googleapis.com/revoke"
                  className="w-full px-3 py-2 rounded-field border border-border bg-card font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Scopes</span>
                <input
                  value={scopes}
                  onChange={(e) => setScopes(e.target.value)}
                  placeholder="openid email https://www.googleapis.com/auth/gmail.readonly"
                  className="w-full px-3 py-2 rounded-field border border-border bg-card font-mono"
                />
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={usePkce}
                  onChange={(e) => setUsePkce(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Use PKCE (S256) — recommended</span>
              </label>

              <div className="pt-2 border-t border-border space-y-2.5">
                <div className="font-medium text-foreground">
                  Inbound Validation (optional — for Gateway-hosted MCP servers)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-muted-foreground">Issuer</span>
                    <input
                      value={issuer}
                      onChange={(e) => setIssuer(e.target.value)}
                      placeholder="https://accounts.google.com"
                      className="w-full px-2.5 py-1.5 rounded-field border border-border bg-card font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-muted-foreground">Audience</span>
                    <input
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      placeholder="api://my-mcp-server"
                      className="w-full px-2.5 py-1.5 rounded-field border border-border bg-card font-mono"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-muted-foreground">JWKS URL (JWT validation)</span>
                  <input
                    value={jwksUrl}
                    onChange={(e) => setJwksUrl(e.target.value)}
                    placeholder="Auto-filled on Test Connection if provider supports OIDC"
                    className="w-full px-2.5 py-1.5 rounded-field border border-border bg-card font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-muted-foreground">Introspection URL (opaque tokens, optional)</span>
                  <input
                    value={introspectionUrl}
                    onChange={(e) => setIntrospectionUrl(e.target.value)}
                    placeholder="https://idp.example.com/oauth2/introspect"
                    className="w-full px-2.5 py-1.5 rounded-field border border-border bg-card font-mono"
                  />
                </label>
              </div>

              {testResult && (
                <div className="rounded-field border border-primary/40 bg-primary/10 p-2.5 text-primary space-y-1">
                  <div>{testResult.message}</div>
                  {testResult.scopes_supported.length > 0 && (
                    <div className="font-mono text-[11px] break-all">
                      Scopes: {testResult.scopes_supported.slice(0, 12).join(', ')}
                      {testResult.scopes_supported.length > 12 ? ` (+${testResult.scopes_supported.length - 12} more)` : ''}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={!authUrl.trim() || !tokenUrl.trim() || testMut.isPending}
                  onClick={() => testMut.mutate()}
                  className="px-3 py-1.5 rounded-field border border-primary/40 bg-primary/10 text-primary font-semibold hover:bg-primary/20 disabled:opacity-50 cursor-pointer"
                >
                  {testMut.isPending ? 'Testing...' : 'Test Connection'}
                </button>
                <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditing(null);
                    setError(null);
                  }}
                  className="px-3 py-1.5 rounded-field border border-border hover:bg-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMut.isPending}
                  className="px-3.5 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saveMut.isPending ? 'Saving...' : editing ? 'Save Changes' : 'Create OAuth App'}
                </button>
                </div>
              </div>
            </form>
          ) : appsQuery.isLoading ? (
            <p className="text-muted-foreground">Loading OAuth apps...</p>
          ) : apps.length === 0 ? (
            <div className="rounded-card border border-dashed border-border p-6 text-center space-y-2">
              <div className="font-semibold text-foreground">No OAuth apps configured yet</div>
              <p className="text-muted-foreground">
                Add a named OAuth app (e.g., Gmail / Google Workspace) to connect external MCP servers via browser sign-in.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {apps.map((app) => (
                <div
                  key={app.id}
                  className="rounded-field border border-border bg-background p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-foreground">{app.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-xs capitalize">
                        {app.provider_preset}
                      </span>
                      {app.use_pkce && (
                        <span className="px-1.5 py-0.5 rounded border border-border text-xs">
                          PKCE
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-xs text-muted-foreground">
                      Client ID: {app.client_id_hint} · Secret: {app.has_client_secret ? 'set' : 'none'}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      Scopes: {app.scopes || 'default'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => resetForm(app)}
                      className="px-2 py-1 rounded border border-border hover:bg-secondary cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete OAuth app "${app.name}"? Connected servers using it will require re-auth.`)) {
                          deleteMut.mutate(app.id);
                        }
                      }}
                      className="p-1.5 rounded border border-error/40 text-error hover:bg-error/10 cursor-pointer"
                      aria-label={`Delete ${app.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

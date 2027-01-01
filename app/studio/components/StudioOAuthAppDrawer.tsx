'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import type {
  McpOAuthAppSummary,
  McpOAuthPreset,
  McpOAuthPresetSummary,
} from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';
import { buildOAuthPresetOptions, resolveOAuthPreset } from './oauthPresets';

export interface OAuthTenantOption {
  id: string;
  name: string;
}

interface StudioOAuthAppDrawerProps {
  open: boolean;
  editing: McpOAuthAppSummary | null;
  defaultCustomerId?: string | null;
  customers?: OAuthTenantOption[];
  showTenantSelect?: boolean;
  onClose: () => void;
}

export default function StudioOAuthAppDrawer({
  open,
  editing,
  defaultCustomerId,
  customers = [],
  showTenantSelect = false,
  onClose,
}: StudioOAuthAppDrawerProps) {
  const queryClient = useQueryClient();
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);

  const [targetCustomerId, setTargetCustomerId] = useState('');
  const [name, setName] = useState('');
  const [preset, setPreset] = useState<McpOAuthPreset>('google');
  const [authUrl, setAuthUrl] = useState('https://accounts.google.com/o/oauth2/v2/auth');
  const [tokenUrl, setTokenUrl] = useState('https://oauth2.googleapis.com/token');
  const [revocationUrl, setRevocationUrl] = useState('https://oauth2.googleapis.com/revoke');
  const [scopes, setScopes] = useState(
    'openid email https://www.googleapis.com/auth/gmail.readonly',
  );
  const [usePkce, setUsePkce] = useState(true);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [issuer, setIssuer] = useState('');
  const [audience, setAudience] = useState('');
  const [jwksUrl, setJwksUrl] = useState('');
  const [introspectionUrl, setIntrospectionUrl] = useState('');
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    scopes_supported: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isValidUrl = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed || /<[^>]+>/.test(trimmed)) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const computeErrors = (mode: 'test' | 'save'): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (mode === 'save' && !name.trim()) {
      errs.name = 'App name is required.';
    }
    const needsClientId = !editing;
    if (needsClientId && !clientId.trim()) {
      errs.clientId = 'Client ID is required.';
    }
    const needsClientSecret = !usePkce && !(editing && editing.has_client_secret);
    if (needsClientSecret && !clientSecret.trim()) {
      errs.clientSecret = 'Client Secret is required when PKCE is disabled.';
    }
    if (!authUrl.trim()) {
      errs.authUrl = 'Authorization URL is required.';
    } else if (!isValidUrl(authUrl)) {
      errs.authUrl = 'Enter a valid Authorization URL (replace any <placeholder>).';
    }
    if (!tokenUrl.trim()) {
      errs.tokenUrl = 'Token URL is required.';
    } else if (!isValidUrl(tokenUrl)) {
      errs.tokenUrl = 'Enter a valid Token URL (replace any <placeholder>).';
    }
    if (mode === 'save' && revocationUrl.trim() && !isValidUrl(revocationUrl)) {
      errs.revocationUrl = 'Enter a valid Revocation URL.';
    }
    if (issuer.trim() && !isValidUrl(issuer)) {
      errs.issuer = 'Enter a valid Issuer URL.';
    }
    if (jwksUrl.trim() && !isValidUrl(jwksUrl)) {
      errs.jwksUrl = 'Enter a valid JWKS URL.';
    }
    if (introspectionUrl.trim() && !isValidUrl(introspectionUrl)) {
      errs.introspectionUrl = 'Enter a valid Introspection URL.';
    }
    return errs;
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const canRunTest = Object.keys(computeErrors('test')).length === 0;

  const presetsQuery = useQuery({
    ...studioQueries.mcpOAuthPresets(),
    enabled: open,
  });
  const presets = (presetsQuery.data ?? []) as McpOAuthPresetSummary[];

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFieldErrors({});
    setTestResult(null);
    setClientId('');
    setClientSecret('');
    if (editing) {
      setTargetCustomerId(editing.customer_id);
      setName(editing.name);
      setPreset(editing.provider_preset);
      setAuthUrl(editing.auth_url);
      setTokenUrl(editing.token_url);
      setRevocationUrl(editing.revocation_url || '');
      setScopes(editing.scopes || '');
      setUsePkce(editing.use_pkce);
      setIssuer(editing.issuer || '');
      setAudience(editing.audience || '');
      setJwksUrl(editing.jwks_url || '');
      setIntrospectionUrl(editing.introspection_url || '');
    } else {
      const initialCid =
        defaultCustomerId && defaultCustomerId !== 'all'
          ? defaultCustomerId
          : customers[0]?.id || '';
      setTargetCustomerId(initialCid);
      setName('');
      const google = resolveOAuthPreset('google', presets);
      setPreset('google');
      setAuthUrl(google?.auth_url || '');
      setTokenUrl(google?.token_url || '');
      setRevocationUrl(google?.revocation_url || '');
      setScopes(google?.default_scopes || '');
      setUsePkce(google?.use_pkce ?? true);
      setIssuer('');
      setAudience('');
      setJwksUrl('');
      setIntrospectionUrl('');
    }
    // Intentionally exclude `presets` so async preset fetch doesn't wipe in-progress edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultCustomerId, customers]);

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
          (defaultCustomerId && defaultCustomerId !== 'all' ? defaultCustomerId : undefined),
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
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-oauth-apps'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
      onClose();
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

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? `Edit ${editing.name}` : 'New OAuth App'}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full md:w-[540px] max-w-full bg-card text-card-foreground border-l border-border h-full flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-primary" />
              {editing ? `Edit "${editing.name}"` : 'New Named OAuth App'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Client secrets are encrypted at rest and never returned in full after saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close OAuth app drawer"
            className="p-1.5 rounded-field hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(error || testResult) && (
          <div className="px-6 pt-3 text-xs space-y-2">
            {error && (
              <div
                role="alert"
                className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error"
              >
                {error}
              </div>
            )}
            {testResult && (
              <div
                role="status"
                className="rounded-field border border-primary/40 bg-primary/10 p-2.5 text-primary space-y-1"
              >
                <div>{testResult.message}</div>
                {testResult.scopes_supported.length > 0 && (
                  <div className="font-mono text-xs break-all">
                    Scopes: {testResult.scopes_supported.slice(0, 12).join(', ')}
                    {testResult.scopes_supported.length > 12
                      ? ` (+${testResult.scopes_supported.length - 12} more)`
                      : ''}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const errs = computeErrors('save');
            setFieldErrors(errs);
            if (Object.keys(errs).length > 0) return;
            saveMut.mutate();
          }}
          className="flex-1 overflow-y-auto p-6 space-y-3.5 text-xs"
        >

          {!editing && showTenantSelect && (
            <label className="block space-y-1">
              <span className="font-medium text-foreground">Tenant *</span>
              <select
                required
                value={targetCustomerId}
                onChange={(e) => setTargetCustomerId(e.target.value)}
                className="w-full px-3 py-2 rounded-field border border-border bg-background"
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
            <span className="font-medium text-foreground">App Name *</span>
            <input
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError('name');
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              placeholder="e.g., Support Gmail App"
              className={`w-full px-3 py-2 rounded-field border bg-background ${
                fieldErrors.name ? 'border-error' : 'border-border'
              }`}
            />
            {fieldErrors.name && <p className="text-xs text-error">{fieldErrors.name}</p>}
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Provider Preset (all URLs editable)</span>
            <select
              value={preset}
              onChange={(e) => applyPreset(e.target.value as McpOAuthPreset)}
              className="w-full px-3 py-2 rounded-field border border-border bg-background"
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
            <span className="font-medium text-foreground">Client ID {editing ? '' : '*'}</span>
            <input
              required={!editing}
              name="oauth_client_id"
              autoComplete="off"
              data-lpignore="true"
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                clearFieldError('clientId');
              }}
              aria-invalid={Boolean(fieldErrors.clientId)}
              placeholder={
                editing ? `${editing.client_id_hint} — leave blank to keep` : 'Paste client_id'
              }
              className={`w-full px-3 py-2 rounded-field border bg-background font-mono ${
                fieldErrors.clientId ? 'border-error' : 'border-border'
              }`}
            />
            {fieldErrors.clientId && <p className="text-xs text-error">{fieldErrors.clientId}</p>}
            {editing && (
              <p className="text-xs text-muted-foreground">
                Changing client_id invalidates existing tokens (requires re-auth).
              </p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">
              Client Secret {!usePkce && !(editing && editing.has_client_secret) ? '*' : '(optional for public PKCE)'}
            </span>
            <input
              type="password"
              name="oauth_client_secret"
              autoComplete="new-password"
              data-lpignore="true"
              value={clientSecret}
              onChange={(e) => {
                setClientSecret(e.target.value);
                clearFieldError('clientSecret');
              }}
              aria-invalid={Boolean(fieldErrors.clientSecret)}
              placeholder={
                editing?.has_client_secret
                  ? 'Secret set — leave blank to keep'
                  : 'Paste client_secret'
              }
              className={`w-full px-3 py-2 rounded-field border bg-background font-mono ${
                fieldErrors.clientSecret ? 'border-error' : 'border-border'
              }`}
            />
            {fieldErrors.clientSecret && (
              <p className="text-xs text-error">{fieldErrors.clientSecret}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Authorization URL *</span>
            <input
              required
              value={authUrl}
              onChange={(e) => {
                setAuthUrl(e.target.value);
                clearFieldError('authUrl');
              }}
              aria-invalid={Boolean(fieldErrors.authUrl)}
              className={`w-full px-3 py-2 rounded-field border bg-background font-mono ${
                fieldErrors.authUrl ? 'border-error' : 'border-border'
              }`}
            />
            {fieldErrors.authUrl && <p className="text-xs text-error">{fieldErrors.authUrl}</p>}
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Token URL *</span>
            <input
              required
              value={tokenUrl}
              onChange={(e) => {
                setTokenUrl(e.target.value);
                clearFieldError('tokenUrl');
              }}
              aria-invalid={Boolean(fieldErrors.tokenUrl)}
              className={`w-full px-3 py-2 rounded-field border bg-background font-mono ${
                fieldErrors.tokenUrl ? 'border-error' : 'border-border'
              }`}
            />
            {fieldErrors.tokenUrl && <p className="text-xs text-error">{fieldErrors.tokenUrl}</p>}
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Revocation URL (optional)</span>
            <input
              value={revocationUrl}
              onChange={(e) => setRevocationUrl(e.target.value)}
              placeholder="https://idp.example.com/oauth2/revoke"
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Default Scopes</span>
            <input
              value={scopes}
              onChange={(e) => setScopes(e.target.value)}
              placeholder="openid email https://www.googleapis.com/auth/gmail.readonly"
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <label className="flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={usePkce}
              onChange={(e) => setUsePkce(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>Use PKCE (S256) — recommended</span>
          </label>

          <div className="pt-3 border-t border-border space-y-2.5">
            <div className="font-medium text-foreground">
              Inbound Validation (optional — for Gateway-hosted MCP servers)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-muted-foreground">Issuer</span>
                <input
                  value={issuer}
                  onChange={(e) => {
                    setIssuer(e.target.value);
                    clearFieldError('issuer');
                  }}
                  aria-invalid={Boolean(fieldErrors.issuer)}
                  placeholder="https://idp.example.com"
                  className={`w-full px-2.5 py-1.5 rounded-field border bg-background font-mono ${
                    fieldErrors.issuer ? 'border-error' : 'border-border'
                  }`}
                />
                {fieldErrors.issuer && <p className="text-xs text-error">{fieldErrors.issuer}</p>}
              </label>
              <label className="block space-y-1">
                <span className="text-muted-foreground">Audience</span>
                <input
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="api://my-mcp-server"
                  className="w-full px-2.5 py-1.5 rounded-field border border-border bg-background font-mono"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-muted-foreground">JWKS URL (JWT validation)</span>
              <input
                value={jwksUrl}
                onChange={(e) => setJwksUrl(e.target.value)}
                placeholder="Auto-filled on Test Connection if provider supports OIDC"
                className="w-full px-2.5 py-1.5 rounded-field border border-border bg-background font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-muted-foreground">Introspection URL (opaque tokens, optional)</span>
              <input
                value={introspectionUrl}
                onChange={(e) => setIntrospectionUrl(e.target.value)}
                placeholder="https://idp.example.com/oauth2/introspect"
                className="w-full px-2.5 py-1.5 rounded-field border border-border bg-background font-mono"
              />
            </label>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-2 pt-4 border-t border-border">
            <button
              type="button"
              disabled={!canRunTest || testMut.isPending}
              title={!canRunTest ? 'Fill required Client ID, Client Secret (if PKCE off), and valid URLs first.' : undefined}
              onClick={() => {
                const errs = computeErrors('test');
                setFieldErrors(errs);
                if (Object.keys(errs).length > 0) return;
                testMut.mutate();
              }}
              className="px-3 py-1.5 rounded-field border border-primary/40 bg-primary/10 text-primary font-semibold hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {testMut.isPending ? 'Testing...' : 'Test Connection'}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-field border border-border hover:bg-secondary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveMut.isPending}
                className="px-4 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {saveMut.isPending
                  ? 'Saving...'
                  : editing
                    ? 'Save Changes'
                    : 'Create OAuth App'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

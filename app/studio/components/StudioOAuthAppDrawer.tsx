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
  const [error, setError] = useState<string | null>(null);

  const presetsQuery = useQuery({
    ...studioQueries.mcpOAuthPresets(),
    enabled: open,
  });
  const presets = (presetsQuery.data ?? []) as McpOAuthPresetSummary[];

  useEffect(() => {
    if (!open) return;
    setError(null);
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
    } else {
      const initialCid =
        defaultCustomerId && defaultCustomerId !== 'all'
          ? defaultCustomerId
          : customers[0]?.id || '';
      setTargetCustomerId(initialCid);
      setName('');
      const google = presets.find((p) => p.key === 'google');
      setPreset('google');
      setAuthUrl(google?.auth_url || 'https://accounts.google.com/o/oauth2/v2/auth');
      setTokenUrl(google?.token_url || 'https://oauth2.googleapis.com/token');
      setRevocationUrl(google?.revocation_url || 'https://oauth2.googleapis.com/revoke');
      setScopes(
        google?.default_scopes || 'openid email https://www.googleapis.com/auth/gmail.readonly',
      );
      setUsePkce(google?.use_pkce ?? true);
    }
    // Intentionally exclude `presets` so async preset fetch doesn't wipe in-progress edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, defaultCustomerId, customers]);

  const applyPreset = (key: McpOAuthPreset) => {
    setPreset(key);
    const match = presets.find((p) => p.key === key);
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
          className="flex-1 overflow-y-auto p-6 space-y-3.5 text-xs"
        >
          {error && (
            <div
              role="alert"
              className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error"
            >
              {error}
            </div>
          )}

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
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Support Gmail App"
              className="w-full px-3 py-2 rounded-field border border-border bg-background"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Provider Preset</span>
            <select
              value={preset}
              onChange={(e) => applyPreset(e.target.value as McpOAuthPreset)}
              className="w-full px-3 py-2 rounded-field border border-border bg-background"
            >
              <option value="google">Google / Workspace</option>
              <option value="microsoft">Microsoft / Entra ID</option>
              <option value="github">GitHub</option>
              <option value="custom">Custom OAuth 2.0</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Client ID {editing ? '' : '*'}</span>
            <input
              required={!editing}
              name="oauth_client_id"
              autoComplete="off"
              data-lpignore="true"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder={
                editing ? `${editing.client_id_hint} — leave blank to keep` : 'Paste client_id'
              }
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
            {editing && (
              <p className="text-xs text-muted-foreground">
                Changing client_id invalidates existing tokens (requires re-auth).
              </p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">
              Client Secret (optional for public PKCE)
            </span>
            <input
              type="password"
              name="oauth_client_secret"
              autoComplete="new-password"
              data-lpignore="true"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={
                editing?.has_client_secret
                  ? 'Secret set — leave blank to keep'
                  : 'Paste client_secret'
              }
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Authorization URL *</span>
            <input
              required
              value={authUrl}
              onChange={(e) => setAuthUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Token URL *</span>
            <input
              required
              value={tokenUrl}
              onChange={(e) => setTokenUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-foreground">Revocation URL (optional)</span>
            <input
              value={revocationUrl}
              onChange={(e) => setRevocationUrl(e.target.value)}
              placeholder="https://oauth2.googleapis.com/revoke"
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

          <div className="flex justify-end gap-2 pt-4 border-t border-border">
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
        </form>
      </div>
    </div>
  );
}

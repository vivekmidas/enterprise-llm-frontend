'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import type { McpAuthMode, McpAuthType, McpOAuthAppSummary, McpServerSummary } from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioMcpOverrideDrawerProps {
  server: McpServerSummary | null;
  selectedCustomerId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function StudioMcpOverrideDrawer({
  server,
  selectedCustomerId,
  onClose,
  onSaved,
}: StudioMcpOverrideDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(server), onClose);
  const [tenantEnabled, setTenantEnabled] = useState(false);
  const [authMode, setAuthMode] = useState<McpAuthMode>('inherit');
  const [authType, setAuthType] = useState<McpAuthType>('bearer');
  const [authHeaderName, setAuthHeaderName] = useState('X-API-Key');
  const [authSecret, setAuthSecret] = useState('');
  const [oauthAppId, setOauthAppId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const oauthAppsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(selectedCustomerId),
    enabled: Boolean(server) && authMode === 'override' && authType === 'oauth2',
  });
  const oauthApps = (oauthAppsQuery.data?.items ?? []) as McpOAuthAppSummary[];

  useEffect(() => {
    if (!server) return;
    setError(null);
    setTenantEnabled(Boolean(server.tenant_enabled));
    setAuthMode((server.auth_mode || 'inherit') as McpAuthMode);
    setAuthType((server.override_auth_type || server.auth_type || 'bearer') as McpAuthType);
    setAuthHeaderName(server.override_auth_header_name || server.auth_header_name || 'X-API-Key');
    setOauthAppId(server.override_oauth_app_id || '');
    setAuthSecret('');
  }, [server]);

  if (!server) return null;

  const hostLabel = (() => {
    try {
      return new URL(server.endpoint_url).hostname;
    } catch {
      return server.endpoint_url;
    }
  })();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.upsertMcpServerOverride(server.id, {
        customer_id: selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
        is_enabled: tenantEnabled,
        auth_mode: authMode,
        ...(authMode === 'override'
          ? {
              auth_type: authType,
              auth_header_name: authType === 'api_key_header' ? authHeaderName.trim() || 'X-API-Key' : null,
              ...(authType === 'oauth2' ? { oauth_app_id: oauthAppId || null } : {}),
              ...(authType !== 'none' && authType !== 'oauth2' && authSecret.trim() ? { auth_secret: authSecret.trim() } : {}),
            }
          : {}),
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save tenant override.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Tenant override for ${server.name}`}
    >
      <div className="fixed inset-0 bg-foreground/40 backdrop-blur-xs" onClick={onClose} />
      <form
        onSubmit={handleSave}
        className="relative z-10 w-full max-w-md bg-card text-card-foreground border-l border-border h-full flex flex-col"
      >
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Tenant Override — {server.name}</h2>
            <p className="text-xs text-muted-foreground">Host: <span className="font-mono">{hostLabel}</span></p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close override drawer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-field hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error">
              {error}
            </div>
          )}

          <label className="rounded-field border border-border bg-background p-3 flex items-center justify-between cursor-pointer">
            <div>
              <div className="font-semibold">Enable for This Tenant</div>
              <div className="text-xs text-muted-foreground">
                Requests go to <span className="font-mono">{hostLabel}</span>. Generic servers start OFF.
              </div>
            </div>
            <input
              type="checkbox"
              checked={tenantEnabled}
              onChange={(e) => setTenantEnabled(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <div className="rounded-field border border-border bg-background p-3 space-y-1">
            <div className="font-semibold text-muted-foreground">Global Default Auth (Read-Only)</div>
            <div className="font-mono">
              {server.auth_type || 'none'}
              {server.has_secret ? ' (secret set)' : ' (no secret)'}
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Credentials Mode (All-or-Nothing)</span>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('inherit');
                  setAuthSecret('');
                }}
                className="text-primary hover:underline cursor-pointer"
              >
                Reset to Global Default
              </button>
            </div>

            <select
              value={authMode}
              onChange={(e) => setAuthMode(e.target.value as McpAuthMode)}
              className="w-full px-3 py-2 rounded-field border border-border bg-background"
            >
              <option value="inherit">Use Global Default</option>
              <option value="override">Override Credentials for Tenant</option>
            </select>

            {authMode === 'override' && (
              <>
                <label className="space-y-1 block">
                  <span className="font-medium">Override Auth Type</span>
                  <select
                    value={authType}
                    onChange={(e) => setAuthType(e.target.value as McpAuthType)}
                    className="w-full px-3 py-2 rounded-field border border-border bg-background"
                  >
                    <option value="bearer">Bearer Token</option>
                    <option value="api_key_header">API Key Header</option>
                    <option value="oauth2">OAuth 2.0 (Browser Sign-in)</option>
                    {server.auth_type === 'none' && <option value="none">None</option>}
                  </select>
                </label>

                {authType === 'api_key_header' && (
                  <label className="space-y-1 block">
                    <span className="font-medium">Override Header Name</span>
                    <input
                      value={authHeaderName}
                      onChange={(e) => setAuthHeaderName(e.target.value)}
                      placeholder="X-API-Key"
                      className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
                    />
                  </label>
                )}

                {authType === 'oauth2' && (
                  <label className="space-y-1 block">
                    <span className="font-medium">Tenant OAuth App</span>
                    <select
                      value={oauthAppId}
                      onChange={(e) => setOauthAppId(e.target.value)}
                      className="w-full px-3 py-2 rounded-field border border-border bg-background"
                    >
                      <option value="">Select a named OAuth app...</option>
                      {oauthApps.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.provider_preset} · {a.client_id_hint})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {authType !== 'none' && authType !== 'oauth2' && (
                  <label className="space-y-1 block">
                    <span className="font-medium">Override Secret / Token</span>
                    <input
                      type="password"
                      value={authSecret}
                      onChange={(e) => setAuthSecret(e.target.value)}
                      placeholder={server.override_has_secret ? 'Override set — leave blank to keep' : 'Enter tenant token'}
                      className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
                    />
                  </label>
                )}
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-border flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-field border border-border hover:bg-secondary cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-3.5 py-2 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Override'}
          </button>
        </div>
      </form>
    </div>
  );
}

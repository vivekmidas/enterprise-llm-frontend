'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatIdentifierToTitleCase, toTitleCase } from '@/lib/utils';
import { studioQueries } from '@/lib/queries';
import type { McpAuthType, McpOAuthAppSummary, McpServerScope, McpServerSummary } from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioMcpServerDrawerProps {
  open: boolean;
  server?: McpServerSummary | null;
  isSystemAdmin: boolean;
  selectedCustomerId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function StudioMcpServerDrawer({
  open,
  server,
  isSystemAdmin,
  selectedCustomerId,
  onClose,
  onSaved,
}: StudioMcpServerDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const isEdit = Boolean(server);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<McpServerScope>(isSystemAdmin ? 'generic' : 'tenant');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [allowedHostsText, setAllowedHostsText] = useState('');
  const [authType, setAuthType] = useState<McpAuthType>('bearer');
  const [authHeaderName, setAuthHeaderName] = useState('X-API-Key');
  const [authSecret, setAuthSecret] = useState('');
  const [oauthAppId, setOauthAppId] = useState('');
  const [isEnabled, setIsEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmUrlChange, setConfirmUrlChange] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [jsonNotice, setJsonNotice] = useState<string | null>(null);
  const [showJsonImport, setShowJsonImport] = useState(false);

  const oauthAppsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(selectedCustomerId),
    enabled: open && authType === 'oauth2',
  });
  const oauthApps = (oauthAppsQuery.data?.items ?? []) as McpOAuthAppSummary[];

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAuthSecret('');
    setJsonInput('');
    setJsonNotice(null);
    setShowJsonImport(false);
    if (server) {
      setName(server.name);
      setSlug(server.slug);
      setDescription(server.description || '');
      setScope(server.scope);
      setEndpointUrl(server.endpoint_url);
      setAllowedHostsText((server.allowed_hosts || []).join(', '));
      setAuthType((server.auth_type || 'none') as McpAuthType);
      setAuthHeaderName(server.auth_header_name || 'X-API-Key');
      setOauthAppId(server.oauth_app_id || '');
      setIsEnabled(server.is_enabled);
    } else {
      setName('');
      setSlug('');
      setDescription('');
      setScope(isSystemAdmin ? 'generic' : 'tenant');
      setEndpointUrl('');
      setAllowedHostsText('');
      setAuthType('bearer');
      setAuthHeaderName('X-API-Key');
      setOauthAppId('');
      setIsEnabled(false);
    }
  }, [open, server, isSystemAdmin]);

  if (!open) return null;

  // Simple client-side parser for standard `mcpServers` JSON snippets (paste or upload .json)
  const applyMcpJson = (rawText: string) => {
    setError(null);
    setJsonNotice(null);
    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      setError('Invalid JSON file or snippet.');
      return;
    }

    let entryKey = '';
    let entry: any = parsed;
    const notices: string[] = [];
    if (parsed && typeof parsed.mcpServers === 'object' && parsed.mcpServers !== null) {
      const keys = Object.keys(parsed.mcpServers);
      if (keys.length === 0) {
        setError('No server entry found inside "mcpServers".');
        return;
      }
      entryKey = keys[0];
      entry = parsed.mcpServers[entryKey];
      if (keys.length > 1) {
        notices.push(`Found ${keys.length} servers; imported "${entryKey}".`);
      }
    }

    const url = entry?.serverUrl || entry?.url;
    const hasCommand = typeof entry?.command === 'string' && entry.command.trim().length > 0;

    if (!url && hasCommand) {
      const cmdPreview = [entry.command, ...(Array.isArray(entry.args) ? entry.args : [])].join(' ');
      setError(
        `Local stdio MCP servers (command: "${cmdPreview}") are not supported in v1 (tracked in Issue #17 / MCP-008). Only remote HTTP MCP servers with "serverUrl" or "url" are supported.`,
      );
      return;
    }
    if (typeof url !== 'string' || !url.trim()) {
      setError('Missing "serverUrl" or "url" in MCP JSON.');
      return;
    }

    setEndpointUrl(url.trim());
    if (entryKey) {
      const safeSlug = entryKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/^[^a-z]+/, 'mcp_');
      setSlug(safeSlug);
      setName(formatIdentifierToTitleCase(entryKey));
    }

    // Map simple headers (Authorization: Bearer ... or custom API key header)
    if (entry?.headers && typeof entry.headers === 'object') {
      const headerEntries = Object.entries(entry.headers as Record<string, string>);
      const authEntry = headerEntries.find(([k]) => k.toLowerCase() === 'authorization');
      if (authEntry && typeof authEntry[1] === 'string' && authEntry[1].toLowerCase().startsWith('bearer ')) {
        setAuthType('bearer');
        setAuthSecret(authEntry[1].slice(7).trim());
      } else if (headerEntries.length > 0) {
        setAuthType('api_key_header');
        setAuthHeaderName(headerEntries[0][0]);
        setAuthSecret(String(headerEntries[0][1] || ''));
      }
    }

    if (entry?.oauth) {
      setAuthType('oauth2');
      notices.push(
        'OAuth config detected. Save your clientId/clientSecret as a named app under "OAuth Apps" (/studio/oauth), select it below, then click Connect OAuth.',
      );
    }
    setJsonNotice(
      notices.length > 0
        ? notices.join(' ')
        : 'MCP JSON imported into form fields below. Review and click Add Server.',
    );
    setShowJsonImport(false);
  };

  const handleJsonFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setJsonInput(text);
      applyMcpJson(text);
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUrl = endpointUrl.trim();
    const urlChanged = Boolean(isEdit && server && trimmedUrl !== server.endpoint_url);
    if (urlChanged && !confirmUrlChange) {
      setConfirmUrlChange(true);
      return;
    }
    const allowedHosts = allowedHostsText
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (isEdit && server) {
        await api.updateMcpServer(server.id, {
          name: name.trim(),
          description: description.trim() || null,
          endpoint_url: trimmedUrl,
          allowed_hosts: allowedHosts,
          auth_type: authType,
          auth_header_name: authType === 'api_key_header' ? authHeaderName.trim() || 'X-API-Key' : null,
          ...(authType === 'oauth2' ? { oauth_app_id: oauthAppId || null } : {}),
          ...(authType !== 'none' && authType !== 'oauth2' && authSecret.trim() ? { auth_secret: authSecret.trim() } : {}),
          is_enabled: isEnabled,
        });
      } else {
        await api.createMcpServer({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          description: description.trim() || null,
          scope,
          customer_id:
            scope === 'tenant' && selectedCustomerId && selectedCustomerId !== 'all'
              ? selectedCustomerId
              : undefined,
          endpoint_url: endpointUrl.trim(),
          allowed_hosts: allowedHosts,
          auth_type: authType,
          auth_header_name: authType === 'api_key_header' ? authHeaderName.trim() || 'X-API-Key' : null,
          auth_secret: authType !== 'none' && authType !== 'oauth2' && authSecret.trim() ? authSecret.trim() : null,
          oauth_app_id: authType === 'oauth2' && oauthAppId ? oauthAppId : null,
          is_enabled: isEnabled,
        });
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save MCP server.');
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
      aria-label={isEdit ? 'Edit MCP server' : 'Connect MCP server'}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full md:w-1/2 bg-card text-card-foreground border-l border-border h-full flex flex-col"
      >
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">{isEdit ? `Edit ${server?.name}` : 'Add External MCP Server'}</h2>
            <p className="text-xs text-muted-foreground">Remote HTTP MCP server (HTTPS required with auth)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-field hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* UX-6: Sticky scope context bar so admins never edit the wrong scope */}
        <div
          className={`px-6 py-2 text-[11px] font-medium border-b border-border flex items-center gap-2 ${
            scope === 'generic'
              ? 'bg-warning/10 text-on-warning-container'
              : 'bg-secondary/60 text-foreground'
          }`}
        >
          <span>
            {scope === 'generic'
              ? 'Scope: Global Default (shared across tenants)'
              : 'Scope: Tenant Server (isolated to this tenant)'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {confirmUrlChange && server && (
            <div className="rounded-field border border-warning/50 bg-warning/10 p-3 text-on-warning-container space-y-2">
              <p className="font-semibold">Confirm Endpoint URL Change</p>
              <p className="text-[11px]">
                Changing <span className="font-mono">{server.endpoint_url}</span> to{' '}
                <span className="font-mono">{endpointUrl.trim()}</span> will reset health to{' '}
                <span className="font-semibold">untested</span>, pause auto-sync, mark synced tools
                and resources stale
                {server.scope === 'generic'
                  ? ', and pause all tenant opt-ins and credential overrides'
                  : ''}
                . Click save again to confirm.
              </p>
              <button
                type="button"
                onClick={() => setConfirmUrlChange(false)}
                className="text-[11px] underline cursor-pointer"
              >
                Cancel URL change confirmation
              </button>
            </div>
          )}
          {error && (
            <div className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error">
              {error}
            </div>
          )}

          {jsonNotice && (
            <div className="rounded-field border border-warning/40 bg-warning/10 p-2.5 text-foreground">
              {jsonNotice}
            </div>
          )}

          {!isEdit && (
            <div className="rounded-field border border-border bg-background p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">Import MCP JSON (optional)</span>
                <div className="flex items-center gap-2">
                  <label className="px-2.5 py-1 rounded border border-border hover:bg-secondary cursor-pointer font-medium">
                    Upload .json
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleJsonFileUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowJsonImport((v) => !v)}
                    className="px-2.5 py-1 rounded border border-border hover:bg-secondary cursor-pointer font-medium"
                  >
                    {showJsonImport ? 'Hide' : 'Paste JSON'}
                  </button>
                </div>
              </div>
              {showJsonImport && (
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={5}
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value)}
                    placeholder={'{\n  "mcpServers": {\n    "gmail": {\n      "serverUrl": "https://gmailmcp.googleapis.com/mcp/v1"\n    }\n  }\n}'}
                    className="w-full px-2.5 py-2 rounded-field border border-border bg-card font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => applyMcpJson(jsonInput)}
                    className="px-3 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Apply JSON to Form
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="font-medium">Name *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(toTitleCase(e.target.value))}
                onBlur={() => setName((prev) => toTitleCase(prev))}
                placeholder="Atlassian Jira"
                className="w-full px-3 py-2 rounded-field border border-border bg-background"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium">Slug *</span>
              <input
                required
                disabled={isEdit}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="atlassian_jira"
                className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono disabled:opacity-60"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="font-medium">Description</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Issue tracking and sprint tools"
              className="w-full px-3 py-2 rounded-field border border-border bg-background"
            />
          </label>

          <label className="space-y-1 block">
            <span className="font-medium">Scope *</span>
            <select
              disabled={isEdit || !isSystemAdmin}
              value={scope}
              onChange={(e) => setScope(e.target.value as McpServerScope)}
              className="w-full px-3 py-2 rounded-field border border-border bg-background disabled:opacity-60"
            >
              {isSystemAdmin && <option value="generic">Generic (System Shared)</option>}
              <option value="tenant">Tenant Scoped</option>
            </select>
          </label>

          {scope === 'generic' && !isEdit && (
            <div className="rounded-field border border-warning/40 bg-warning/10 p-2.5 text-foreground">
              New generic servers start <strong>disabled (OFF) per tenant</strong> until a Tenant Admin opts in.
            </div>
          )}

          {scope === 'generic' && isEdit && (
            <div className="rounded-field border border-warning/40 bg-warning/10 p-2.5 text-foreground">
              Changing the Endpoint URL automatically pauses tenant opt-ins until each tenant re-confirms the new host.
            </div>
          )}

          <label className="space-y-1 block">
            <span className="font-medium">Endpoint URL *</span>
            <input
              required
              type="url"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder="https://mcp.atlassian.com/v1/mcp"
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <label className="space-y-1 block">
            <span className="font-medium">Allowed Hosts (comma-separated, optional)</span>
            <input
              value={allowedHostsText}
              onChange={(e) => setAllowedHostsText(e.target.value)}
              placeholder="Defaults to Endpoint URL host"
              className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
            />
          </label>

          <div className="border-t border-border pt-3 space-y-3">
            <div className="font-semibold">Authentication</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-medium">Auth Type</span>
                <select
                  value={authType}
                  onChange={(e) => setAuthType(e.target.value as McpAuthType)}
                  className="w-full px-3 py-2 rounded-field border border-border bg-background"
                >
                  <option value="none">None</option>
                  <option value="bearer">Bearer Token</option>
                  <option value="api_key_header">API Key Header</option>
                  <option value="oauth2">OAuth 2.0 (Browser Sign-in)</option>
                </select>
              </label>
              {authType === 'api_key_header' && (
                <label className="space-y-1 block">
                  <span className="font-medium">Header Name</span>
                  <input
                    value={authHeaderName}
                    onChange={(e) => setAuthHeaderName(e.target.value)}
                    placeholder="X-API-Key"
                    className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
                  />
                </label>
              )}
            </div>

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
                <span className="text-xs text-muted-foreground block">
                  Create named OAuth apps in <strong>OAuth Apps</strong> (/studio/oauth), then click <strong>Connect OAuth</strong> on the server row.
                </span>
                {isEdit && server && (
                  <div className="mt-2 rounded-field border border-border bg-secondary/40 p-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">Auth Source: </span>
                      <span className="font-medium text-foreground">
                        {server.auth_mode === 'override' ? 'Tenant Override' : server.scope === 'generic' ? 'Inherited Global' : 'Tenant Server'}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">OAuth App: </span>
                      <span className="font-medium text-foreground">
                        {server.oauth_app_name || oauthApps.find((a) => a.id === oauthAppId)?.name || 'Unassigned'}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Status: </span>
                      <span className="font-medium text-foreground capitalize">
                        {(server.oauth_connection_status || 'unconfigured').replace('_', ' ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Refresh Token: </span>
                      <span className="font-medium text-foreground">
                        {server.oauth_has_refresh_token ? 'Available' : 'None'}
                      </span>
                    </div>
                    {server.oauth_expires_at && (
                      <div className="col-span-2">
                        <span className="text-muted-foreground">Token Expiry: </span>
                        <span className="font-mono text-foreground">
                          {new Date(server.oauth_expires_at).toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </label>
            )}

            {authType !== 'none' && authType !== 'oauth2' && (
              <label className="space-y-1 block">
                <span className="font-medium">Auth Secret / Token</span>
                <input
                  type="password"
                  value={authSecret}
                  onChange={(e) => setAuthSecret(e.target.value)}
                  placeholder={isEdit && server?.has_secret ? 'Secret set — leave blank to keep' : 'Encrypted at rest'}
                  className="w-full px-3 py-2 rounded-field border border-border bg-background font-mono"
                />
                <span className="text-xs text-muted-foreground block">
                  Encrypted at rest. Never shown in plain text after saving.
                </span>
              </label>
            )}
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) => setIsEnabled(e.target.checked)}
              className="accent-primary"
            />
            <span>{scope === 'generic' ? 'Globally Enabled' : 'Enabled'}</span>
          </label>
        </div>

        <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-2 text-xs">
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
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Server'}
          </button>
        </div>
      </form>
    </div>
  );
}

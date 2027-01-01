'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Play, Plus, Server, Trash2, X } from 'lucide-react';
import { api, BACKEND_URL } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import type {
  McpAuthType,
  McpOAuthAppSummary,
  McpServerSummary,
  McpServerToolBindingSummary,
  TenantToolSummary,
} from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface Props {
  open: boolean;
  server: McpServerSummary | null;
  selectedCustomerId?: string | null;
  availableTools: TenantToolSummary[];
  onClose: () => void;
}

export default function StudioHostedMcpDrawer({
  open,
  server,
  selectedCustomerId,
  availableTools,
  onClose,
}: Props) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const queryClient = useQueryClient();
  const { customers, isSystemAdmin } = useStudio();

  const [tab, setTab] = useState<'config' | 'tools' | 'test'>('config');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [authType, setAuthType] = useState<McpAuthType>('bearer');
  const [oauthAppId, setOauthAppId] = useState('');
  const [requireAuthForList, setRequireAuthForList] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Attach tool form
  const [selectedToolId, setSelectedToolId] = useState('');
  const [newScopes, setNewScopes] = useState('');
  const [nameOverride, setNameOverride] = useState('');

  // In-UI test runner state
  const [testMethod, setTestMethod] = useState<'tools/list' | 'tools/call'>('tools/list');
  const [testToolName, setTestToolName] = useState('');
  const [testArgsJson, setTestArgsJson] = useState('{}');
  const [testOutput, setTestOutput] = useState<string | null>(null);

  const oauthAppsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(customerId || selectedCustomerId),
    enabled: open && authType === 'oauth2',
  });
  const bindingsQuery = useQuery({
    queryKey: [...studioQueries.all(), 'mcp-bindings', server?.id] as const,
    queryFn: ({ signal }) => api.listMcpServerBindings(server!.id, signal),
    enabled: open && Boolean(server?.id),
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTestOutput(null);
    if (server) {
      setName(server.name);
      setSlug(server.slug);
      setDescription(server.description || '');
      setCustomerId(server.customer_id || '');
      setAuthType((server.auth_type as McpAuthType) || 'bearer');
      setOauthAppId(server.oauth_app_id || '');
      setRequireAuthForList(server.require_auth_for_list ?? false);
      setIsEnabled(Boolean(server.is_enabled));
    } else {
      setTab('config');
      setName('');
      setSlug('');
      setDescription('');
      setCustomerId(
        selectedCustomerId && selectedCustomerId !== 'all'
          ? selectedCustomerId
          : customers[0]?.id || '',
      );
      setAuthType('bearer');
      setOauthAppId('');
      setRequireAuthForList(false);
      setIsEnabled(false);
    }
    // Intentionally exclude `customers` so background fetches never wipe in-progress form typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, server?.id, selectedCustomerId]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
    if (server?.id) {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-bindings', server.id] });
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (server) {
        return api.updateMcpServer(server.id, {
          name: name.trim(),
          description: description.trim() || null,
          auth_type: authType,
          oauth_app_id: authType === 'oauth2' ? oauthAppId || null : null,
          require_auth_for_list: requireAuthForList,
          is_enabled: isEnabled,
        });
      }
      return api.createMcpServer({
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim() || null,
        scope: 'tenant',
        server_kind: 'hosted',
        require_auth_for_list: requireAuthForList,
        customer_id: customerId || undefined,
        auth_type: authType,
        oauth_app_id: authType === 'oauth2' ? oauthAppId || null : null,
        is_enabled: isEnabled,
      });
    },
    onSuccess: () => {
      setError(null);
      invalidate();
      if (!server) onClose();
    },
    onError: (err: any) => setError(err?.message || 'Failed to save hosted MCP server.'),
  });

  const attachMutation = useMutation({
    mutationFn: async () => {
      if (!server || !selectedToolId) throw new Error('Select a tool first.');
      const scopes = newScopes
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      return api.createMcpServerBinding(server.id, {
        target_type: 'TIER2_TOOL',
        target_id: selectedToolId,
        tool_name_override: nameOverride.trim() || null,
        required_scopes: scopes,
        is_enabled: true,
      });
    },
    onSuccess: () => {
      setSelectedToolId('');
      setNewScopes('');
      setNameOverride('');
      setError(null);
      invalidate();
    },
    onError: (err: any) => setError(err?.message || 'Failed to attach tool.'),
  });

  const updateBindingMutation = useMutation({
    mutationFn: ({
      bindingId,
      patch,
    }: {
      bindingId: string;
      patch: { required_scopes?: string[]; is_enabled?: boolean };
    }) => api.updateMcpServerBinding(server!.id, bindingId, patch),
    onSuccess: invalidate,
    onError: (err: any) => setError(err?.message || 'Failed to update tool binding.'),
  });

  const detachMutation = useMutation({
    mutationFn: (bindingId: string) => api.deleteMcpServerBinding(server!.id, bindingId),
    onSuccess: invalidate,
    onError: (err: any) => setError(err?.message || 'Failed to detach tool.'),
  });

  const runTest = async () => {
    if (!server) return;
    setError(null);
    setTestOutput(null);
    try {
      const rpc =
        testMethod === 'tools/list'
          ? { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }
          : {
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: { name: testToolName.trim(), arguments: JSON.parse(testArgsJson || '{}') },
            };
      const targetUrl = server.endpoint_url.startsWith('http')
        ? server.endpoint_url
        : `${BACKEND_URL}${server.endpoint_url}`;
      const res = await fetch(targetUrl, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rpc),
      });
      const rawText = await res.text();
      let parsed: unknown = rawText;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        // Non-JSON response (e.g. HTML error page) — display raw snippet safely
        parsed = rawText.slice(0, 500);
      }
      setTestOutput(JSON.stringify({ status: res.status, body: parsed }, null, 2));
    } catch (e: any) {
      setError(e?.message || 'Test request failed.');
    }
  };

  if (!open) return null;

  const oauthApps = (oauthAppsQuery.data?.items ?? []) as McpOAuthAppSummary[];
  const bindings = (bindingsQuery.data?.items ?? []) as McpServerToolBindingSummary[];
  const enabledBindings = bindings.filter((b) => b.is_enabled);
  const getBindingExposedName = (b: McpServerToolBindingSummary) =>
    b.tool_name_override || b.tool_name || b.target_id;
  const selectedTestBinding = enabledBindings.find(
    (b) => getBindingExposedName(b) === testToolName,
  );
  const selectedTestTool = selectedTestBinding
    ? availableTools.find((t) => t.id === selectedTestBinding.target_id)
    : undefined;
  const selectedTestParams = selectedTestTool?.exposed_param_names ?? [];

  const selectTestTool = (nextName: string) => {
    setTestToolName(nextName);
    setTestOutput(null);
    setError(null);
    const binding = enabledBindings.find((b) => getBindingExposedName(b) === nextName);
    const tool = binding ? availableTools.find((t) => t.id === binding.target_id) : undefined;
    const params = tool?.exposed_param_names ?? [];
    if (params.length > 0) {
      const template = Object.fromEntries(params.map((p) => [p, '']));
      setTestArgsJson(JSON.stringify(template, null, 2));
    } else {
      setTestArgsJson('{}');
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={server ? `Hosted MCP Server: ${server.name}` : 'Create Hosted MCP Server'}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full md:w-1/2 bg-surface-container-low border-l border-outline-variant/60 h-full flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-outline-variant/50 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Server className="h-4 w-4 text-primary" />
              {server ? server.name : 'Create Hosted MCP Server'}
            </h2>
            {server && (
              <div className="flex items-center gap-2 mt-0.5 text-xs font-mono text-muted-foreground">
                <span>POST {server.endpoint_url}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(server.endpoint_url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 text-primary hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-field hover:bg-surface-container text-muted-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {server && (
          <div className="px-6 pt-2 border-b border-outline-variant/50 flex items-center gap-4 text-xs">
            {(['config', 'tools', 'test'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`pb-2 rounded-none border-b-2 font-medium capitalize cursor-pointer ${
                  tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
                }`}
              >
                {t === 'tools' ? `Attached Tools (${bindings.length})` : t}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {error && (
            <div className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error">
              {error}
            </div>
          )}

          {tab === 'config' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="space-y-3"
            >
              {!server && isSystemAdmin && (
                <label className="block space-y-1">
                  <span className="font-medium">Tenant *</span>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container"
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
                <span className="font-medium">Server Name *</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Support Ticketing MCP"
                  className="w-full px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Slug *</span>
                <input
                  required
                  disabled={Boolean(server)}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  placeholder="e.g., ticketing"
                  className="w-full px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container font-mono disabled:opacity-60"
                />
                <span className="text-muted-foreground font-mono">
                  Endpoint: POST /api/mcp/&lt;tenant_slug&gt;/{slug || 'slug'}
                </span>
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Description</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Inbound Auth</span>
                <select
                  value={authType}
                  onChange={(e) => setAuthType(e.target.value as McpAuthType)}
                  className="w-full px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container"
                >
                  <option value="bearer">Gateway API Key / JWT (Bearer)</option>
                  <option value="api_key_header">Gateway API Key (X-API-Key)</option>
                  <option value="oauth2">OAuth 2.0 (JWKS / Introspection)</option>
                  <option value="none">None (unauthenticated)</option>
                </select>
              </label>

              {authType === 'oauth2' && (
                <label className="block space-y-1">
                  <span className="font-medium">OAuth App Config</span>
                  <select
                    required
                    value={oauthAppId}
                    onChange={(e) => setOauthAppId(e.target.value)}
                    className="w-full px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container"
                  >
                    <option value="">Select OAuth app...</option>
                    {oauthApps.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.provider_preset})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireAuthForList}
                  onChange={(e) => setRequireAuthForList(e.target.checked)}
                />
                <span>Require authentication for <code>tools/list</code></span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                />
                <span>Enable hosted MCP server</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-field border border-outline-variant/60 hover:bg-surface-container cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="px-3.5 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {saveMutation.isPending ? 'Saving...' : server ? 'Save Changes' : 'Create Hosted Server'}
                </button>
              </div>
            </form>
          )}

          {tab === 'tools' && server && (
            <div className="space-y-4">
              <div className="rounded-field border border-outline-variant/50 bg-surface-container p-3 space-y-2.5">
                <div className="font-semibold text-foreground">Attach Internal Tool</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={selectedToolId}
                    onChange={(e) => setSelectedToolId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container-low"
                  >
                    <option value="">Select internal tool...</option>
                    {availableTools.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.slug})
                      </option>
                    ))}
                  </select>
                  <input
                    value={nameOverride}
                    onChange={(e) => setNameOverride(e.target.value)}
                    placeholder="Optional tool alias"
                    className="px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container-low font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={newScopes}
                    onChange={(e) => setNewScopes(e.target.value)}
                    placeholder="Required scopes (e.g., tickets/read, tickets/write)"
                    className="flex-1 px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container-low font-mono"
                  />
                  <button
                    type="button"
                    disabled={!selectedToolId || attachMutation.isPending}
                    onClick={() => attachMutation.mutate()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Attach
                  </button>
                </div>
              </div>

              {bindingsQuery.isLoading ? (
                <p className="text-muted-foreground">Loading attached tools...</p>
              ) : bindings.length === 0 ? (
                <div className="rounded-card border border-dashed border-outline-variant/60 p-6 text-center text-muted-foreground">
                  No tools attached yet. Attach an internal tool above to expose it on this server.
                </div>
              ) : (
                <div className="space-y-2">
                  {bindings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-field border border-outline-variant/40 bg-surface-container p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-foreground">
                            {b.tool_name_override || b.tool_name || b.target_id}
                          </span>
                          {b.description && (
                            <p className="text-muted-foreground truncate">{b.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={b.is_enabled}
                              onChange={(e) =>
                                updateBindingMutation.mutate({
                                  bindingId: b.id,
                                  patch: { is_enabled: e.target.checked },
                                })
                              }
                            />
                            <span>On</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => detachMutation.mutate(b.id)}
                            className="p-1 rounded border border-error/40 text-error hover:bg-error/10 cursor-pointer"
                            aria-label="Detach tool"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        defaultValue={(b.required_scopes || []).join(', ')}
                        key={`${b.id}-${(b.required_scopes || []).join(',')}`}
                        placeholder="Required scopes (blank = no extra scope)"
                        onBlur={(e) => {
                          const next = e.target.value
                            .split(/[\s,]+/)
                            .map((s) => s.trim())
                            .filter(Boolean);
                          if (next.join(',') !== (b.required_scopes || []).join(',')) {
                            updateBindingMutation.mutate({
                              bindingId: b.id,
                              patch: { required_scopes: next },
                            });
                          }
                        }}
                        className="w-full px-2 py-1 rounded border border-outline-variant/60 bg-surface-container-low font-mono text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'test' && server && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <select
                  value={testMethod}
                  onChange={(e) => {
                    const next = e.target.value as 'tools/list' | 'tools/call';
                    setTestMethod(next);
                    setTestOutput(null);
                    setError(null);
                    if (next === 'tools/call' && !testToolName && enabledBindings.length > 0) {
                      selectTestTool(getBindingExposedName(enabledBindings[0]));
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container"
                >
                  <option value="tools/list">tools/list</option>
                  <option value="tools/call">tools/call</option>
                </select>
                {testMethod === 'tools/call' && (
                  <select
                    value={testToolName}
                    onChange={(e) => selectTestTool(e.target.value)}
                    aria-label="Select tool to call"
                    className="flex-1 px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container font-mono"
                  >
                    <option value="">
                      {enabledBindings.length === 0 ? 'No enabled tools attached' : 'Select a tool...'}
                    </option>
                    {enabledBindings.map((b) => {
                      const exposedName = getBindingExposedName(b);
                      return (
                        <option key={b.id} value={exposedName}>
                          {exposedName}
                        </option>
                      );
                    })}
                  </select>
                )}
                <button
                  type="button"
                  onClick={runTest}
                  disabled={testMethod === 'tools/call' && !testToolName.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="h-3.5 w-3.5" /> Run
                </button>
              </div>
              {testMethod === 'tools/call' && selectedTestBinding && (
                <div className="rounded-field border border-outline-variant/50 bg-surface-container p-2.5 space-y-1.5 text-xs">
                  {(selectedTestBinding.description || selectedTestTool?.description) && (
                    <p className="text-muted-foreground">
                      {selectedTestBinding.description || selectedTestTool?.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-muted-foreground font-medium">Params:</span>
                    {selectedTestParams.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {selectedTestParams.map((p) => (
                          <code
                            key={p}
                            className="px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant/50 font-mono"
                          >
                            {p}
                          </code>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">None exposed (defaults to {'{}'})</span>
                    )}
                  </div>
                  {(selectedTestBinding.required_scopes || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-muted-foreground font-medium">Required scopes:</span>
                      <code className="font-mono text-primary">
                        {selectedTestBinding.required_scopes.join(', ')}
                      </code>
                    </div>
                  )}
                </div>
              )}
              {testMethod === 'tools/call' && (
                <textarea
                  rows={5}
                  value={testArgsJson}
                  onChange={(e) => setTestArgsJson(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-field border border-outline-variant/60 bg-surface-container font-mono"
                  placeholder="{}"
                />
              )}
              {testOutput && (
                <pre className="rounded-field border border-outline-variant/60 bg-surface-container p-3 font-mono text-xs whitespace-pre-wrap break-all max-h-80 overflow-y-auto">
                  {testOutput}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

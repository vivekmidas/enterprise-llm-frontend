'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BookOpen, Check, ChevronDown, ChevronUp, Copy, KeyRound, Plug, Plus, Server, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/app/components/ui';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import StudioToolMcpModal, { type McpModalTool } from '../components/StudioToolMcpModal';
import StudioMcpServerDrawer from '../components/StudioMcpServerDrawer';
import StudioHostedMcpDrawer from '../components/StudioHostedMcpDrawer';
import StudioMcpOverrideDrawer from '../components/StudioMcpOverrideDrawer';
import StudioMcpTenantsDrawer from '../components/StudioMcpTenantsDrawer';
import StudioMcpToolsDrawer from '../components/StudioMcpToolsDrawer';
import StudioMcpRuntimeLimitsCard from '../components/StudioMcpRuntimeLimitsCard';
import type {
  ContextResourceSummary,
  McpServerScope,
  McpServerSummary,
  McpStageResult,
  TenantToolSummary,
} from '@/lib/types/studio';

export default function StudioMcpPage() {
  const queryClient = useQueryClient();
  const { selectedCustomerId, isSystemAdmin, isTenantAdmin } = useStudio();
  const canManage = isSystemAdmin || isTenantAdmin;

  const [mcpModalTool, setMcpModalTool] = useState<McpModalTool | null>(null);
  const [scopeFilter, setScopeFilter] = useState<'all' | McpServerScope>('all');
  const [serverDrawerOpen, setServerDrawerOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<McpServerSummary | null>(null);
  const [hostedDrawerOpen, setHostedDrawerOpen] = useState(false);
  const [editingHostedServer, setEditingHostedServer] = useState<McpServerSummary | null>(null);
  const [overrideServer, setOverrideServer] = useState<McpServerSummary | null>(null);
  const [tenantsDrawerServer, setTenantsDrawerServer] = useState<McpServerSummary | null>(null);
  const [toolsDrawerServer, setToolsDrawerServer] = useState<McpServerSummary | null>(null);
  const [toolsDrawerCustomerId, setToolsDrawerCustomerId] = useState<string | null>(null);
  const [rowStages, setRowStages] = useState<Record<string, { label: string; stages: McpStageResult[] }>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [showMcpDetails, setShowMcpDetails] = useState(false);
  const [copiedMcpKey, setCopiedMcpKey] = useState<string | null>(null);
  const oauthPopupRef = useRef<Window | null>(null);

  const toolsQuery = useQuery(studioQueries.v2Tools({ customerId: selectedCustomerId }));
  const resourcesQuery = useQuery(studioQueries.contextResources({ customerId: selectedCustomerId }));
  const mcpDetailsQuery = useQuery({
    queryKey: [...studioQueries.all(), 'mcp-connection-details', selectedCustomerId ?? 'self'] as const,
    queryFn: ({ signal }) => api.getMcpConnectionDetails(selectedCustomerId, signal),
    staleTime: 30_000,
  });

  const handleCopyMcp = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMcpKey(key);
      setTimeout(() => setCopiedMcpKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };
  const mcpServersQuery = useQuery(
    studioQueries.mcpServers({ scope: scopeFilter, customerId: selectedCustomerId }),
  );

  const refreshMcpServers = () => {
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-tools-available'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'overview'] });
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'MCP_OAUTH_CONNECTED' && typeof event.data?.serverId === 'string') {
        oauthPopupRef.current = null;
        setActionError(
          event.data.status === 'error'
            ? String(event.data.message || 'OAuth authorization failed.')
            : null,
        );
        refreshMcpServers();
      }
    };
    // Fallback if cross-origin OAuth redirects sever window.opener before callback posts back.
    const onFocus = () => {
      if (oauthPopupRef.current && oauthPopupRef.current.closed) {
        oauthPopupRef.current = null;
        refreshMcpServers();
      }
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('focus', onFocus);
    };
  }, [queryClient]);

  const connectOAuthMut = useMutation({
    mutationFn: (srv: McpServerSummary) =>
      api.authorizeMcpServerOAuth(srv.id, {
        customer_id:
          selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      }),
    onSuccess: (res) => {
      setActionError(null);
      const popup = window.open(res.authorize_url, 'mcp_oauth_popup', 'width=540,height=680,noopener=no');
      oauthPopupRef.current = popup;
      if (!popup) {
        setActionError('Popup blocked. Please allow popups and try again.');
      }
    },
    onError: (err: any) => setActionError(err?.message || 'Failed to start OAuth sign-in.'),
  });

  const disconnectOAuthMut = useMutation({
    mutationFn: (srv: McpServerSummary) =>
      api.disconnectMcpServerOAuth(srv.id, {
        customer_id:
          selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      }),
    onSuccess: () => {
      setActionError(null);
      refreshMcpServers();
    },
    onError: (err: any) => setActionError(err?.message || 'Failed to disconnect OAuth.'),
  });

  const toggleToolMcp = useMutation({
    mutationFn: (tool: TenantToolSummary) =>
      api.updateStudioV2Tool(
        tool.id,
        { is_mcp_exposed: !tool.is_mcp_exposed },
        selectedCustomerId ?? undefined,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'v2-tools'] });
    },
  });

  const toggleResourceMcp = useMutation({
    mutationFn: (res: ContextResourceSummary) =>
      api.updateContextResource(
        res.id,
        { is_mcp_exposed: !res.is_mcp_exposed },
        selectedCustomerId ?? undefined,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'context-resources'] });
    },
  });

  const toggleExternalServer = useMutation({
    mutationFn: (srv: McpServerSummary) => {
      const nextEnabled =
        isSystemAdmin && srv.scope === 'generic' && (!selectedCustomerId || selectedCustomerId === 'all')
          ? !srv.is_enabled
          : srv.scope === 'generic'
            ? !srv.tenant_enabled
            : !srv.is_enabled;
      return api.toggleMcpServer(srv.id, {
        is_enabled: nextEnabled,
        customer_id:
          selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      });
    },
    onSuccess: () => {
      setActionError(null);
      refreshMcpServers();
    },
    onError: (err: any) => setActionError(err?.message || 'Failed to update server status.'),
  });

  const toggleGlobalServer = useMutation({
    mutationFn: (srv: McpServerSummary) =>
      api.toggleMcpServer(srv.id, {
        is_enabled: !srv.is_enabled,
      }),
    onSuccess: () => {
      setActionError(null);
      refreshMcpServers();
    },
    onError: (err: any) => setActionError(err?.message || 'Failed to update global server status.'),
  });

  const deleteExternalServer = useMutation({
    mutationFn: (serverId: string) => api.deleteMcpServer(serverId),
    onSuccess: () => {
      setActionError(null);
      refreshMcpServers();
    },
    onError: (err: any) => setActionError(err?.message || 'Failed to delete MCP server.'),
  });

  const testServerConn = useMutation({
    mutationFn: (serverId: string) =>
      api.testMcpServer(
        serverId,
        selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      ),
    onSuccess: (res, serverId) => {
      setRowStages((prev) => ({
        ...prev,
        [serverId]: { label: 'Connection Test Stages', stages: res.stages || [] },
      }));
      setActionError(res.health_status === 'error' ? res.error || 'Connection test failed.' : null);
      refreshMcpServers();
    },
    onError: (err: any) => setActionError(err?.message || 'Connection test failed.'),
  });

  const syncServerMut = useMutation({
    mutationFn: (serverId: string) =>
      api.syncMcpServer(
        serverId,
        selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      ),
    onSuccess: (res, serverId) => {
      setRowStages((prev) => ({
        ...prev,
        [serverId]: { label: 'Sync Discovery Stages', stages: res.stages || [] },
      }));
      setActionError(res.health_status === 'error' ? res.error || 'Sync failed.' : null);
      refreshMcpServers();
    },
    onError: (err: any) => setActionError(err?.message || 'Sync failed.'),
  });

  const tools = toolsQuery.data?.items ?? [];
  const resources = resourcesQuery.data?.items ?? [];
  const allServers = mcpServersQuery.data?.items ?? [];
  const hostedServers = allServers.filter((s) => s.server_kind === 'hosted');
  const externalServers = allServers.filter((s) => s.server_kind !== 'hosted');
  const exposedToolsCount = tools.filter((t) => t.is_mcp_exposed).length;
  const exposedResourcesCount = resources.filter((r) => r.is_mcp_exposed).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="type-headline-small text-foreground flex items-center gap-2">
            <Plug className="h-5 w-5 text-primary" />
            <span>MCP Server Exposure</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage external HTTP MCP servers alongside internal <span className="font-mono">tools/*</span> and read-only <span className="font-mono">resources/*</span>.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={
                isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
                  ? `/studio/oauth?customer_id=${encodeURIComponent(selectedCustomerId)}`
                  : '/studio/oauth'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-field border border-outline-variant/60 bg-surface-container text-foreground text-xs font-semibold hover:bg-surface-container-high"
            >
              <KeyRound className="h-4 w-4 text-primary" />
              OAuth Apps
            </Link>
            <button
              type="button"
              onClick={() => {
                setEditingHostedServer(null);
                setHostedDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-field border border-primary/40 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Hosted MCP Server
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingServer(null);
                setServerDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add MCP Server
            </button>
          </div>
        )}
      </div>

      <div className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="font-semibold text-foreground">Gateway Streamable HTTP Endpoint</div>
            <div className="font-mono text-muted-foreground break-all">
              POST {mcpDetailsQuery.data?.endpoint_url || '/api/mcp'} · Protocol{' '}
              {mcpDetailsQuery.data?.protocol_version || '2025-06-18'} · Auth: Bearer &lt;JWT | gw_live_ API Key&gt;
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-field border border-outline-variant/60 bg-surface-container font-mono">
              external ({externalServers.length})
            </span>
            <span className="px-2.5 py-1 rounded-field border border-outline-variant/60 bg-surface-container font-mono">
              tools/* ({mcpDetailsQuery.data?.tools_count ?? exposedToolsCount})
            </span>
            <span className="px-2.5 py-1 rounded-field border border-outline-variant/60 bg-surface-container font-mono">
              resources/* ({mcpDetailsQuery.data?.resources_count ?? exposedResourcesCount})
            </span>
            {mcpDetailsQuery.data && (
              <>
                <button
                  type="button"
                  onClick={() => handleCopyMcp('url', mcpDetailsQuery.data.endpoint_url)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field border border-outline-variant/60 bg-surface-container text-foreground font-semibold hover:bg-surface-container-high cursor-pointer"
                >
                  {copiedMcpKey === 'url' ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedMcpKey === 'url' ? 'Copied' : 'Copy URL'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMcpDetails((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field border border-outline-variant/60 bg-surface-container text-foreground font-semibold hover:bg-surface-container-high cursor-pointer"
                >
                  {showMcpDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showMcpDetails ? 'Hide details' : 'Connection details'}
                </button>
              </>
            )}
          </div>
        </div>

        {showMcpDetails && mcpDetailsQuery.data && (
          <div className="pt-3 border-t border-outline-variant/40 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">MCP Client Config (JSON)</span>
                  <button
                    type="button"
                    onClick={() => handleCopyMcp('json', mcpDetailsQuery.data.snippets.mcp_json)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-field border border-outline-variant/60 bg-surface-container hover:bg-surface-container-high cursor-pointer"
                  >
                    {copiedMcpKey === 'json' ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
                    {copiedMcpKey === 'json' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-2.5 rounded-field bg-surface-container border border-outline-variant/50 overflow-x-auto font-mono text-[11px] leading-relaxed">
                  {mcpDetailsQuery.data.snippets.mcp_json}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Verify with curl (`tools/list`)</span>
                  <button
                    type="button"
                    onClick={() => handleCopyMcp('curl', mcpDetailsQuery.data.snippets.curl_tools_list)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-field border border-outline-variant/60 bg-surface-container hover:bg-surface-container-high cursor-pointer"
                  >
                    {copiedMcpKey === 'curl' ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
                    {copiedMcpKey === 'curl' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-2.5 rounded-field bg-surface-container border border-outline-variant/50 overflow-x-auto font-mono text-[11px] leading-relaxed">
                  {mcpDetailsQuery.data.snippets.curl_tools_list}
                </pre>
              </div>
            </div>

            <div className="text-muted-foreground">
              {mcpDetailsQuery.data.auth.api_key_note} Tenant scope is derived automatically from the Bearer token.
            </div>

            {mcpDetailsQuery.data.tools.length > 0 && (
              <div className="space-y-1">
                <div className="font-semibold text-foreground">
                  Exposed Tools ({mcpDetailsQuery.data.tools.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mcpDetailsQuery.data.tools.map((t) => (
                    <span
                      key={t.name}
                      title={t.description || t.name}
                      className="px-2 py-0.5 rounded-field bg-surface-container border border-outline-variant/60 font-mono text-[11px]"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <StudioMcpRuntimeLimitsCard
        customerId={selectedCustomerId}
        isSystemAdmin={isSystemAdmin}
        canManage={canManage}
      />

      {/* Gateway-Hosted MCP Servers (EPIC-MCP-HOSTED-001) */}
      <section className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Plug className="h-4 w-4 text-primary" />
              Gateway-Hosted MCP Servers
              <Badge variant="neutral">{hostedServers.length}</Badge>
            </h2>
            <p className="text-xs text-muted-foreground">
              Expose multiple MCP endpoints (<span className="font-mono">/api/mcp/&lt;tenant&gt;/&lt;slug&gt;</span>) with per-server auth and per-tool scopes.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEditingHostedServer(null);
                setHostedDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Create New MCP Server
            </button>
          )}
        </div>

        {hostedServers.length === 0 ? (
          <div className="rounded-card border border-dashed border-outline-variant/60 p-5 text-center text-xs text-muted-foreground">
            No Gateway-hosted MCP servers yet. Create one to expose internal tools with custom auth and scopes.
          </div>
        ) : (
          <div className="space-y-2">
            {hostedServers.map((srv) => (
              <div
                key={srv.id}
                className="rounded-field border border-outline-variant/50 bg-surface-container p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-foreground">{srv.name}</span>
                    <Badge variant="neutral">Hosted</Badge>
                    <Badge variant={srv.is_enabled ? 'success' : 'neutral'}>
                      {srv.is_enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                    <span className="px-1.5 py-0.5 rounded bg-secondary text-xs font-mono">
                      auth: {srv.auth_type || 'bearer'}
                    </span>
                  </div>
                  <div className="font-mono text-muted-foreground break-all">
                    POST {srv.endpoint_url}
                  </div>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHostedServer(srv);
                        setHostedDrawerOpen(true);
                      }}
                      className="px-2.5 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high font-medium cursor-pointer"
                    >
                      Manage &amp; Test
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* External MCP Servers (EPIC-MCP-001 / STORY-MCP-002 / Issue #11) */}
      <section className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Server className="h-4 w-4 text-primary" />
              External MCP Servers
            </h2>
            <p className="text-xs text-muted-foreground">
              Generic servers start disabled (OFF) per tenant until opted in. Secrets are encrypted at rest.
            </p>
          </div>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as 'all' | McpServerScope)}
            className="px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-xs"
          >
            <option value="all">Scope: All</option>
            <option value="generic">Generic (Shared)</option>
            <option value="tenant">Tenant Scoped</option>
          </select>
        </div>

        {actionError && (
          <div className="rounded-field border border-error/40 bg-error/10 p-2.5 text-xs text-error">
            {actionError}
          </div>
        )}

        {mcpServersQuery.isLoading ? (
          <p className="text-xs text-muted-foreground py-4">Loading external MCP servers...</p>
        ) : externalServers.length === 0 ? (
          <div className="rounded-card border border-dashed border-outline-variant/60 p-6 text-center space-y-2 text-xs">
            <div className="font-semibold text-foreground">No external MCP servers connected yet</div>
            <p className="text-muted-foreground">
              Add an external HTTP MCP server so admins can review, configure credentials, and enable it.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingServer(null);
                  setServerDrawerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add MCP Server
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {externalServers.map((srv) => {
              const isGeneric = srv.scope === 'generic';
              const sysGlobalView = isSystemAdmin && isGeneric && (!selectedCustomerId || selectedCustomerId === 'all');
              const isTenantOn = Boolean(srv.tenant_enabled);
              const activeHealth = sysGlobalView
                ? srv.health_status
                : srv.tenant_health_status || srv.health_status;
              const activeError = sysGlobalView
                ? srv.last_error
                : srv.tenant_last_error || srv.last_error;
              const toggleOn = sysGlobalView ? srv.is_enabled : isGeneric ? isTenantOn : srv.is_enabled;
              const blockedByHealth = !toggleOn && activeHealth === 'error';
              const serverStageInfo = rowStages[srv.id];
              const effectiveReasons: string[] = [];
              if (srv.disabled_globally) effectiveReasons.push('Global toggle OFF (System Admin)');
              if (isGeneric && !sysGlobalView && !isTenantOn) effectiveReasons.push('Tenant opt-in OFF');
              if (!isGeneric && !srv.is_enabled) effectiveReasons.push('Server toggle OFF');
              if (srv.oauth_connection_status === 'needs_reauth' || activeHealth === 'needs_reauth') {
                effectiveReasons.push('OAuth needs re-authentication');
              } else if (activeHealth === 'paused_url_change') {
                effectiveReasons.push('Paused after Endpoint URL change');
              } else if (activeHealth === 'error') {
                effectiveReasons.push(`Health error${activeError ? `: ${activeError}` : ''}`);
              } else if (activeHealth === 'degraded') {
                effectiveReasons.push('Health degraded (review sync warnings)');
              } else if (activeHealth === 'untested') {
                effectiveReasons.push('Connection not tested yet');
              }
              const effectiveLabel =
                srv.disabled_globally
                  ? 'Disabled globally by System Admin'
                  : srv.oauth_connection_status === 'needs_reauth' || activeHealth === 'needs_reauth'
                    ? 'Needs OAuth Re-auth'
                    : activeHealth === 'paused_url_change'
                      ? 'Paused (URL changed)'
                      : activeHealth === 'error'
                        ? 'Blocked (Error)'
                        : srv.effective_enabled
                          ? 'Active'
                          : isGeneric
                            ? 'Not Enabled for Tenant'
                            : 'Off';
              const effectiveTitle =
                effectiveReasons.length > 0
                  ? effectiveReasons.join(' • ')
                  : 'All server gates active';

              return (
                <div
                  key={srv.id}
                  className="rounded-field border border-outline-variant/40 bg-surface-container p-3 space-y-2.5 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    {/* Left zone: identity, status badges, and metadata */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">{srv.name}</span>
                        <Badge variant="default">
                          {isGeneric ? 'Generic' : srv.customer_name || 'Tenant'}
                        </Badge>
                        {sysGlobalView ? (
                          <Badge
                            variant="neutral"
                            title="Status, health, and OAuth connection are tenant-specific. Select a tenant in the top bar to view status or test."
                          >
                            Select a tenant to see status
                          </Badge>
                        ) : (
                          <>
                            <Badge
                              variant={
                                effectiveLabel === 'Active'
                                  ? 'success'
                                  : effectiveLabel === 'Blocked (Error)' ||
                                      effectiveLabel === 'Needs OAuth Re-auth' ||
                                      effectiveLabel === 'Off' ||
                                      effectiveLabel === 'Disabled globally by System Admin'
                                    ? 'error'
                                    : 'warning'
                              }
                              title={effectiveTitle}
                              className="font-semibold"
                            >
                              {effectiveLabel}
                            </Badge>
                            {/* Hide redundant Health badge when the primary badge already reports OAuth re-auth */}
                            {effectiveLabel !== 'Needs OAuth Re-auth' && (
                              <Badge
                                variant={
                                  (srv.tenant_health_status || srv.health_status) === 'healthy'
                                    ? 'success'
                                    : (srv.tenant_health_status || srv.health_status) === 'error'
                                      ? 'error'
                                      : 'warning'
                                }
                                title={
                                  (srv.tenant_health_status || srv.health_status) === 'untested'
                                    ? 'Not tested yet — click "Test Connection" to check health'
                                    : srv.tenant_last_error ||
                                      srv.last_error ||
                                      (srv.tenant_last_synced_at || srv.last_synced_at
                                        ? `Last synced: ${new Date(srv.tenant_last_synced_at || srv.last_synced_at || '').toLocaleString()}`
                                        : 'Not synced yet')
                                }
                                className="capitalize"
                              >
                                Health: {(srv.tenant_health_status || srv.health_status).replace(/_/g, ' ')}
                              </Badge>
                            )}
                          </>
                        )}
                        {srv.auto_sync_enabled && (
                          <Badge variant="neutral">
                            Auto-sync {srv.auto_sync_interval_hours || 24}h
                          </Badge>
                        )}
                        {srv.auth_mode === 'override' && (
                          <Badge variant="neutral">Tenant Override</Badge>
                        )}
                        {!canManage && ((srv.auth_mode === 'override' ? srv.override_auth_type : srv.auth_type) === 'oauth2') && (
                          <Badge
                            variant={
                              srv.oauth_connection_status === 'connected'
                                ? 'success'
                                : srv.oauth_connection_status === 'needs_reauth' || srv.oauth_connection_status === 'unconfigured'
                                  ? 'warning'
                                  : 'error'
                            }
                          >
                            OAuth:{' '}
                            {srv.oauth_connection_status === 'connected'
                              ? 'Connected'
                              : srv.oauth_connection_status === 'needs_reauth'
                                ? 'Needs Re-auth'
                                : srv.oauth_connection_status === 'unconfigured'
                                  ? 'Select App'
                                  : 'Disconnected'}
                          </Badge>
                        )}
                      </div>
                      <div className="font-mono text-xs text-muted-foreground truncate">
                        {srv.slug} · {srv.endpoint_url}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
                        {canManage && (
                          <>
                            <span>
                              Auth: {srv.auth_type || 'none'}
                              {srv.has_secret ? ' (secret set)' : ''}
                            </span>
                            {isSystemAdmin && isGeneric && srv.opted_in_tenants_count !== null && (
                              <span>Opted-in tenants: {srv.opted_in_tenants_count}</span>
                            )}
                          </>
                        )}
                        {!sysGlobalView && (
                          <>
                            <span>
                              Last tested:{' '}
                              {srv.tenant_last_tested_at || srv.last_tested_at
                                ? new Date(srv.tenant_last_tested_at || srv.last_tested_at || '').toLocaleString()
                                : 'Never'}
                            </span>
                            <span>
                              Last synced:{' '}
                              {srv.tenant_last_synced_at || srv.last_synced_at
                                ? new Date(srv.tenant_last_synced_at || srv.last_synced_at || '').toLocaleString()
                                : 'Never'}
                            </span>
                          </>
                        )}
                      </div>
                      {!sysGlobalView && activeHealth === 'error' && activeError && (
                        <div className="text-xs text-error break-all">
                          Failed: {activeError}
                        </div>
                      )}
                    </div>

                    {/* Right zone: actionable CTAs stacked above Edit/Delete */}
                    {canManage && (
                      <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                        <div className="flex flex-wrap items-center sm:justify-end gap-1.5">
                          {!sysGlobalView && ((srv.auth_mode === 'override' ? srv.override_auth_type : srv.auth_type) === 'oauth2') && (
                            srv.oauth_connection_status === 'connected' ? (
                              <button
                                type="button"
                                disabled={disconnectOAuthMut.isPending && disconnectOAuthMut.variables?.id === srv.id}
                                title="OAuth is connected — click to disconnect and purge stored tokens"
                                onClick={() => {
                                  if (confirm(`Disconnect OAuth for "${srv.name}"? Stored tokens will be purged immediately.`)) {
                                    disconnectOAuthMut.mutate(srv);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-field border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-amber-500/10 hover:border-amber-500/40 hover:text-amber-700 dark:hover:text-amber-400 text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-40 transition-colors"
                              >
                                OAuth: Connected (Disconnect)
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={connectOAuthMut.isPending && connectOAuthMut.variables?.id === srv.id}
                                title="Click to connect or re-authenticate OAuth"
                                onClick={() => connectOAuthMut.mutate(srv)}
                                className={`px-2.5 py-1 rounded-field border text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-40 ${
                                  srv.oauth_connection_status === 'needs_reauth' ||
                                  srv.oauth_connection_status === 'unconfigured'
                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20'
                                    : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400 hover:bg-red-500/20'
                                }`}
                              >
                                {srv.oauth_connection_status === 'needs_reauth'
                                  ? 'OAuth: Needs Re-auth'
                                  : srv.oauth_connection_status === 'unconfigured'
                                    ? 'OAuth: Select App'
                                    : 'OAuth: Disconnected · Connect'}
                              </button>
                            )
                          )}
                          {isGeneric && !sysGlobalView && (
                            <button
                              type="button"
                              onClick={() => setOverrideServer(srv)}
                              className="px-2.5 py-1 rounded-field border border-outline-variant/60 bg-card hover:bg-surface-container-high text-xs shadow-xs cursor-pointer"
                            >
                              Override Creds
                            </button>
                          )}
                        </div>
                        {(isSystemAdmin || !isGeneric) && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingServer(srv);
                                setServerDrawerOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-field border border-outline-variant bg-card hover:bg-surface-container-high text-xs shadow-xs cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Delete "${srv.name}"? Secrets will be purged immediately.`)) {
                                  deleteExternalServer.mutate(srv.id);
                                }
                              }}
                              className="px-2.5 py-1 rounded-field border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400 hover:bg-red-500/20 text-xs font-medium shadow-xs cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {canManage ? (
                    <div className="space-y-2 pt-2 border-t border-outline-variant/30">
                      {/* Row 1: Linear activation flow */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            sysGlobalView ||
                            (testServerConn.isPending && testServerConn.variables === srv.id) ||
                            (isGeneric && !isSystemAdmin && srv.disabled_globally)
                          }
                          title={sysGlobalView ? 'Select a tenant first to test connection' : undefined}
                          onClick={() => testServerConn.mutate(srv.id)}
                          className="px-2.5 py-1 rounded border border-outline-variant/800 hover:bg-surface-container-high text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {testServerConn.isPending && testServerConn.variables === srv.id
                            ? 'Testing...'
                            : 'Test Connection'}
                        </button>
                        <ArrowRight className="h-3.5 w-3.5 text-primary/80 shrink-0" aria-hidden="true" />
                        <button
                          type="button"
                          disabled={
                            sysGlobalView ||
                            (syncServerMut.isPending && syncServerMut.variables === srv.id) ||
                            (isGeneric && !isSystemAdmin && srv.disabled_globally)
                          }
                          title={sysGlobalView ? 'Select a tenant first to sync tools' : undefined}
                          onClick={() => syncServerMut.mutate(srv.id)}
                          className="px-2.5 py-1 rounded border border-outline-variant/900 hover:bg-surface-container-high text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {syncServerMut.isPending && syncServerMut.variables === srv.id
                            ? 'Syncing...'
                            : 'Sync Tools'}
                        </button>
                        <ArrowRight className="h-3.5 w-3.5 text-primary/80 shrink-0" aria-hidden="true" />
                        {isSystemAdmin && isGeneric ? (
                          <>
                            <button
                              type="button"
                              disabled={
                                (toggleGlobalServer.isPending && toggleGlobalServer.variables?.id === srv.id) ||
                                srv.health_status === 'error'
                              }
                              title={
                                srv.health_status === 'error'
                                  ? 'Health check failed — run Test Connection and pass before enabling globally'
                                  : 'Enable or disable this generic MCP server globally across all tenants'
                              }
                              onClick={() => toggleGlobalServer.mutate(srv)}
                              className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                srv.is_enabled
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                                  : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400 hover:bg-red-500/20'
                              }`}
                            >
                              {srv.is_enabled ? 'Global: On' : 'Global: Off'}
                            </button>
                            <ArrowRight className="h-3.5 w-3.5 text-primary/80 shrink-0" aria-hidden="true" />
                            <button
                              type="button"
                              onClick={() => setTenantsDrawerServer(srv)}
                              title="Assign this MCP server to tenants and manage per-tenant tools"
                              className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer ${
                                (srv.opted_in_tenants_count ?? 0) > 0
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                                  : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20'
                              }`}
                            >
                              Assign Tenants{srv.opted_in_tenants_count !== null && srv.opted_in_tenants_count !== undefined ? ` (${srv.opted_in_tenants_count})` : ''}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={(isGeneric && !isSystemAdmin && srv.disabled_globally) || blockedByHealth}
                            title={blockedByHealth ? 'Health check failed — run Test Connection and pass before enabling' : undefined}
                            onClick={() => toggleExternalServer.mutate(srv)}
                            className={`px-2.5 py-1 rounded border text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              (isGeneric ? isTenantOn : srv.is_enabled)
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                                : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400 hover:bg-red-500/20'
                            }`}
                          >
                            {isGeneric
                              ? isTenantOn
                                ? 'Tenant: On'
                                : 'Tenant: Off'
                              : srv.is_enabled
                                ? 'Enabled'
                                : 'Off'}
                          </button>
                        )}
                        <ArrowRight className="h-3.5 w-3.5 text-primary/80 shrink-0" aria-hidden="true" />
                        <button
                          type="button"
                          onClick={() => {
                            setToolsDrawerCustomerId(null);
                            setToolsDrawerServer(srv);
                          }}
                          title={
                            isGeneric && sysGlobalView
                              ? 'Allow discovered tools globally before tenants can enable them for Agents'
                              : 'Choose which discovered tools are available for Agents in this tenant'
                          }
                          className="px-2.5 py-1 rounded border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold cursor-pointer"
                        >
                          Assign Tools
                        </button>
                      </div>

                
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setToolsDrawerServer(srv)}
                      className="px-2.5 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high text-xs shrink-0 cursor-pointer"
                    >
                      View Tools
                    </button>
                  )}

                  {serverStageInfo && serverStageInfo.stages.length > 0 && (
                    <div className="rounded border border-outline-variant/50 bg-surface-container-low p-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{serverStageInfo.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setRowStages((prev) => {
                              const next = { ...prev };
                              delete next[srv.id];
                              return next;
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant/70 bg-surface-container hover:bg-surface-container-high text-foreground text-xs font-medium cursor-pointer"
                        >
                          Hide ▲
                        </button>
                      </div>
                      {serverStageInfo.stages.map((st, idx) => (
                        <div key={`${st.stage}-${idx}`} className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span
                              className={`font-semibold mr-1.5 uppercase text-xs ${
                                st.status === 'passed'
                                  ? 'text-primary'
                                  : st.status === 'failed'
                                    ? 'text-error'
                                    : st.status === 'warning'
                                      ? 'text-warning'
                                      : 'text-muted-foreground'
                              }`}
                            >
                              [{st.status}]
                            </span>
                            <span className="font-medium text-foreground">{st.label}</span>
                            {st.detail && (
                              <span className={st.status === 'failed' ? ' text-error break-all' : ' text-muted-foreground break-all'}>
                                {' — '}{st.detail}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-muted-foreground shrink-0">
                            {st.latency_ms > 0 ? `${st.latency_ms}ms` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Exposed Tools */}
        <section className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Wrench className="h-4 w-4 text-primary" />
                Exposed Tools
              </h2>
              <p className="text-xs font-mono text-muted-foreground">tools/list · tools/call (Model-Controlled)</p>
            </div>
          </div>

          {toolsQuery.isLoading ? (
            <p className="text-xs text-muted-foreground py-4">Loading tools...</p>
          ) : tools.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No tools created yet.</p>
          ) : (
            <div className="space-y-2">
              {tools.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-field border border-outline-variant/40 bg-surface-container p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{t.name}</div>
                    <div className="font-mono text-xs text-muted-foreground truncate">
                      {t.slug} · {t.risk_level}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setMcpModalTool({
                          name: t.name,
                          slug: t.slug,
                          description: t.description,
                          is_mcp_exposed: t.is_mcp_exposed,
                          mcp_tool_spec: { name: t.slug, description: t.description || '' },
                        })
                      }
                      className="px-2 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high text-xs"
                    >
                      Spec
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleToolMcp.mutate(t)}
                      className={`px-2 py-1 rounded border text-xs font-medium ${
                        t.is_mcp_exposed
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'border-outline-variant/60 text-muted-foreground'
                      }`}
                    >
                      {t.is_mcp_exposed ? 'Exposed' : 'Off'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Exposed Resources */}
        <section className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-primary" />
                Exposed Resources
              </h2>
              <p className="text-xs font-mono text-muted-foreground">resources/list · resources/read (Host-Controlled)</p>
            </div>
          </div>

          {resourcesQuery.isLoading ? (
            <p className="text-xs text-muted-foreground py-4">Loading resources...</p>
          ) : resources.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No context resources created yet.</p>
          ) : (
            <div className="space-y-2">
              {resources.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-field border border-outline-variant/40 bg-surface-container p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{r.name}</div>
                    <div className="font-mono text-xs text-primary truncate">{r.uri}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleResourceMcp.mutate(r)}
                    className={`px-2 py-1 rounded border text-xs font-medium shrink-0 ${
                      r.is_mcp_exposed
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-outline-variant/60 text-muted-foreground'
                    }`}
                  >
                    {r.is_mcp_exposed ? 'Exposed' : 'Off'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {mcpModalTool && (
        <StudioToolMcpModal
          tool={mcpModalTool}
          onClose={() => setMcpModalTool(null)}
        />
      )}

      <StudioMcpServerDrawer
        open={serverDrawerOpen}
        server={editingServer}
        isSystemAdmin={isSystemAdmin}
        selectedCustomerId={selectedCustomerId}
        onClose={() => setServerDrawerOpen(false)}
        onSaved={refreshMcpServers}
      />

      <StudioHostedMcpDrawer
        open={hostedDrawerOpen}
        server={editingHostedServer}
        selectedCustomerId={selectedCustomerId}
        availableTools={tools}
        onClose={() => setHostedDrawerOpen(false)}
      />

      <StudioMcpOverrideDrawer
        server={overrideServer}
        selectedCustomerId={selectedCustomerId}
        onClose={() => setOverrideServer(null)}
        onSaved={refreshMcpServers}
      />

      <StudioMcpTenantsDrawer
        server={tenantsDrawerServer}
        onClose={() => setTenantsDrawerServer(null)}
        onManageTools={(cid) => {
          const srv = tenantsDrawerServer;
          setTenantsDrawerServer(null);
          if (srv) {
            setToolsDrawerCustomerId(cid);
            setToolsDrawerServer(srv);
          }
        }}
      />

      {toolsDrawerServer && (
        <StudioMcpToolsDrawer
          server={
            externalServers.find((s) => s.id === toolsDrawerServer.id) || toolsDrawerServer
          }
          customerId={toolsDrawerCustomerId ?? selectedCustomerId}
          isSystemAdmin={isSystemAdmin}
          isTenantAdmin={isTenantAdmin}
          onClose={() => {
            setToolsDrawerServer(null);
            setToolsDrawerCustomerId(null);
          }}
          onEditCredentials={() => {
            const srv = externalServers.find((s) => s.id === toolsDrawerServer.id) || toolsDrawerServer;
            setToolsDrawerServer(null);
            setEditingServer(srv);
            setServerDrawerOpen(true);
          }}
          onOverrideCredentials={() => {
            const srv = externalServers.find((s) => s.id === toolsDrawerServer.id) || toolsDrawerServer;
            setToolsDrawerServer(null);
            setOverrideServer(srv);
          }}
          initialStages={rowStages[toolsDrawerServer.id]?.stages}
          initialStagesLabel={rowStages[toolsDrawerServer.id]?.label}
        />
      )}
    </div>
  );
}

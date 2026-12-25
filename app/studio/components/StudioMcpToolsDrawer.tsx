'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import type {
  McpServerSummary,
  McpServerToolSummary,
  McpStageResult,
  TestMcpToolResponse,
} from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

type ToolFilter = 'all' | 'agent_on' | 'gateway_on' | 'schema_changed' | 'stale';

interface Props {
  server: McpServerSummary;
  customerId?: string | null;
  isSystemAdmin: boolean;
  isTenantAdmin: boolean;
  onClose: () => void;
  onEditCredentials?: () => void;
  onOverrideCredentials?: () => void;
  initialStages?: McpStageResult[];
  initialStagesLabel?: string;
}

function getSchemaProps(schema: Record<string, unknown> | undefined) {
  const props = (schema?.properties as Record<string, Record<string, unknown>> | undefined) ?? {};
  const required = new Set(Array.isArray(schema?.required) ? (schema.required as string[]) : []);
  const keys = Object.keys(props);
  const hasComplex = keys.some((k) => {
    const p = props[k] ?? {};
    return (
      Boolean(p.$ref || p.oneOf || p.anyOf || p.allOf) ||
      p.type === 'object' ||
      p.type === 'array'
    );
  });
  return { props, required, keys, hasComplex };
}

function healthBadgeClass(status: string) {
  if (status === 'healthy') return 'border-primary/40 bg-primary/10 text-primary';
  if (status === 'degraded') return 'border-warning/50 bg-warning/10 text-warning';
  if (status === 'error') return 'border-error/40 bg-error/10 text-error';
  return 'border-outline-variant/60 bg-surface-container text-muted-foreground';
}

export default function StudioMcpToolsDrawer({
  server,
  customerId,
  isSystemAdmin,
  isTenantAdmin,
  onClose,
  onEditCredentials,
  onOverrideCredentials,
  initialStages,
  initialStagesLabel,
}: Props) {
  const dialogRef = useModalFocus<HTMLDivElement>(true, onClose);
  const queryClient = useQueryClient();
  const canManage = isSystemAdmin || isTenantAdmin;
  const isGeneric = server.scope === 'generic';
  const effectiveCustomerId = customerId && customerId !== 'all' ? customerId : undefined;
  const sysGlobalView = isSystemAdmin && isGeneric && !effectiveCustomerId;
  const canEditSchedule = canManage && (isSystemAdmin || !isGeneric);
  const blockedByGlobal = !isSystemAdmin && isGeneric && server.disabled_globally;

  const [tab, setTab] = useState<'tools' | 'resources'>('tools');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ToolFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [bannerMsg, setBannerMsg] = useState<{ kind: 'ok' | 'err'; text: string; code?: string | null } | null>(null);
  const [lastStages, setLastStages] = useState<McpStageResult[]>(initialStages ?? []);
  const [showRawOutput, setShowRawOutput] = useState(false);
  const [lastStagesLabel, setLastStagesLabel] = useState<string>(initialStagesLabel ?? '');

  // Live tool test runner state
  const [testingTool, setTestingTool] = useState<McpServerToolSummary | null>(null);
  const [jsonMode, setJsonMode] = useState(false);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [rawJson, setRawJson] = useState('{}');
  const [testReason, setTestReason] = useState('');
  const [testResult, setTestResult] = useState<TestMcpToolResponse | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const toolsQuery = useQuery(studioQueries.mcpServerTools(server.id, effectiveCustomerId));
  const resourcesQuery = useQuery(studioQueries.mcpServerResources(server.id, effectiveCustomerId));

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-server-tools'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-server-resources'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-tools-available'] });
    queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
  };

  const testConnMutation = useMutation({
    mutationFn: () => api.testMcpServer(server.id, effectiveCustomerId),
    onSuccess: (res) => {
      setLastStagesLabel('Connection Test Stages');
      setLastStages(res.stages || []);
      if (res.health_status === 'error') {
        setBannerMsg({ kind: 'err', text: res.error || 'Connection failed.', code: res.error_code });
      } else {
        setBannerMsg({
          kind: 'ok',
          text: `Connected (${res.latency_ms}ms · protocol ${res.protocol_version || 'ok'})`,
        });
      }
      invalidateAll();
    },
    onError: (err: any) => {
      setLastStages([]);
      setBannerMsg({ kind: 'err', text: err?.message || 'Connection test failed.' });
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => api.syncMcpServer(server.id, effectiveCustomerId),
    onSuccess: (res) => {
      setLastStagesLabel('Sync Discovery Stages');
      setLastStages(res.stages || []);
      if (res.health_status === 'error') {
        setBannerMsg({ kind: 'err', text: res.error || 'Sync failed.', code: res.error_code });
      } else if (res.scope_mode === 'tenant_connectivity_only') {
        setBannerMsg({
          kind: 'ok',
          text: 'Tenant connectivity & health verified (shared global catalog unchanged).',
        });
      } else {
        const warnText = res.warnings.length ? ` · Warnings: ${res.warnings.join('; ')}` : '';
        setBannerMsg({
          kind: 'ok',
          text: `Synced: +${res.added} added, ${res.updated} updated, ${res.schema_changed} schema drift, ${res.marked_stale} missing, ${res.resources_count} resources.${warnText}`,
        });
      }
      invalidateAll();
    },
    onError: (err: any) => {
      setLastStages([]);
      setBannerMsg({ kind: 'err', text: err?.message || 'Sync failed.' });
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: (payload: { auto_sync_enabled: boolean; auto_sync_interval_hours: number }) =>
      api.updateMcpSchedule(server.id, payload),
    onSuccess: (res) => {
      setBannerMsg({
        kind: 'ok',
        text: res.auto_sync_enabled
          ? `Auto-sync enabled (every ${res.auto_sync_interval_hours}h).`
          : 'Auto-sync disabled.',
      });
      invalidateAll();
    },
    onError: (err: any) => setBannerMsg({ kind: 'err', text: err?.message || 'Failed to update schedule.' }),
  });

  const toggleToolMutation = useMutation({
    mutationFn: ({
      toolId,
      field,
      value,
    }: {
      toolId: string;
      field: 'enabled_for_agent' | 'exposed_via_gateway';
      value: boolean;
    }) =>
      api.toggleMcpServerTool(server.id, toolId, {
        customer_id: effectiveCustomerId,
        [field]: value,
      }),
    onSuccess: () => {
      invalidateAll();
    },
    onError: (err: any) => setBannerMsg({ kind: 'err', text: err?.message || 'Failed to update tool toggle.' }),
  });

  const bulkToggleMutation = useMutation({
    mutationFn: ({ toolIds, enabled }: { toolIds: string[]; enabled: boolean }) =>
      api.bulkToggleMcpServerTools(server.id, {
        tool_ids: toolIds,
        customer_id: effectiveCustomerId,
        enabled_for_agent: enabled,
      }),
    onSuccess: (res, vars) => {
      const skippedText = res.skipped > 0 ? ` (${res.skipped} skipped)` : '';
      setBannerMsg({
        kind: 'ok',
        text: `${vars.enabled ? 'Enabled' : 'Disabled'} ${res.updated} tool(s) for Designers${skippedText}.`,
      });
      invalidateAll();
    },
    onError: (err: any) =>
      setBannerMsg({ kind: 'err', text: err?.message || 'Failed to bulk update tools.' }),
  });

  const removeStaleMutation = useMutation({
    mutationFn: (toolId: string) => api.deleteStaleMcpTool(server.id, toolId),
    onSuccess: () => {
      setBannerMsg({ kind: 'ok', text: 'Removed stale tool.' });
      invalidateAll();
    },
    onError: (err: any) => setBannerMsg({ kind: 'err', text: err?.message || 'Failed to remove stale tool.' }),
  });

  const runToolMutation = useMutation({
    mutationFn: async () => {
      if (!testingTool) throw new Error('No tool selected');
      let args: Record<string, unknown> = {};
      if (jsonMode) {
        try {
          const parsed = JSON.parse(rawJson || '{}');
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Arguments must be a JSON object.');
          }
          args = parsed;
        } catch (e: any) {
          throw new Error(e?.message || 'Invalid JSON arguments.');
        }
      } else {
        args = { ...formValues };
      }
      return api.testMcpServerTool(server.id, testingTool.id, {
        customer_id: effectiveCustomerId,
        arguments: args,
        reason: testReason.trim() || undefined,
      });
    },
    onSuccess: (res) => {
      setTestError(null);
      setTestResult(res);
    },
    onError: (err: any) => {
      setTestResult(null);
      setTestError(err?.message || 'Tool execution failed.');
    },
  });

  const tools = toolsQuery.data?.items ?? [];
  const resources = resourcesQuery.data?.items ?? [];
  const activeHealth = sysGlobalView
    ? server.health_status
    : server.tenant_health_status || server.health_status;
  const activeError = sysGlobalView
    ? server.last_error
    : server.tenant_last_error || server.last_error;
  const activeTestedAt = sysGlobalView
    ? server.last_tested_at
    : server.tenant_last_tested_at || server.last_tested_at;
  const activeSyncedAt = sysGlobalView
    ? server.last_synced_at
    : server.tenant_last_synced_at || server.last_synced_at;

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const t of tools) {
      if (t.category && t.category.trim()) set.add(t.category.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tools]);

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tools.filter((t) => {
      if (q && !t.name.toLowerCase().includes(q) && !(t.description || '').toLowerCase().includes(q)) {
        return false;
      }
      if (categoryFilter !== 'all' && (t.category || '') !== categoryFilter) {
        return false;
      }
      if (filter === 'agent_on') return t.enabled_for_agent;
      if (filter === 'gateway_on') return t.exposed_via_gateway;
      if (filter === 'schema_changed') return Boolean(t.schema_changed_at);
      if (filter === 'stale') return t.is_stale;
      return true;
    });
  }, [tools, search, filter, categoryFilter]);

  const isTenantOnGenericView = isGeneric && !sysGlobalView;
  const bulkEnableIds = useMemo(
    () =>
      filteredTools
        .filter((t) => {
          if (t.is_stale) return false;
          if (isTenantOnGenericView && !t.global_enabled_for_agent) return false;
          const currentlyOn = isTenantOnGenericView
            ? Boolean(t.tenant_enabled_for_agent)
            : t.global_enabled_for_agent;
          return !currentlyOn;
        })
        .map((t) => t.id),
    [filteredTools, isTenantOnGenericView],
  );
  const bulkDisableIds = useMemo(
    () =>
      filteredTools
        .filter((t) => {
          if (t.is_stale) return false;
          return isTenantOnGenericView
            ? Boolean(t.tenant_enabled_for_agent)
            : t.global_enabled_for_agent;
        })
        .map((t) => t.id),
    [filteredTools, isTenantOnGenericView],
  );

  const openTester = (tool: McpServerToolSummary) => {
    setTestingTool(tool);
    setTestResult(null);
    setTestError(null);
    setTestReason('');
    const { hasComplex, keys } = getSchemaProps(tool.input_schema);
    setJsonMode(hasComplex || keys.length === 0 ? hasComplex : false);
    setFormValues({});
    setRawJson('{}');
  };

  const agentOnCount = tools.filter((t) => t.enabled_for_agent).length;
  const gatewayOnCount = tools.filter((t) => t.exposed_via_gateway).length;
  const serverEffectiveOn = server.effective_enabled;
  const schemaInfo = testingTool ? getSchemaProps(testingTool.input_schema) : null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Tools for ${server?.name ?? 'MCP server'}`}
    >
      <div className="w-full md:w-1/2 h-full bg-surface-container-low border-l border-outline-variant/60 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline-variant/50 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground truncate">{server.name}</h2>
                <span className="px-2 py-0.5 rounded bg-secondary text-xs font-medium text-foreground">
                  {sysGlobalView
                    ? 'Global Default'
                    : `Tenant: ${toolsQuery.data?.customer_name || server.customer_name || 'Current Tenant'}`}
                </span>
                <span className={`px-2 py-0.5 rounded border text-xs font-medium capitalize ${healthBadgeClass(activeHealth)}`}>
                  {activeHealth}
                </span>
              </div>
              <div className="text-xs text-muted-foreground font-mono truncate">
                {server.slug} · {server.endpoint_url}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-field hover:bg-surface-container text-muted-foreground cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3">
              <span>{tools.length} tools · {agentOnCount} Agent · {gatewayOnCount} Gateway · {resources.length} resources</span>
              {activeTestedAt && <span>Tested: {new Date(activeTestedAt).toLocaleString()}</span>}
              {activeSyncedAt && <span>Synced: {new Date(activeSyncedAt).toLocaleString()}</span>}
            </div>
            {canManage && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={testConnMutation.isPending || blockedByGlobal}
                  onClick={() => testConnMutation.mutate()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant/60 bg-surface-container hover:bg-surface-container-high text-foreground text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  {testConnMutation.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
                  Test Connection
                </button>
                <button
                  type="button"
                  disabled={syncMutation.isPending || blockedByGlobal}
                  onClick={() => syncMutation.mutate()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
              </div>
            )}
          </div>

          {/* Optional Per-Server Auto-Sync Schedule (OFF by default, 24h default) */}
          {canEditSchedule && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-outline-variant/40 bg-surface-container px-3 py-1.5 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={Boolean(server.auto_sync_enabled)}
                    disabled={scheduleMutation.isPending}
                    onChange={(e) =>
                      scheduleMutation.mutate({
                        auto_sync_enabled: e.target.checked,
                        auto_sync_interval_hours: server.auto_sync_interval_hours || 24,
                      })
                    }
                  />
                  Auto-sync &amp; health check
                </label>
                {server.auto_sync_enabled && (
                  <select
                    value={server.auto_sync_interval_hours || 24}
                    disabled={scheduleMutation.isPending}
                    onChange={(e) =>
                      scheduleMutation.mutate({
                        auto_sync_enabled: true,
                        auto_sync_interval_hours: Number(e.target.value),
                      })
                    }
                    className="px-1.5 py-0.5 rounded border border-outline-variant/60 bg-surface-container-low text-xs"
                  >
                    <option value={6}>Every 6h</option>
                    <option value={12}>Every 12h</option>
                    <option value={24}>Every 24h</option>
                    <option value={168}>Weekly (7d)</option>
                  </select>
                )}
              </div>
              <span className="text-muted-foreground">
                {server.auto_sync_enabled && server.next_sync_at
                  ? `Next: ${new Date(server.next_sync_at).toLocaleString()}`
                  : 'Off (manual sync only)'}
              </span>
            </div>
          )}

          {blockedByGlobal && (
            <div className="rounded-field border border-warning/40 bg-warning/10 p-2 text-xs text-warning">
              This generic MCP server is disabled globally by System Admin. Test and Sync are paused.
            </div>
          )}

          {bannerMsg && (
            <div
              className={`rounded-field border p-2 text-xs flex items-center justify-between gap-2 ${
                bannerMsg.kind === 'ok'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-error/40 bg-error/10 text-error'
              }`}
            >
              <span>{bannerMsg.text}</span>
              {bannerMsg.code === 'auth_failed' && canManage && (
                <button
                  type="button"
                  onClick={() => (isGeneric && !isSystemAdmin ? onOverrideCredentials?.() : onEditCredentials?.())}
                  className="underline font-semibold shrink-0 cursor-pointer"
                >
                  {isGeneric && !isSystemAdmin ? 'Override Creds' : 'Edit Credentials'}
                </button>
              )}
            </div>
          )}

          {sysGlobalView && (
            <div className="rounded-field border border-outline-variant/60 bg-surface-container p-2 text-xs text-muted-foreground">
              Global defaults only — tools toggled ON here become eligible for tenants. Assign tenants and enable per-tenant access using the <strong className="text-foreground">Tenants</strong> button on this server.
            </div>
          )}

          {!bannerMsg && activeError && (
            <div className="rounded-field border border-error/40 bg-error/10 p-2 text-xs text-error">
              Last error: {activeError}
            </div>
          )}

          {lastStages.length > 0 && (
            <div className="rounded-field border border-outline-variant/50 bg-surface-container p-2.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">{lastStagesLabel}</span>
                <button
                  type="button"
                  onClick={() => setLastStages([])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant/70 bg-surface-container-low hover:bg-surface-container-high text-foreground text-xs font-medium cursor-pointer"
                >
                  Hide ▲
                </button>
              </div>
              <div className="space-y-1">
                {lastStages.map((st, idx) => (
                  <div key={`${st.stage}-${idx}`} className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      {st.status === 'passed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      ) : st.status === 'failed' ? (
                        <XCircle className="h-3.5 w-3.5 text-error shrink-0 mt-0.5" />
                      ) : st.status === 'warning' ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-warning shrink-0 mt-0.5" />
                      ) : (
                        <span className="h-3.5 w-3.5 inline-flex items-center justify-center text-muted-foreground shrink-0">–</span>
                      )}
                      <div className="min-w-0">
                        <span className="font-medium text-foreground">{st.label}</span>
                        {st.detail && (
                          <div className={st.status === 'failed' ? 'text-error break-all' : 'text-muted-foreground break-all'}>
                            {st.detail}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground shrink-0">
                      {st.latency_ms > 0 ? `${st.latency_ms}ms` : st.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="px-6 pt-2 border-b border-outline-variant/50 flex items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => {
              setTab('tools');
              setTestingTool(null);
            }}
            className={`pb-2 border-b-2 font-medium cursor-pointer ${
              tab === 'tools' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
            }`}
          >
            Tools ({tools.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('resources');
              setTestingTool(null);
            }}
            className={`pb-2 border-b-2 font-medium cursor-pointer ${
              tab === 'resources' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'
            }`}
          >
            Resources ({resources.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          {tab === 'tools' && testingTool ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => setTestingTool(null)}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    ← Back to tools list
                  </button>
                  <h3 className="text-sm font-semibold text-foreground font-mono">{testingTool.name}</h3>
                  {testingTool.description && (
                    <p className="text-xs text-muted-foreground">{testingTool.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setJsonMode((m) => !m)}
                  className="px-2 py-1 rounded border border-outline-variant/60 text-xs hover:bg-surface-container cursor-pointer"
                >
                  {jsonMode ? 'Form View' : 'Raw JSON'}
                </button>
              </div>

              <div className="rounded-field border border-warning/40 bg-warning/10 p-2.5 text-xs text-warning flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>Live tool call executes against the remote MCP server and may modify external data.</span>
              </div>

              {jsonMode ? (
                <div className="space-y-1">
                  {schemaInfo?.hasComplex && (
                    <p className="text-xs text-muted-foreground">
                      This tool uses nested or complex JSON Schema fields — edit arguments as Raw JSON.
                    </p>
                  )}
                  <textarea
                    rows={8}
                    value={rawJson}
                    onChange={(e) => setRawJson(e.target.value)}
                    className="w-full rounded-field border border-outline-variant/60 bg-surface-container p-2.5 font-mono text-xs"
                    placeholder="{}"
                  />
                </div>
              ) : schemaInfo && schemaInfo.keys.length === 0 ? (
                <div className="rounded-field border border-dashed border-outline-variant/60 p-4 text-center text-xs text-muted-foreground">
                  No input arguments required.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {schemaInfo?.keys.map((key) => {
                    const prop = schemaInfo.props[key] ?? {};
                    const isReq = schemaInfo.required.has(key);
                    const pType = String(prop.type || 'string');
                    const enumVals = Array.isArray(prop.enum) ? (prop.enum as string[]) : null;
                    return (
                      <div key={key} className="space-y-1">
                        <label className="text-xs font-medium text-foreground flex items-center gap-1">
                          <span className="font-mono">{key}</span>
                          {isReq && <span className="text-error">*</span>}
                          <span className="text-muted-foreground font-normal">({pType})</span>
                        </label>
                        {enumVals ? (
                          <select
                            value={String(formValues[key] ?? '')}
                            onChange={(e) => setFormValues((v) => ({ ...v, [key]: e.target.value }))}
                            className="w-full px-2.5 py-1.5 rounded border border-outline-variant/60 bg-surface-container text-xs"
                          >
                            <option value="">Select…</option>
                            {enumVals.map((ev) => (
                              <option key={ev} value={ev}>{ev}</option>
                            ))}
                          </select>
                        ) : pType === 'boolean' ? (
                          <input
                            type="checkbox"
                            checked={Boolean(formValues[key])}
                            onChange={(e) => setFormValues((v) => ({ ...v, [key]: e.target.checked }))}
                          />
                        ) : (
                          <input
                            type={pType === 'number' || pType === 'integer' ? 'number' : 'text'}
                            value={formValues[key] === undefined ? '' : String(formValues[key])}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const next =
                                pType === 'number' || pType === 'integer'
                                  ? raw === ''
                                    ? undefined
                                    : Number(raw)
                                  : raw;
                              setFormValues((v) => ({ ...v, [key]: next }));
                            }}
                            placeholder={String(prop.description || '')}
                            className="w-full px-2.5 py-1.5 rounded border border-outline-variant/60 bg-surface-container text-xs"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {isSystemAdmin && !serverEffectiveOn && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">
                    Audit Reason (required when testing a disabled server)
                  </label>
                  <input
                    type="text"
                    value={testReason}
                    onChange={(e) => setTestReason(e.target.value)}
                    placeholder="e.g., Verifying upstream fix before re-enabling"
                    className="w-full px-2.5 py-1.5 rounded border border-outline-variant/60 bg-surface-container text-xs"
                  />
                </div>
              )}

              <button
                type="button"
                disabled={runToolMutation.isPending}
                onClick={() => runToolMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {runToolMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Run Live Tool Call
              </button>

              {testError && (
                <div className="rounded-field border border-error/40 bg-error/10 p-2.5 text-xs text-error">
                  {testError}
                </div>
              )}

              {testResult && (
                <div className="rounded-field border border-outline-variant/60 bg-surface-container p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      {testResult.is_error || testResult.protocol_error ? (
                        <span className="inline-flex items-center gap-1 text-error font-semibold">
                          <XCircle className="h-3.5 w-3.5" />
                          {testResult.protocol_error ? 'Protocol Error' : 'Tool Error (isError)'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-primary font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Success
                        </span>
                      )}
                      <span className="text-muted-foreground">{testResult.latency_ms}ms</span>
                      <span className="font-mono text-muted-foreground">trace: {testResult.trace_id}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(JSON.stringify(testResult, null, 2))}
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>

                  {testResult.protocol_error ? (
                    <pre className="text-xs font-mono text-error whitespace-pre-wrap break-all">
                      {testResult.protocol_error}
                    </pre>
                  ) : !showRawOutput ? (
                    <div className="rounded bg-surface-container-low p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">
                        Safe preview: {testResult.content.length} block
                        {testResult.content.length === 1 ? '' : 's'} (
                        {JSON.stringify(testResult.content).length} bytes)
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRawOutput(true)}
                        className="px-2 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high text-foreground font-medium cursor-pointer"
                      >
                        Reveal raw output
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setShowRawOutput(false)}
                          className="text-[11px] text-muted-foreground underline hover:text-foreground cursor-pointer"
                        >
                          Hide raw output
                        </button>
                      </div>
                      {testResult.content.map((block, idx) => {
                        const bType = String(block.type || 'text');
                        if (bType === 'text') {
                          return (
                            <pre
                              key={idx}
                              className="rounded bg-surface-container-low p-2 text-xs font-mono whitespace-pre-wrap break-words max-h-64 overflow-y-auto"
                            >
                              {String(block.text ?? '')}
                            </pre>
                          );
                        }
                        if (bType === 'image') {
                          return (
                            <div key={idx} className="text-xs text-muted-foreground rounded bg-surface-container-low p-2">
                              [Image content: {String(block.mimeType || 'image')}]
                            </div>
                          );
                        }
                        return (
                          <pre
                            key={idx}
                            className="rounded bg-surface-container-low p-2 text-xs font-mono whitespace-pre-wrap break-words max-h-64 overflow-y-auto"
                          >
                            {JSON.stringify(block, null, 2)}
                          </pre>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : tab === 'tools' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tools..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-xs"
                  />
                </div>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as ToolFilter)}
                  aria-label="Filter tools by status"
                  className="px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-xs"
                >
                  <option value="all">Filter: All</option>
                  <option value="agent_on">Agent ON</option>
                  <option value="gateway_on">Gateway ON</option>
                  <option value="schema_changed">Schema Changed</option>
                  <option value="stale">Missing</option>
                </select>
                {categories.length > 0 && (
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filter tools by category"
                    className="px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-xs"
                  >
                    <option value="all">Category: All</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {canManage && isTenantOnGenericView && tools.some((t) => !t.is_stale && !t.global_enabled_for_agent) && (
                <div className="rounded-field border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {tools.filter((t) => !t.is_stale && !t.global_enabled_for_agent).length} tool(s) are currently <strong>off globally</strong>. Enable them in <strong>Global view</strong> (clear the tenant filter) before assigning them to this tenant.
                  </span>
                </div>
              )}

              {canManage && filteredTools.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Showing {filteredTools.length} of {tools.length} tools
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bulkEnableIds.length === 0 || bulkToggleMutation.isPending}
                      onClick={() => bulkToggleMutation.mutate({ toolIds: bulkEnableIds, enabled: true })}
                      className="px-2.5 py-1 rounded border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Enable All{bulkEnableIds.length > 0 ? ` (${bulkEnableIds.length})` : ''}
                    </button>
                    <button
                      type="button"
                      disabled={bulkDisableIds.length === 0 || bulkToggleMutation.isPending}
                      onClick={() => bulkToggleMutation.mutate({ toolIds: bulkDisableIds, enabled: false })}
                      className="px-2.5 py-1 rounded border border-outline-variant/60 bg-surface-container hover:bg-surface-container-high text-foreground font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Disable All{bulkDisableIds.length > 0 ? ` (${bulkDisableIds.length})` : ''}
                    </button>
                  </div>
                </div>
              )}

              {toolsQuery.isLoading ? (
                <p className="text-muted-foreground py-6 text-center">Loading tools…</p>
              ) : filteredTools.length === 0 ? (
                <div className="rounded-card border border-dashed border-outline-variant/60 p-6 text-center text-muted-foreground">
                  {activeSyncedAt
                    ? 'Connected successfully, but this server exposes no matching tools.'
                    : 'Not synced yet. Click "Sync Now" to discover tools and resources.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredTools.map((tool) => {
                    const isTenantOnGeneric = isGeneric && !sysGlobalView;
                    const agentChecked = isTenantOnGeneric ? Boolean(tool.tenant_enabled_for_agent) : tool.global_enabled_for_agent;
                    const gwChecked = isTenantOnGeneric ? Boolean(tool.tenant_exposed_via_gateway) : tool.global_exposed_via_gateway;
                    const agentBlocked = tool.is_stale || (isTenantOnGeneric && !tool.global_enabled_for_agent);
                    const gwBlocked = tool.is_stale || (isTenantOnGeneric && !tool.global_exposed_via_gateway);

                    return (
                      <div
                        key={tool.id}
                        className="rounded-field border border-outline-variant/40 bg-surface-container p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-foreground">{tool.name}</span>
                              {tool.category && (
                                <span className="px-1.5 py-0.5 rounded bg-secondary text-foreground text-xs">
                                  {tool.category}
                                </span>
                              )}
                              {tool.is_stale && (
                                <span
                                  title="Tool is missing from the last upstream sync and is disabled. Remove stale entry or re-sync upstream."
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-error/40 bg-error/10 text-error text-xs font-medium"
                                >
                                  <XCircle className="h-3 w-3" /> Missing from upstream
                                </span>
                              )}
                              {tool.schema_changed_at && !tool.is_stale && (
                                <span
                                  title="Input schema changed during sync; toggles auto-paused. Review before re-enabling."
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-warning/40 bg-warning/10 text-warning text-xs font-medium"
                                >
                                  <AlertTriangle className="h-3 w-3" /> Schema changed — review
                                </span>
                              )}
                            </div>
                            {tool.description && (
                              <p className="text-xs text-muted-foreground line-clamp-2">{tool.description}</p>
                            )}
                          </div>

                          {canManage && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!tool.is_stale && (
                                <button
                                  type="button"
                                  onClick={() => openTester(tool)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high text-xs cursor-pointer"
                                >
                                  <Play className="h-3 w-3" /> Test Call
                                </button>
                              )}
                              {tool.is_stale && (isSystemAdmin || !isGeneric) && (
                                <button
                                  type="button"
                                  onClick={() => removeStaleMutation.mutate(tool.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-error/40 text-error hover:bg-error/10 text-xs cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" /> Remove stale
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {canManage && (
                          <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-outline-variant/30 text-xs">
                            <label
                              className={`inline-flex items-center gap-1.5 ${
                                agentBlocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={agentChecked}
                                disabled={agentBlocked || toggleToolMutation.isPending}
                                onChange={(e) =>
                                  toggleToolMutation.mutate({
                                    toolId: tool.id,
                                    field: 'enabled_for_agent',
                                    value: e.target.checked,
                                  })
                                }
                              />
                              <span>{sysGlobalView ? 'Allow Globally for Designers' : 'Allow for Designers / Agents'}</span>
                              {isTenantOnGeneric && !tool.global_enabled_for_agent && (
                                <span className="text-xs text-muted-foreground">(off globally)</span>
                              )}
                              {!tool.is_stale && tool.enabled_for_agent && (
                                <Link
                                  href="/studio/agents"
                                  className="text-xs font-medium text-primary hover:underline ml-1"
                                >
                                  Use in Agents →
                                </Link>
                              )}
                            </label>

                            <label
                              className={`inline-flex items-center gap-1.5 ${
                                gwBlocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={gwChecked}
                                disabled={gwBlocked || toggleToolMutation.isPending}
                                onChange={(e) =>
                                  toggleToolMutation.mutate({
                                    toolId: tool.id,
                                    field: 'exposed_via_gateway',
                                    value: e.target.checked,
                                  })
                                }
                              />
                              <span>Gateway MCP</span>
                              <span className="px-1 py-0.5 rounded bg-secondary text-xs text-muted-foreground">
                                Pending #15
                              </span>
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            resourcesQuery.isLoading ? (
              <p className="text-muted-foreground py-6 text-center">Loading resources…</p>
            ) : resources.length === 0 ? (
              <div className="rounded-card border border-dashed border-outline-variant/60 p-6 text-center text-muted-foreground">
                This server does not advertise MCP resources (or none were discovered yet).
              </div>
            ) : (
              <div className="space-y-2">
                {resources.map((res) => (
                  <div
                    key={res.id}
                    className="rounded-field border border-outline-variant/40 bg-surface-container p-3 space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-foreground">{res.name}</span>
                      {res.mime_type && (
                        <span className="px-1.5 py-0.5 rounded bg-secondary font-mono text-xs">
                          {res.mime_type}
                        </span>
                      )}
                      {res.is_stale && (
                        <span className="px-1.5 py-0.5 rounded border border-error/40 text-error text-xs">
                          Missing from upstream
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-xs text-muted-foreground break-all">{res.uri}</div>
                    {res.description && (
                      <p className="text-xs text-muted-foreground">{res.description}</p>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

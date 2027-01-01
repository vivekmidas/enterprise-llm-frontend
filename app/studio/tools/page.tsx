'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { renderNodeIcon, renderNodeTypeIconBadge } from '@/lib/icons';
import {
  FileJson,
  FlaskConical,
  LayoutGrid,
  List,
  Loader2,
  Plug,
  Plus,
  Search,
  Settings,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { JsonTreeView } from '@/app/components/JsonTreeView';
import { Tooltip } from '@/app/components/Tooltip';
import { Badge } from '@/app/components/ui';
import { getCategory, resolveThemeColor } from '@/app/components/component-categoriees';
import type {
  StudioBaseToolSummary,
  TenantResourceSummary,
  TenantToolSummary,
} from '@/lib/types/studio';
import { useStudio } from '../context/StudioContext';
import StudioConfigToolsDrawer from '../components/StudioConfigToolsDrawer';
import StudioToolMcpModal, { type McpModalTool } from '../components/StudioToolMcpModal';
import StudioAssignToolMcpModal from '../components/StudioAssignToolMcpModal';
import StudioToolTestDrawer, { type ToolTestTarget } from '../components/StudioToolTestDrawer';
import StudioResourceDrawer from '../components/StudioResourceDrawer';
import StudioV2ToolDrawer from '../components/StudioV2ToolDrawer';

const buildSampleFromParamNames = (paramNames?: string[]): Record<string, any> => {
  const sample: Record<string, any> = {};
  (paramNames ?? []).forEach((k) => {
    sample[k] = `sample_${k}`;
  });
  return sample;
};

const renderToolAvatar = (item: {
  icon?: string | null;
  label?: string | null;
  name: string;
  color?: string | null;
  category_color?: string | null;
  category?: string | null;
  group?: string | null;
}) => {
  const fallbackCategory = getCategory(item.category || item.group || undefined);
  const themeColor = resolveThemeColor(
    item.category_color,
    item.color,
    fallbackCategory?.color,
  );
  const iconBgColor =
    themeColor.startsWith('#') && themeColor.length === 7
      ? `${themeColor}18`
      : `color-mix(in srgb, ${themeColor} 12%, transparent)`;
  const displayLabel = item.label || item.name;

  return (
    <Tooltip content={displayLabel}>
      <span
        tabIndex={0}
        aria-label={displayLabel}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-field border border-border/60 shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        style={{ backgroundColor: iconBgColor, color: themeColor }}
      >
        {renderNodeIcon(item.icon, themeColor, {
          className: 'h-4 w-4 shrink-0',
          fallbackIcon: fallbackCategory?.icon,
        })}
      </span>
    </Tooltip>
  );
};

export default function StudioToolsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { selectedCustomerId, isSystemAdmin, isTenantAdmin, canCreate } = useStudio();

  const rawSub = searchParams?.get('subtab');
  const initialSubtab: 'tools' | 'resources' | 'base-mcp' =
    rawSub === 'resources'
      ? 'resources'
      : rawSub === 'base-mcp'
        ? 'base-mcp'
        : 'tools';
  const [subtab, setSubtab] = useState<'tools' | 'resources' | 'base-mcp'>(initialSubtab);
  const [resourceDrawer, setResourceDrawer] = useState<{
    open: boolean;
    resourceId?: string | null;
    baseNodeName?: string | null;
    zIndexClass?: string;
    backdropClassName?: string;
  }>({ open: false });
  const [configToolsDrawer, setConfigToolsDrawer] = useState<{
    open: boolean;
    resource: TenantResourceSummary | null;
  }>({ open: false, resource: null });
  const [v2ToolDrawer, setV2ToolDrawer] = useState<{
    open: boolean;
    toolId?: string | null;
    parentResourceId?: string | null;
  }>({ open: false });
  const [taxonomy, setTaxonomy] = useState<'all' | 'triggers' | 'models' | 'tools' | 'agents'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [baseNodeFilter, setBaseNodeFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState(searchParams?.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams?.get('q') || '');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const [selectedContractTool, setSelectedContractTool] = useState<StudioBaseToolSummary | null>(null);
  const [testTarget, setTestTarget] = useState<ToolTestTarget | null>(null);
  const [mcpModalTool, setMcpModalTool] = useState<McpModalTool | null>(null);
  const [assignMcpTool, setAssignMcpTool] = useState<TenantToolSummary | null>(null);
  const [deleteConfirmTool, setDeleteConfirmTool] = useState<TenantToolSummary | null>(null);

  useEffect(() => {
    const paramSub = searchParams?.get('subtab');
    if (paramSub === 'tools' || paramSub === 'configured') {
      setSubtab('tools');
    } else if (paramSub === 'resources' || paramSub === 'base-mcp') {
      setSubtab(paramSub);
    }
    if (searchParams?.get('action') === 'create') {
      setV2ToolDrawer({
        open: true,
        parentResourceId: null,
      });
      const params = new URLSearchParams(searchParams?.toString() || '');
      params.delete('action');
      params.delete('base');
      router.replace(`/studio/tools?${params.toString()}`);
    }
  }, [searchParams, router]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Always load unfiltered Base Tools list so dropdown options stay independent of active filters
  const allToolsQuery = useQuery(
    studioQueries.tools({
      tab: 'all',
      taxonomy: 'all',
      q: '',
      customerId: selectedCustomerId,
      limit: 100,
      offset: 0,
    }),
  );

  const data = allToolsQuery.data;
  const allBaseTools = data?.base_tools ?? [];
  const baseTools = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    return allBaseTools.filter((t) => {
      if (taxonomy !== 'all' && t.taxonomy !== taxonomy) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (baseNodeFilter !== 'all' && t.name !== baseNodeFilter) return false;
      if (
        q &&
        !(
          t.name.toLowerCase().includes(q) ||
          (t.label && t.label.toLowerCase().includes(q)) ||
          (t.description && t.description.toLowerCase().includes(q))
        )
      ) {
        return false;
      }
      return true;
    });
  }, [allBaseTools, taxonomy, categoryFilter, baseNodeFilter, debouncedSearch]);
  const categories = data?.categories ?? [];
  const baseNodeOptions = useMemo(
    () =>
      allBaseTools
        .map((tool) => ({ name: tool.name, label: tool.label || tool.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [allBaseTools],
  );
  const selectedCategoryLabel =
    categoryFilter !== 'all'
      ? categories.find((c) => c.id === categoryFilter)?.label ?? categoryFilter
      : null;
  const selectedBaseNodeLabel =
    baseNodeFilter !== 'all'
      ? baseNodeOptions.find((n) => n.name === baseNodeFilter)?.label ?? baseNodeFilter
      : null;
  const TAXONOMY_LABELS: Record<'triggers' | 'models' | 'tools' | 'agents', string> = {
    triggers: 'Triggers',
    models: 'Models / LLMs',
    tools: 'Tools',
    agents: 'Agents & Guardrails',
  };
  const activeFilterChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (categoryFilter !== 'all' && selectedCategoryLabel) {
    activeFilterChips.push({
      key: 'category',
      label: `Category: ${selectedCategoryLabel}`,
      onRemove: () => setCategoryFilter('all'),
    });
  }
  if (baseNodeFilter !== 'all' && selectedBaseNodeLabel) {
    activeFilterChips.push({
      key: 'base-node',
      label: `Base Node: ${selectedBaseNodeLabel}`,
      onRemove: () => setBaseNodeFilter('all'),
    });
  }
  if (subtab === 'base-mcp' && taxonomy !== 'all') {
    activeFilterChips.push({
      key: 'taxonomy',
      label: `Taxonomy: ${TAXONOMY_LABELS[taxonomy]}`,
      onRemove: () => setTaxonomy('all'),
    });
  }
  if (debouncedSearch) {
    activeFilterChips.push({
      key: 'search',
      label: `Search: "${debouncedSearch}"`,
      onRemove: () => {
        setSearchInput('');
        setDebouncedSearch('');
      },
    });
  }
  const mcpServers = data?.mcp_servers ?? [];

  const resourcesQuery = useQuery(
    studioQueries.resources({
      customerId: selectedCustomerId,
      categoryId: categoryFilter !== 'all' ? categoryFilter : null,
      baseNodeName: baseNodeFilter !== 'all' ? baseNodeFilter : null,
      q: debouncedSearch,
    }),
  );
  const v2ToolsQuery = useQuery(
    studioQueries.v2Tools({
      customerId: selectedCustomerId,
      categoryId: categoryFilter !== 'all' ? categoryFilter : null,
      baseNodeName: baseNodeFilter !== 'all' ? baseNodeFilter : null,
      q: debouncedSearch,
    }),
  );
  const tenantResources = resourcesQuery.data?.items ?? [];
  const v2Tools = v2ToolsQuery.data?.items ?? [];

  const switchSubtab = (next: 'tools' | 'resources' | 'base-mcp') => {
    setSubtab(next);
    const params = new URLSearchParams(searchParams?.toString() || '');
    params.set('subtab', next);
    router.replace(`/studio/tools?${params.toString()}`);
  };

  const toggleEnabledMutation = useMutation({
    mutationFn: ({ toolId, nextEnabled }: { toolId: string; nextEnabled: boolean }) =>
      api.updateStudioV2Tool(
        toolId,
        { is_enabled: nextEnabled },
        selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: studioQueries.all() }),
  });

  const toggleMcpMutation = useMutation({
    mutationFn: ({ toolId, nextExposed }: { toolId: string; nextExposed: boolean }) =>
      api.updateStudioV2Tool(
        toolId,
        { is_mcp_exposed: nextExposed },
        selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      ),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      if (updated.is_mcp_exposed) {
        setMcpModalTool({
          name: updated.name,
          slug: updated.slug,
          description: updated.description,
          is_mcp_exposed: updated.is_mcp_exposed,
          mcp_tool_spec: updated.mcp_tool_spec,
        });
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (toolId: string) =>
      api.deleteStudioV2Tool(
        toolId,
        selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      ),
    onSuccess: () => {
      setDeleteConfirmTool(null);
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
    },
  });

  const openV2ToolMcpModal = async (tool: TenantToolSummary) => {
    try {
      const detail = await api.getStudioV2Tool(
        tool.id,
        selectedCustomerId && selectedCustomerId !== 'all' ? selectedCustomerId : undefined,
      );
      setMcpModalTool({
        name: detail.name,
        slug: detail.slug,
        description: detail.description,
        is_mcp_exposed: detail.is_mcp_exposed,
        mcp_tool_spec: detail.mcp_tool_spec,
      });
    } catch {
      setMcpModalTool({
        name: tool.name,
        slug: tool.slug,
        description: tool.description,
        is_mcp_exposed: tool.is_mcp_exposed,
      });
    }
  };

  const openV2ToolTest = (tool: TenantToolSummary) => {
    setTestTarget({
      mode: 'v2',
      title: tool.name,
      subtitle: `${tool.slug} · v${tool.active_version_number} · Resource: ${tool.parent_resource_slug || tool.parent_resource_name || ''}`,
      toolId: tool.id,
      baseNodeName: tool.base_node_name || undefined,
      canTest: Boolean(tool.is_enabled),
      disabledReason: 'This tool is currently disabled. Enable it to run live tests.',
      sampleInput: buildSampleFromParamNames(tool.exposed_param_names),
      customerId: selectedCustomerId,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="type-headline-small text-foreground flex items-center gap-2.5">
            <Wrench className="h-6 w-6 text-success" />
            <span>Tools &amp; Node Configs</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Build bottom-up: <strong>1. Base Nodes</strong> (blueprints) → <strong>2. Node Configs</strong> (credentials &amp; settings) → <strong>3. Tools</strong> (concrete actions).
          </p>
        </div>

        {/* {canCreate && (
          <button
            type="button"
            onClick={() =>
              setV2ToolDrawer({
                open: true,
                parentResourceId: tenantResources[0]?.id ?? null,
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-field bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:bg-primary/90 shadow-xs cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Create Tool</span>
          </button>
        )} */}
      </div>

      {/* Sub-Tabs + Category & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div
          className="inline-flex rounded-card bg-secondary p-1"
          role="tablist"
          aria-label="Tools catalog tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'base-mcp'}
            onClick={() => switchSubtab('base-mcp')}
            className={`px-3.5 py-2 rounded-field text-xs font-semibold transition-colors cursor-pointer ${
              subtab === 'base-mcp'
                ? 'bg-card text-primary shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            1. Base Nodes ({data?.base_tools_total ?? allBaseTools.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'resources'}
            onClick={() => switchSubtab('resources')}
            className={`px-3.5 py-2 rounded-field text-xs font-semibold transition-colors cursor-pointer ${
              subtab === 'resources'
                ? 'bg-card text-primary shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            2. Node Configs ({tenantResources.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'tools'}
            onClick={() => switchSubtab('tools')}
            className={`px-3.5 py-2 rounded-field text-xs font-semibold transition-colors cursor-pointer ${
              subtab === 'tools'
                ? 'bg-card text-primary shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            3. Tools ({v2Tools.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {categories.length > 0 && (
            <select
              aria-label="Filter tools by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-card border border-border bg-card text-xs font-medium text-foreground outline-none focus:border-primary cursor-pointer"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          )}

          {baseNodeOptions.length > 0 && (
            <select
              aria-label="Filter tools by base node"
              value={baseNodeFilter}
              onChange={(e) => setBaseNodeFilter(e.target.value)}
              className="px-3 py-1.5 rounded-card border border-border bg-card text-xs font-medium text-foreground outline-none focus:border-primary cursor-pointer max-w-52"
            >
              <option value="all">All Base Nodes</option>
              {baseNodeOptions.map((node) => (
                <option key={node.name} value={node.name}>
                  {node.label}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 sm:w-60">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search tools..."
              aria-label="Search tools catalog"
              className="w-full pl-8 pr-3 py-1.5 rounded-card border border-border bg-card text-xs text-foreground focus:border-primary outline-none"
            />
          </div>
        </div>
      </div>

      {/* Removable Active Filter Chips (each filter can be removed independently) */}
      {activeFilterChips.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Active filters"
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Filters:
          </span>
          {activeFilterChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label} filter`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-primary/20 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {activeFilterChips.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setBaseNodeFilter('all');
                setTaxonomy('all');
                setSearchInput('');
                setDebouncedSearch('');
              }}
              className="text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-2 cursor-pointer ml-1"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {subtab === 'resources' ? (
        /* Sub-Tab 2: Tier-1 Tenant Resources ONLY (EPIC-RESOURCE-001) */
        <section className="space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Node Configs ({tenantResources.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Tenant settings &amp; locked <code className="font-mono">system_properties</code> (host, port, username, password, API tokens). Inherited live by Tools; hidden from MCP &amp; Agents.
                </p>
              </div>
              {(isTenantAdmin || isSystemAdmin) && (
                <button
                  type="button"
                  onClick={() => setResourceDrawer({ open: true })}
                  className="inline-flex items-center gap-1.5 rounded-card bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Node Config</span>
                </button>
              )}
            </div>

            {resourcesQuery.isPending ? (
              <div className="space-y-2">
                {[1, 2].map((k) => (
                  <div key={k} className="h-20 rounded-card bg-card border border-border animate-pulse" />
                ))}
              </div>
            ) : tenantResources.length === 0 ? (
              <div className="rounded-card border border-dashed border-border bg-card p-8 text-center space-y-2">
                <p className="text-sm font-medium text-foreground">No Node Config configured yet,</p>
                <p className="text-xs text-muted-foreground">
                  Create a Tier-1 Node Config (e.g., SQLite DB, MySQL DB, Ollama Server) to start deriving reusable Tools.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border rounded-card border border-border bg-card overflow-hidden">
                {tenantResources.map((r) => (
                  <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{r.name}</span>
                        <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground">
                          {r.base_node_label || r.base_node_name}
                        </span>
                        <Badge variant={r.resource_mode === 'RUNNABLE' ? 'success' : 'neutral'}>
                          {r.resource_mode === 'RUNNABLE' ? 'Runnable Tool' : 'Base Only (Parent)'}
                        </Badge>
                        {r.category_label && (
                          <Badge variant="neutral">{r.category_label}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <code className="font-mono">{r.slug}</code> ·{' '}
                        {r.child_tool_count > 0 ? (
                          <button
                            type="button"
                            onClick={() => setConfigToolsDrawer({ open: true, resource: r })}
                            className="font-semibold text-primary hover:underline cursor-pointer"
                          >
                            {r.child_tool_count} child tool(s)
                          </button>
                        ) : (
                          <span>{r.child_tool_count} child tool(s)</span>
                        )}{' '}
                        inheriting live
                        {r.description ? ` · ${r.description}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => setV2ToolDrawer({ open: true, parentResourceId: r.id })}
                          className="inline-flex items-center gap-1 rounded-field bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Create Tool
                        </button>
                      )}
                      {(isTenantAdmin || isSystemAdmin) && (
                        <button
                          type="button"
                          onClick={() => setResourceDrawer({ open: true, resourceId: r.id })}
                          className="rounded-field border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
                        >
                          Edit Config
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : subtab === 'tools' ? (
        /* Sub-Tab 1 (Default): User-Created Tier-2 Versioned Tools (EPIC-RESOURCE-001) */
        <section className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Tools ({v2Tools.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Versioned Tools created from your Tier-1 Resources — callable by Agents, DAGs, and explicit Inbound MCP.
                </p>
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={() =>
                    setV2ToolDrawer({
                      open: true,
                      parentResourceId: tenantResources[0]?.id ?? null,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-card bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Tool</span>
                </button>
              )}
            </div>

            {v2ToolsQuery.isPending ? (
              <div className="space-y-2">
                {[1, 2, 3].map((k) => (
                  <div key={k} className="h-24 rounded-card bg-card border border-border animate-pulse" />
                ))}
              </div>
            ) : v2Tools.length === 0 ? (
              <div className="rounded-card border border-dashed border-border bg-card p-10 text-center space-y-3">
                <div className="mx-auto h-12 w-12 rounded-card bg-primary/10 text-primary flex items-center justify-center">
                  <Wrench className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-foreground">No Tools Created Yet</h3>
                <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                  Create a Tier-1 Resource from a Base Node (mark it Runnable for zero-config nodes, or derive versioned Tools from it) to use in Agents, Workflows, and MCP.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                  {canCreate && tenantResources.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setV2ToolDrawer({ open: true, parentResourceId: tenantResources[0].id })}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Create Tool</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => switchSubtab('resources')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-field border border-border bg-card text-foreground text-xs font-semibold hover:bg-secondary cursor-pointer"
                  >
                    Manage Tier-1 Resources
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-border rounded-card border border-border bg-card overflow-hidden">
                {v2Tools.map((t) => (
                  <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{t.name}</span>
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                          {t.slug}
                        </code>
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                          v{t.active_version_number}
                        </span>
                        {t.is_mcp_exposed && (
                          <Badge variant="success" title="Exposed on default /api/mcp endpoint">
                            MCP: default (/api/mcp)
                          </Badge>
                        )}
                        {(t.hosted_mcp_bindings ?? []).map((b) => (
                          <Badge
                            key={`${t.id}-${b.server_id}`}
                            variant={b.is_enabled ? 'success' : 'neutral'}
                            title={`${b.endpoint_url} · Auth: ${b.auth_required ? b.auth_type : 'none'}${b.required_scopes.length ? ` · Scopes: ${b.required_scopes.join(', ')}` : ''}`}
                          >
                            MCP: {b.server_slug}
                            {b.auth_required
                              ? ` · ${b.auth_type}${b.required_scopes.length ? ` (${b.required_scopes.join(', ')})` : ''}`
                              : ' · no auth'}
                          </Badge>
                        ))}
                        {t.category_label && (
                          <Badge variant="neutral">{t.category_label}</Badge>
                        )}
                        {t.hitl_policy === 'ADMIN_REQUIRED' && (
                          <Badge variant="warning">HITL Locked</Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          from{' '}
                          {(isTenantAdmin || isSystemAdmin) && t.parent_resource_id ? (
                            <button
                              type="button"
                              onClick={() =>
                                setResourceDrawer({
                                  open: true,
                                  resourceId: t.parent_resource_id,
                                })
                              }
                              className="font-mono font-medium text-primary hover:underline cursor-pointer"
                            >
                              {t.parent_resource_slug}
                            </button>
                          ) : (
                            <code className="font-mono text-foreground">{t.parent_resource_slug}</code>
                          )}
                        </span>
                      </div>
                      {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {t.author_name && (
                          <span>
                            Author: <strong className="text-foreground font-medium">{t.author_name}</strong>
                          </span>
                        )}
                        <span>
                          Inputs:{' '}
                          {t.exposed_param_names.length > 0
                            ? t.exposed_param_names.map((p) => (
                                <code
                                  key={p}
                                  className="mr-1 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
                                >
                                  {p}
                                </code>
                              ))
                            : 'None'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={toggleEnabledMutation.isPending}
                        onClick={() =>
                          toggleEnabledMutation.mutate({
                            toolId: t.id,
                            nextEnabled: !t.is_enabled,
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-field text-xs font-semibold border cursor-pointer ${
                          t.is_enabled
                            ? 'border-success/30 bg-success-container text-on-success-container'
                            : 'border-border bg-secondary text-muted-foreground'
                        }`}
                      >
                        {t.is_enabled ? 'Enabled' : 'Disabled'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openV2ToolTest(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field border border-border bg-background text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                      >
                        <FlaskConical className="h-3.5 w-3.5 text-primary" />
                        <span>Test</span>
                      </button>

                      {(isSystemAdmin || isTenantAdmin) && (
                        <button
                          type="button"
                          onClick={() => setAssignMcpTool(t)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field border text-xs font-semibold cursor-pointer ${
                            t.is_mcp_exposed || (t.hosted_mcp_bindings?.length ?? 0) > 0
                              ? 'border-success/30 bg-success-container text-on-success-container'
                              : 'border-border bg-background text-foreground hover:bg-secondary'
                          }`}
                        >
                          <Plug className="h-3.5 w-3.5" />
                          <span>
                            {t.is_mcp_exposed || (t.hosted_mcp_bindings?.length ?? 0) > 0
                              ? 'Manage MCP'
                              : 'Expose to MCP'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openV2ToolMcpModal(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field border border-border bg-background text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                      >
                        <FileJson className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>MCP JSON</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setV2ToolDrawer({ open: true, toolId: t.id, parentResourceId: t.parent_resource_id })}
                        className="rounded-field border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                      >
                        Edit / v{t.active_version_number + 1}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteConfirmTool(t)}
                        aria-label={`Delete ${t.name}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-field border border-border bg-background text-muted-foreground hover:text-destructive hover:bg-secondary cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </section>
      ) : (
        /* Sub-Tab 2: Base Tools & MCP Servers */
        <div className="space-y-8">
          {/* Platform-Entitled Base Tools */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  Platform-Entitled Base Tools ({baseTools.length})
                </h2>
              </div>

              {/* Taxonomy Filter Pills & List/Grid View Switch */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'triggers', label: 'Triggers' },
                      { id: 'models', label: 'Models / LLMs' },
                      { id: 'tools', label: 'Tools' },
                      { id: 'agents', label: 'Agents & Guardrails' },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setTaxonomy(pill.id)}
                      className={`px-3 py-1 rounded-field text-xs font-semibold transition-colors shadow-xs cursor-pointer ${
                        taxonomy === pill.id
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card border border-border text-muted-foreground hover:bg-secondary'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-card border border-border bg-secondary p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    className={`p-1.5 rounded-field cursor-pointer ${
                      viewMode === 'list' ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    className={`p-1.5 rounded-field cursor-pointer ${
                      viewMode === 'grid' ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {allToolsQuery.isPending ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((k) => (
                  <div key={k} className="h-40 rounded-card bg-card border border-border animate-pulse" />
                ))}
              </div>
            ) : allToolsQuery.isError ? (
              <div className="p-5 rounded-card bg-error-container text-on-error-container border border-border text-sm">
                Failed to load entitled Base Tools.
              </div>
            ) : baseTools.length === 0 ? (
              <div className="bg-card border border-border rounded-card p-8 text-center text-sm text-muted-foreground">
                No entitled Base Tools match the current filter.
              </div>
            ) : viewMode === 'list' ? (
              <div className="bg-card border border-border rounded-card overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-secondary border-b border-border text-muted-foreground uppercase tracking-wider">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-semibold">Tool / Node</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Category &amp; Taxonomy</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                        <th scope="col" className="px-4 py-3 font-semibold hidden sm:table-cell">Usage &amp; Params</th>
                        <th scope="col" className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {baseTools.map((tool) => {
                        const isTriggerNode = tool.node_type === 'TRIGGER';
                        const allowCreate = canCreate && !isTriggerNode && tool.is_enabled;
                        return (
                          <tr key={tool.name} className="hover:bg-secondary/40">
                            <td className="px-4 py-3">
                              <div className="flex items-start gap-2.5">
                                {renderToolAvatar(tool)}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-foreground">{tool.label}</span>
                                    {tool.version && (
                                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                                        v{tool.version.replace(/^v/i, '')}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs font-mono text-muted-foreground">
                                    {tool.name}
                                  </div>
                                  <div className="text-muted-foreground truncate max-w-md mt-0.5">
                                    {tool.description || 'Reusable platform base connector.'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {renderNodeTypeIconBadge(tool.node_type, tool.taxonomy)}
                                {tool.category_label && (
                                  <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
                                    {tool.category_label}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md bg-success-container text-on-success-container text-xs font-semibold">
                                {tool.is_enabled ? 'Entitled' : 'Disabled'}
                              </span>
                            </td>
                            <td className="px-4 py-3 hidden sm:table-cell text-muted-foreground whitespace-nowrap">
                              Used in {tool.usage_count}{' '}
                              {tool.usage_count === 1 ? 'flow' : 'flows'} ·{' '}
                              {tool.parameter_names.length} params
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedContractTool(tool)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                                >
                                  <FileJson className="h-3.5 w-3.5 text-muted-foreground" />
                                  Contract
                                </button>
                                <button
                                  type="button"
                                  disabled={!allowCreate || !(isSystemAdmin || isTenantAdmin)}
                                  onClick={() => setResourceDrawer({ open: true, baseNodeName: tool.name })}
                                  title={
                                    isTriggerNode
                                      ? 'Trigger nodes cannot be converted into Configs'
                                      : !(isSystemAdmin || isTenantAdmin)
                                        ? 'Only Tenant Admins can create Tier-1 Configs'
                                        : 'Create a Tier-1 Config from this Base Node'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field text-xs font-semibold ${
                                    allowCreate && (isSystemAdmin || isTenantAdmin)
                                      ? 'bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer'
                                      : 'bg-secondary text-muted-foreground cursor-not-allowed'
                                  }`}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Create Config
                                </button>
                                {(isSystemAdmin || isTenantAdmin) && (
                                  <Link
                                    href="/admin/nodes"
                                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-primary hover:text-primary/80"
                                  >
                                    <Settings className="h-3.5 w-3.5" />
                                    Configure
                                  </Link>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {baseTools.map((tool) => {
                  const isTriggerNode = tool.node_type === 'TRIGGER';
                  const allowCreate = canCreate && !isTriggerNode && tool.is_enabled;
                  return (
                    <div
                      key={tool.name}
                      className="bg-card border border-border rounded-card p-5 flex flex-col justify-between gap-3 hover:border-primary/40 hover:shadow-sm transition-all"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {renderToolAvatar(tool)}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h3 className="text-sm font-bold text-foreground truncate">
                                  {tool.label}
                                </h3>
                                {tool.version && (
                                  <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                                    v{tool.version.replace(/^v/i, '')}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-mono text-muted-foreground truncate">
                                {tool.name}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {renderNodeTypeIconBadge(tool.node_type, tool.taxonomy)}
                            {tool.category_label && (
                              <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground text-xs font-bold uppercase">
                                {tool.category_label}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-muted-foreground line-clamp-2 min-h-[32px]">
                          {tool.description || 'Reusable platform base connector.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="px-2 py-0.5 rounded-md bg-success-container text-on-success-container font-semibold">
                            {tool.is_enabled ? 'Entitled' : 'Disabled'}
                          </span>
                          <span>
                            Used in {tool.usage_count}{' '}
                            {tool.usage_count === 1 ? 'flow' : 'flows'}
                          </span>
                          <span>· {tool.parameter_names.length} params</span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-border flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedContractTool(tool)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                        >
                          <FileJson className="h-3.5 w-3.5 text-muted-foreground" />
                          Contract
                        </button>

                        <button
                          type="button"
                          disabled={!allowCreate || !(isSystemAdmin || isTenantAdmin)}
                          onClick={() => setResourceDrawer({ open: true, baseNodeName: tool.name })}
                          title={
                            isTriggerNode
                              ? 'Trigger nodes cannot be converted into Resources'
                              : !(isSystemAdmin || isTenantAdmin)
                                ? 'Only Tenant Admins can create Tier-1 Resources'
                                : 'Create a Tier-1 Resource from this Base Node'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field text-xs font-semibold ${
                            allowCreate && (isSystemAdmin || isTenantAdmin)
                              ? 'bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer'
                              : 'bg-secondary text-muted-foreground cursor-not-allowed'
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Create Resource
                        </button>

                        {(isSystemAdmin || isTenantAdmin) && (
                          <Link
                            href="/admin/nodes"
                            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80"
                          >
                            <Settings className="h-3.5 w-3.5" />
                            Configure
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Connected MCP Servers (contract-ready for STORY-AGENT-005) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                Connected External MCP Servers ({mcpServers.length})
              </h2>
              {(isSystemAdmin || isTenantAdmin) && (
                <Link
                  href="/studio/mcp"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-card bg-primary/10 text-primary hover:bg-primary/15 text-xs font-semibold"
                >
                  <Plug className="h-3.5 w-3.5" />
                  Manage in MCP Server
                </Link>
              )}
            </div>

            <div className="bg-card border border-dashed border-border rounded-card p-8 text-center space-y-2">
              <div className="mx-auto h-10 w-10 rounded-card bg-warning-container text-on-warning-container flex items-center justify-center">
                <Plug className="h-5 w-5" />
              </div>
              <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container text-xs font-bold uppercase tracking-wider">
                Phase 1 · Coming in STORY-AGENT-005
              </div>
              <p className="text-sm font-semibold text-foreground">
                External MCP Client Connector
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Register external Model Context Protocol (MCP) servers, auto-discover their tool
                schemas, and selectively allowlist tools for your tenant&apos;s Autonomous Agents.
              </p>
            </div>
          </section>
        </div>
      )}

      {/* Read-Only Base Tool Contract Slide-Over */}
      {selectedContractTool && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Contract for ${selectedContractTool.label}`}
        >
          <div
            className="fixed inset-0 bg-scrim backdrop-blur-xs"
            onClick={() => setSelectedContractTool(null)}
          />
          <div className="relative z-10 w-full md:w-1/2 bg-card h-full shadow-2xl flex flex-col border-l border-border">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-foreground">{selectedContractTool.label}</h2>
                <p className="text-xs font-mono text-muted-foreground">
                  {selectedContractTool.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContractTool(null)}
                aria-label="Close contract drawer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-field text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div>
                <div className="font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Exposed Parameters
                </div>
                {selectedContractTool.parameter_names.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedContractTool.parameter_names.map((p) => (
                      <span
                        key={p}
                        className="px-2 py-1 rounded-field bg-secondary font-mono text-foreground"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">No configurable user parameters.</p>
                )}
              </div>

              <div>
                <div className="font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Input Contract
                </div>
                <div className="p-3 rounded-card bg-secondary border border-border">
                  <JsonTreeView data={selectedContractTool.input_contract} />
                </div>
              </div>

              <div>
                <div className="font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Output Contract
                </div>
                <div className="p-3 rounded-card bg-secondary border border-border">
                  <JsonTreeView data={selectedContractTool.output_contract} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Tool Confirmation Dialog */}
      {deleteConfirmTool && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Delete ${deleteConfirmTool.name}`}
        >
          <div
            className="fixed inset-0 bg-scrim backdrop-blur-xs"
            onClick={() => setDeleteConfirmTool(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-card text-card-foreground rounded-card border border-border p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-foreground">
              Delete &ldquo;{deleteConfirmTool.name}&rdquo;?
            </h3>
            <p className="text-xs text-muted-foreground">
              This removes the tool (<code className="font-mono">{deleteConfirmTool.slug}</code>)
              from the Studio catalog, Agents, and MCP registry.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmTool(null)}
                className="px-3.5 py-2 rounded-field border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteConfirmTool.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field bg-destructive text-destructive-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {deleteMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete Tool</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popout Test Drawer with Status, Formatted JSON & Copy */}
      <StudioToolTestDrawer target={testTarget} onClose={() => setTestTarget(null)} />

      {/* Anthropic MCP JSON & Endpoint Copy Modal */}
      <StudioToolMcpModal tool={mcpModalTool} onClose={() => setMcpModalTool(null)} />

      {/* EPIC-RESOURCE-001 (Phase A): Tier-1 Resource, Child Tools & Tier-2 Versioned Tool Drawers */}
      <StudioConfigToolsDrawer
        open={configToolsDrawer.open}
        resource={configToolsDrawer.resource}
        customerId={selectedCustomerId}
        canCreate={canCreate}
        canEditResource={isTenantAdmin || isSystemAdmin}
        onClose={() => setConfigToolsDrawer({ open: false, resource: null })}
        onSelectTool={(tool) =>
          setV2ToolDrawer({
            open: true,
            toolId: tool.id,
            parentResourceId: tool.parent_resource_id,
          })
        }
        onCreateTool={(parentResourceId) =>
          setV2ToolDrawer({
            open: true,
            parentResourceId,
          })
        }
        onEditResource={(resourceId) =>
          setResourceDrawer({
            open: true,
            resourceId,
            zIndexClass: 'z-[60]',
            backdropClassName: 'bg-scrim',
          })
        }
      />
      <StudioResourceDrawer
        open={resourceDrawer.open}
        onClose={() => setResourceDrawer({ open: false })}
        resourceId={resourceDrawer.resourceId}
        initialBaseNodeName={resourceDrawer.baseNodeName}
        baseTools={allBaseTools}
        categories={categories}
        customerId={selectedCustomerId}
        zIndexClass={resourceDrawer.zIndexClass}
        backdropClassName={resourceDrawer.backdropClassName}
      />
      <StudioAssignToolMcpModal
        open={Boolean(assignMcpTool)}
        tool={assignMcpTool}
        customerId={selectedCustomerId}
        onClose={() => setAssignMcpTool(null)}
      />
      <StudioV2ToolDrawer
        open={v2ToolDrawer.open}
        onClose={() => setV2ToolDrawer({ open: false })}
        toolId={v2ToolDrawer.toolId}
        initialParentResourceId={v2ToolDrawer.parentResourceId}
        resources={tenantResources}
        categories={categories}
        isAdmin={isTenantAdmin || isSystemAdmin}
        customerId={selectedCustomerId}
        zIndexClass={configToolsDrawer.open ? 'z-[60]' : 'z-50'}
        backdropClassName={configToolsDrawer.open ? 'bg-scrim' : undefined}
        onOpenParentResource={
          isTenantAdmin || isSystemAdmin
            ? (resourceId) =>
                setResourceDrawer({
                  open: true,
                  resourceId,
                  zIndexClass: configToolsDrawer.open ? 'z-[70]' : 'z-[60]',
                  backdropClassName: 'bg-scrim',
                })
            : undefined
        }
      />
    </div>
  );
}

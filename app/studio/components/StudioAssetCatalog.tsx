'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Bot,
  Code2,
  Copy,
  Download,
  Edit3,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Play,
  Plus,
  Power,
  Search,
  Star,
  Trash2,
  Upload,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries, workflowQueries } from '@/lib/queries';
import type { StudioAssetSummary, StudioAssetType } from '@/lib/types/studio';
import { Button, Dialog } from '@components/ui';
import { useStudio } from '../context/StudioContext';

function downloadJson(data: any, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface StudioAssetCatalogProps {
  assetType: StudioAssetType;
}

export default function StudioAssetCatalog({ assetType }: StudioAssetCatalogProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const {
    selectedCustomerId,
    isSystemAdmin,
    isTenantAdmin,
    canCreate,
    canEdit,
    canDelete,
    canExecute,
    openQuickRunner,
    openApiDetails,
    showToast,
  } = useStudio();
  const [isExportingBundle, setIsExportingBundle] = useState(false);

  const initialStatus = (searchParams?.get('status') as 'all' | 'enabled' | 'disabled') || 'all';
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>(initialStatus);
  const [modelProfileId, setModelProfileId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [page, setPage] = useState(0);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expandedToolsId, setExpandedToolsId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudioAssetSummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pageSize = 24;

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Close any open overflow menu or tools popover on outside click or Escape key.
  // Check closest('[data-studio-popover]') because React 18/19 delegates events on the root element,
  // so SyntheticEvent.stopPropagation() still bubbles native clicks to document.
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-studio-popover]')) return;
      setOpenMenuId(null);
      setExpandedToolsId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setExpandedToolsId(null);
      }
    };
    document.addEventListener('click', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const assetsQuery = useQuery(
    studioQueries.assets({
      assetType,
      scope,
      status: statusFilter,
      modelProfileId,
      q: debouncedSearch,
      customerId: selectedCustomerId,
      limit: pageSize,
      offset: page * pageSize,
    }),
  );

  const toggleMutation = useMutation({
    mutationFn: (id: string) => api.toggleWorkflowStatus(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      queryClient.invalidateQueries({ queryKey: workflowQueries.all() });
      showToast({ message: 'Status updated.', severity: 'success' });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to update status.', severity: 'error' });
    },
  });

  const pinMutation = useMutation({
    mutationFn: (item: StudioAssetSummary) =>
      item.is_pinned ? api.unpinStudioAsset(item.id) : api.pinStudioAsset(item.id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      showToast({
        message: res.is_pinned ? 'Pinned to Quick Launch.' : 'Removed from Quick Launch.',
        severity: 'info',
      });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Could not update pin.', severity: 'error' });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => api.duplicateWorkflow(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      queryClient.invalidateQueries({ queryKey: workflowQueries.all() });
      showToast({
        message: `Duplicated as "${res.name}".`,
        severity: 'success',
        actionLabel: 'Open in Builder',
        actionHref: isAgent
          ? `/studio/agents/${encodeURIComponent(res.id)}`
          : `/workflow-builder?workflowId=${encodeURIComponent(res.id)}`,
      });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to duplicate asset.', severity: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteWorkflow(id),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      queryClient.invalidateQueries({ queryKey: workflowQueries.all() });
      showToast({ message: 'Asset deleted.', severity: 'success' });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Failed to delete asset.', severity: 'error' });
    },
  });

  const importMutation = useMutation({
    mutationFn: (payload: any) => {
      const isBundle =
        payload?.export_type === 'tenant_agents_bundle' ||
        Array.isArray(payload?.agents) ||
        Array.isArray(payload?.node_configs) ||
        Array.isArray(payload?.tools);
      const targetCid = isSystemAdmin ? selectedCustomerId : undefined;
      return isBundle
        ? api.importAgentsBundle(payload, targetCid)
        : api.importWorkflows(payload, targetCid);
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      const secretsCount = Array.isArray(res?.required_secrets_reminder)
        ? res.required_secrets_reminder.length
        : 0;
      const suffix =
        secretsCount > 0 ? ` (${secretsCount} secret/OAuth item(s) need configuration)` : '';
      showToast({
        message: `Imported ${res?.imported_count ?? 1} item(s)${suffix}.`,
        severity: 'success',
      });
    },
    onError: (err: any) => {
      showToast({ message: err?.message || 'Import failed.', severity: 'error' });
    },
  });

  // Dismiss delete confirmation dialog on Escape key
  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget]);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      importMutation.mutate(parsed);
    } catch {
      showToast({ message: 'Invalid JSON backup file.', severity: 'error' });
    } finally {
      e.target.value = '';
    }
  };

  const handleExportSingle = async (item: StudioAssetSummary) => {
    try {
      const data = await api.exportWorkflow(item.id);
      const safe = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || item.id;
      downloadJson(data, `${safe}_backup.json`);
    } catch (err: any) {
      showToast({ message: err?.message || 'Export failed.', severity: 'error' });
    }
  };

  const handleExportAllBundle = async () => {
    setIsExportingBundle(true);
    try {
      const data = await api.exportAgentsBundle(
        isSystemAdmin ? selectedCustomerId : undefined,
        true,
      );
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(data, `tenant_agents_bundle_${stamp}.json`);
      const secretsCount = Array.isArray(data?.required_secrets) ? data.required_secrets.length : 0;
      showToast({
        message: `Exported bundle (${data?.agents?.length ?? 0} agents, ${data?.tools?.length ?? 0} tools, ${secretsCount} secret placeholder(s) scrubbed).`,
        severity: 'success',
      });
    } catch (err: any) {
      showToast({ message: err?.message || 'Bundle export failed.', severity: 'error' });
    } finally {
      setIsExportingBundle(false);
    }
  };

  const cidQuery =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `&customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';

  const isAgent = assetType === 'agent';
  const title = isAgent ? 'Agents' : 'Workflows';
  const subtitle = isAgent
    ? 'Autonomous reasoning agents pairing approved LLM profiles with single-purpose tools.'
    : 'Deterministic DAG workflows for predictable enterprise orchestration.';

  const items = assetsQuery.data?.items ?? [];
  const total = assetsQuery.data?.total ?? 0;
  const availableModels = assetsQuery.data?.available_models ?? [];
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // Render the asset-type icon badge consistently across Grid cards and Table rows
  const renderAssetIcon = (rawType?: string | null) => {
    const resolvedType = rawType || assetType;
    if (resolvedType === 'agent') {
      return (
        <div
          title="Agent"
          data-testid="asset-icon-agent"
          className="h-9 w-9 rounded-card flex items-center justify-center shrink-0 bg-primary/10 text-primary"
        >
          <Bot className="h-4.5 w-4.5" aria-hidden="true" />
        </div>
      );
    }
    if (resolvedType === 'tool') {
      return (
        <div
          title="Tool"
          data-testid="asset-icon-tool"
          className="h-9 w-9 rounded-card flex items-center justify-center shrink-0 bg-success-container text-on-success-container"
        >
          <Wrench className="h-4.5 w-4.5" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div
        title="Workflow"
        data-testid="asset-icon-workflow"
        className="h-9 w-9 rounded-card flex items-center justify-center shrink-0 bg-info-container text-on-info-container"
      >
        <Workflow className="h-4.5 w-4.5" aria-hidden="true" />
      </div>
    );
  };

  // Render the expandable attached-tools count pill shared by Grid cards and Table rows
  const renderToolsPill = (item: StudioAssetSummary) => {
    const isExpanded = expandedToolsId === item.id;
    const hasTools = item.attached_tools.length > 0;
    return (
      <div className="relative inline-block" data-studio-popover>
        <button
          type="button"
          aria-expanded={hasTools ? isExpanded : undefined}
          onClick={() => {
            setOpenMenuId(null);
            setExpandedToolsId(isExpanded ? null : item.id);
          }}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-field bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/15 cursor-pointer whitespace-nowrap"
        >
          <Wrench className="h-3 w-3" aria-hidden="true" />
          {item.attached_tools_count} {item.attached_tools_count === 1 ? 'Tool' : 'Tools'}
        </button>
        {isExpanded && hasTools && (
          <div className="absolute left-0 top-full mt-1.5 z-30 w-56 p-2.5 rounded-card bg-card border border-outline-variant shadow-lg flex flex-wrap gap-1">
            {item.attached_tools.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded-md bg-surface-container-high text-foreground text-xs font-mono"
              >
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Render the combined last-run outcome and 24h average latency badge matching the Card design
  const renderLastRunBadge = (item: StudioAssetSummary) => {
    if (!item.last_run_status) {
      return <span className="text-xs text-muted-foreground px-1 whitespace-nowrap">No recent runs</span>;
    }
    const statusClass =
      item.last_run_status === 'completed'
        ? 'bg-success-container text-on-success-container'
        : item.last_run_status === 'running'
          ? 'bg-info-container text-on-info-container'
          : 'bg-error-container text-destructive';

    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-field text-xs font-semibold whitespace-nowrap ${statusClass}`}
      >
        {item.last_run_status}
        {item.avg_latency_ms_24h !== null && item.avg_latency_ms_24h !== undefined
          ? ` · ${Math.round(item.avg_latency_ms_24h)}ms`
          : ''}
      </span>
    );
  };

  // Render the Quick Launch pin star button shared by Grid cards and Table rows
  const renderPinButton = (item: StudioAssetSummary) => (
    <button
      type="button"
      onClick={() => pinMutation.mutate(item)}
      disabled={pinMutation.isPending}
      aria-pressed={item.is_pinned}
      title={item.is_pinned ? 'Unpin from Quick Launch' : 'Pin to Quick Launch'}
      aria-label={item.is_pinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
      className={`p-1.5 rounded-field transition-colors cursor-pointer ${
        item.is_pinned
          ? 'text-warning bg-warning-container hover:bg-warning-container'
          : 'text-muted-foreground hover:text-warning hover:bg-surface-container-high'
      }`}
    >
      <Star className={`h-4 w-4 ${item.is_pinned ? 'fill-warning' : ''}`} aria-hidden="true" />
    </button>
  );

  // Render the interactive Active/Disabled switch shared by Grid cards and Table rows
  const renderStatusSwitch = (item: StudioAssetSummary) => (
    <button
      type="button"
      role="switch"
      aria-checked={item.is_enabled}
      aria-label={`Toggle ${item.name} active status`}
      disabled={!canEdit || toggleMutation.isPending}
      onClick={() => toggleMutation.mutate(item.id)}
      title={item.is_enabled ? 'Active (click to disable)' : 'Disabled (click to enable)'}
      className={`w-11 h-6 rounded-full transition-colors p-0.5 flex items-center shrink-0 cursor-pointer disabled:opacity-50 ${
        item.is_enabled ? 'bg-success justify-end' : 'bg-outline justify-start'
      }`}
    >
      <span className="h-5 w-5 rounded-full bg-primary-foreground shadow-xs block" />
    </button>
  );

  // Render the "..." overflow actions menu; placement flips downward in Table rows so top rows do not overlap filters
  const renderOverflowMenu = (item: StudioAssetSummary, placement: 'up' | 'down') => {
    const isOpen = openMenuId === item.id;
    const positionClass = placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';
    return (
      <div className="relative" data-studio-popover>
        <button
          type="button"
          aria-label={`More actions for ${item.name}`}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          onClick={() => {
            setExpandedToolsId(null);
            setOpenMenuId(isOpen ? null : item.id);
          }}
          className="p-1.5 rounded-card border border-outline-variant text-muted-foreground hover:text-foreground hover:bg-surface-container cursor-pointer"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>

        {isOpen && (
          <div
            role="menu"
            className={`absolute right-0 ${positionClass} w-52 bg-card border border-outline-variant rounded-card shadow-xl py-1 z-30 text-left`}
          >
            {canCreate && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuId(null);
                  duplicateMutation.mutate(item.id);
                }}
                className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-container flex items-center gap-2 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Duplicate / Clone
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuId(null);
                openApiDetails(item);
              }}
              className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-container flex items-center gap-2 cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              API &amp; Webhook Details
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuId(null);
                handleExportSingle(item);
              }}
              className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-container flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              Export JSON
            </button>
            {canEdit && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuId(null);
                  toggleMutation.mutate(item.id);
                }}
                className="w-full text-left px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-container flex items-center gap-2 cursor-pointer"
              >
                <Power className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {item.is_enabled ? 'Disable' : 'Enable'}
              </button>
            )}
            {canDelete && (
              <>
                <div className="my-1 border-t border-outline-variant" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenuId(null);
                    setDeleteTarget(item);
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-semibold text-destructive hover:bg-error-container flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Page Heading & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            {isAgent ? (
              <Bot className="h-6 w-6 text-primary" />
            ) : (
              <Workflow className="h-6 w-6 text-info" />
            )}
            <h1 className="type-headline-small text-foreground">{title}</h1>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container-high text-muted-foreground">
              {total}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAgent && (isSystemAdmin || isTenantAdmin) && (
            <button
              type="button"
              disabled={isExportingBundle}
              onClick={handleExportAllBundle}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-card border border-outline-variant bg-card text-xs font-semibold text-foreground hover:bg-surface-container cursor-pointer disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {isExportingBundle ? 'Exporting...' : 'Export All'}
            </button>
          )}
          {canCreate && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileImport}
              />
              <button
                type="button"
                disabled={importMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-card border border-outline-variant bg-card text-xs font-semibold text-foreground hover:bg-surface-container cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import
              </button>
              <Link
                href={isAgent ? '/studio/agents/new' : `/workflow-builder?mode=new&type=${assetType}${cidQuery}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-card bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                {isAgent ? 'New Agent' : 'New Workflow'}
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Filter & View Bar */}
      <div className="bg-card border border-outline-variant rounded-card p-3 flex flex-wrap items-center gap-2.5 shadow-xs">
        {/* Scope pills */}
        <div className="inline-flex rounded-card bg-surface-container-high p-0.5" role="group" aria-label="Ownership scope">
          {(['all', 'mine'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => {
                setScope(s);
                setPage(0);
              }}
              className={`px-3 py-1.5 rounded-field text-xs font-semibold transition-colors cursor-pointer ${
                scope === s ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {s === 'all' ? 'All Tenant' : 'My Created'}
            </button>
          ))}
        </div>

        {/* Status filter */}
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'enabled' | 'disabled');
            setPage(0);
          }}
          className="px-3 py-1.5 rounded-card border border-outline-variant bg-secondary text-xs font-semibold text-foreground outline-none focus:border-primary"
        >
          <option value="all">All Status</option>
          <option value="enabled">Active</option>
          <option value="disabled">Disabled / Draft</option>
        </select>

        {/* Model Profile filter */}
        {availableModels.length > 0 && (
          <select
            aria-label="Filter by model profile"
            value={modelProfileId}
            onChange={(e) => {
              setModelProfileId(e.target.value);
              setPage(0);
            }}
            className="px-3 py-1.5 rounded-card border border-outline-variant bg-secondary text-xs font-semibold text-foreground outline-none focus:border-primary max-w-[200px]"
          >
            <option value="all">All Models</option>
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}

        {/* Inline filter search */}
        <div className="relative flex-1 min-w-[180px]">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Filter ${title.toLowerCase()} by name or tag...`}
            aria-label={`Filter ${title.toLowerCase()}`}
            className="w-full pl-8 pr-3 py-1.5 rounded-card border border-outline-variant bg-secondary text-xs text-foreground focus:bg-card focus:border-primary outline-none"
          />
        </div>

        {/* Grid / Table view switch */}
        <div className="inline-flex rounded-card border border-outline-variant bg-surface-container p-0.5 ml-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            aria-pressed={viewMode === 'grid'}
            className={`p-1.5 rounded-field cursor-pointer ${
              viewMode === 'grid' ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-label="Table view"
            aria-pressed={viewMode === 'table'}
            className={`p-1.5 rounded-field cursor-pointer ${
              viewMode === 'table' ? 'bg-card text-primary shadow-xs' : 'text-muted-foreground'
            }`}
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Content Area */}
      {assetsQuery.isPending ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-52 rounded-card bg-card border border-outline-variant animate-pulse p-5" />
          ))}
        </div>
      ) : assetsQuery.isError ? (
        <div className="p-6 rounded-card bg-error-container border border-destructive/30 text-destructive text-sm flex items-center justify-between">
          <span>Failed to load {title.toLowerCase()}. Please refresh or check permissions.</span>
          <button
            type="button"
            onClick={() => assetsQuery.refetch()}
            className="px-3 py-1.5 rounded-field bg-card border border-destructive/30 text-xs font-semibold hover:bg-error-container cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-card border border-dashed border-outline rounded-card p-10 text-center">
          <div className="mx-auto h-12 w-12 rounded-card bg-primary/10 text-primary flex items-center justify-center mb-3">
            {isAgent ? <Bot className="h-6 w-6" /> : <Workflow className="h-6 w-6" />}
          </div>
          <p className="text-base font-bold text-foreground">
            No {title.toLowerCase()} found
          </p>
          <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
            {debouncedSearch || statusFilter !== 'all' || scope === 'mine'
              ? 'Try clearing your active filters or search query.'
              : isAgent
                ? 'Create your first Autonomous Agent to pair an approved LLM profile with your enterprise tools.'
                : 'Build a deterministic workflow to automate multi-step operations with full observability.'}
          </p>
          {canCreate && (
            <Link
              href={isAgent ? '/studio/agents/new' : `/workflow-builder?mode=new&type=${assetType}${cidQuery}`}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-card bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              <Plus className="h-4 w-4" />
              {isAgent ? 'Create First Agent' : 'Create First Workflow'}
            </Link>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="bg-card border border-outline-variant rounded-card p-5 flex flex-col justify-between gap-4 hover:border-primary/40 hover:shadow-md transition-all relative"
            >
              <div className="space-y-3">
                {/* Card Top Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderAssetIcon(item.asset_type)}
                    <div className="min-w-0">
                      <Link
                        href={`/studio/profile/${encodeURIComponent(item.id)}`}
                        className="text-sm font-bold text-foreground hover:text-primary truncate block"
                      >
                        {item.name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>v{item.version}</span>
                        {/* Show resolved bound model/profile subtly under Name instead of a standalone badge */}
                        {item.bound_model && (
                          <span
                            className="text-muted-foreground font-medium truncate max-w-[170px]"
                            title={`Model: ${item.bound_model}`}
                          >
                            · {item.bound_model}
                          </span>
                        )}
                        {!item.is_runnable && (
                          <span className="text-warning font-semibold">· Missing node</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {renderPinButton(item)}
                    {renderStatusSwitch(item)}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground line-clamp-2 min-h-[32px]">
                  {item.description || 'No description provided.'}
                </p>

                {/* Metadata Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {renderToolsPill(item)}
                  {renderLastRunBadge(item)}
                </div>
              </div>

              {/* Card Action Buttons */}
              <div className="pt-3 border-t border-outline-variant flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canExecute || !item.is_enabled || !item.is_runnable}
                  onClick={() => openQuickRunner(item)}
                  title={
                    !item.is_enabled
                      ? 'Enable asset to run'
                      : !item.is_runnable
                        ? 'Missing required node entitlement'
                        : `Run ${item.name}`
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-card bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Run
                </button>

                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      isAgent
                        ? `/studio/agents/${encodeURIComponent(item.id)}`
                        : `/workflow-builder?workflowId=${encodeURIComponent(item.id)}${cidQuery}`,
                    )
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-card border border-outline-variant bg-card hover:bg-surface-container text-foreground text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/studio/profile/${encodeURIComponent(item.id)}`)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-card border border-outline-variant bg-card hover:bg-surface-container text-foreground text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  Profile
                </button>

                {renderOverflowMenu(item, 'up')}
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* Table View — full data and control parity with Grid cards */
        <div className="bg-card border border-outline-variant rounded-card shadow-xs">
          {/* Keep desktop overflow visible so single-row tools popovers and overflow menus are not clipped */}
          <div className="overflow-x-auto lg:overflow-visible">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container border-b border-outline-variant text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold first:rounded-tl-2xl">
                    Name
                  </th>
                  <th scope="col" className="px-3.5 py-3 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="px-3.5 py-3 font-semibold">
                    Tools
                  </th>
                  <th scope="col" className="px-3.5 py-3 font-semibold">
                    Last Run
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right last:rounded-tr-2xl">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-container/70">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5 min-w-[220px]">
                        {renderAssetIcon(item.asset_type)}
                        <div className="min-w-0">
                          {/* Asset Name with version inline next to Name */}
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Link
                              href={`/studio/profile/${encodeURIComponent(item.id)}`}
                              className="font-bold text-foreground hover:text-primary truncate block max-w-[260px]"
                            >
                              {item.name}
                            </Link>
                            <span className="px-1.5 py-0.5 rounded-md bg-surface-container-high text-muted-foreground text-xs font-semibold shrink-0">
                              v{item.version}
                            </span>
                          </div>
                          {/* Bound model and runnable warning subtly beneath Name (no separate Model column) */}
                          {(item.bound_model || !item.is_runnable) && (
                            <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground mt-0.5">
                              {item.bound_model && (
                                <span
                                  className="font-mono text-muted-foreground truncate max-w-[200px]"
                                  title={`Model: ${item.bound_model}`}
                                >
                                  Model: {item.bound_model}
                                </span>
                              )}
                              {!item.is_runnable && (
                                <span className="text-warning font-semibold">
                                  {item.bound_model ? '· Missing node' : 'Missing node'}
                                </span>
                              )}
                            </div>
                          )}
                          {/* Description stacked directly beneath Name */}
                          <p
                            className="text-xs text-muted-foreground line-clamp-1 max-w-md mt-0.5"
                            title={item.description || 'No description provided.'}
                          >
                            {item.description || 'No description provided.'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {renderPinButton(item)}
                        {renderStatusSwitch(item)}
                        <span
                          className={`text-xs font-semibold ${
                            item.is_enabled ? 'text-on-success-container' : 'text-muted-foreground'
                          }`}
                        >
                          {item.is_enabled ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">{renderToolsPill(item)}</td>
                    <td className="px-3.5 py-3 whitespace-nowrap">{renderLastRunBadge(item)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canExecute || !item.is_enabled || !item.is_runnable}
                          onClick={() => openQuickRunner(item)}
                          title={
                            !item.is_enabled
                              ? 'Enable asset to run'
                              : !item.is_runnable
                                ? 'Missing required node entitlement'
                                : `Run ${item.name}`
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-card bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Run
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              isAgent
                                ? `/studio/agents/${encodeURIComponent(item.id)}`
                                : `/workflow-builder?workflowId=${encodeURIComponent(item.id)}${cidQuery}`,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-card border border-outline-variant bg-card text-foreground font-semibold hover:bg-surface-container transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => router.push(`/studio/profile/${encodeURIComponent(item.id)}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-card border border-outline-variant bg-card text-foreground font-semibold hover:bg-surface-container transition-colors cursor-pointer"
                        >
                          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                          Profile
                        </button>
                        {renderOverflowMenu(item, 'down')}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
          <span>
            Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-3 py-1.5 rounded-field border border-outline-variant bg-card font-semibold disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-field border border-outline-variant bg-card font-semibold disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Explicit Delete Confirmation Modal (shared @base-ui/react Dialog) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClassName="max-w-md"
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : 'Confirm delete'}
        description={
          deleteTarget
            ? `This permanently removes the ${deleteTarget.asset_type}, its node properties, and saved configuration. This action cannot be undone.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              loading={deleteMutation.isPending}
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Delete Permanently
            </Button>
          </>
        }
      >
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <div className="p-2 rounded-icon-button bg-error-container text-destructive shrink-0">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <span>Confirm permanent deletion of this Studio asset.</span>
        </div>
      </Dialog>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  FileJson,
  LayoutGrid,
  List,
  Plug,
  Plus,
  Search,
  Settings,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { studioQueries } from '@/lib/queries';
import { JsonTreeView } from '@/app/components/JsonTreeView';
import type { StudioBaseToolSummary } from '@/lib/types/studio';
import { useStudio } from '../context/StudioContext';

export default function StudioToolsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedCustomerId, isSystemAdmin, isTenantAdmin } = useStudio();

  const initialSubtab =
    searchParams?.get('subtab') === 'configured' ? 'configured' : 'base-mcp';
  const [subtab, setSubtab] = useState<'configured' | 'base-mcp'>(initialSubtab);
  const [taxonomy, setTaxonomy] = useState<'all' | 'triggers' | 'models' | 'tools' | 'agents'>('all');
  const [searchInput, setSearchInput] = useState(searchParams?.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams?.get('q') || '');
  // Default Base Tools (nodes) to compact list view with option to toggle to grid view
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedContractTool, setSelectedContractTool] = useState<StudioBaseToolSummary | null>(null);

  useEffect(() => {
    const paramSub = searchParams?.get('subtab');
    if (paramSub === 'configured' || paramSub === 'base-mcp') {
      setSubtab(paramSub);
    }
  }, [searchParams]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const toolsQuery = useQuery(
    studioQueries.tools({
      tab: 'all',
      taxonomy,
      q: debouncedSearch,
      customerId: selectedCustomerId,
      limit: 100,
      offset: 0,
    }),
  );

  const data = toolsQuery.data;
  const baseTools = data?.base_tools ?? [];
  const configuredTools = data?.configured_tools ?? [];
  const mcpServers = data?.mcp_servers ?? [];

  const switchSubtab = (next: 'configured' | 'base-mcp') => {
    setSubtab(next);
    const params = new URLSearchParams(searchParams?.toString() || '');
    params.set('subtab', next);
    router.replace(`/studio/tools?${params.toString()}`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <Wrench className="h-6 w-6 text-emerald-600" />
            <span>Tools &amp; MCP Catalog</span>
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Browse platform-entitled Base Tools, single-purpose Configured Tools, and external MCP Servers.
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Tools catalog tabs">
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'configured'}
            onClick={() => switchSubtab('configured')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              subtab === 'configured'
                ? 'bg-white text-primary shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Configured Single-Purpose Tools ({configuredTools.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subtab === 'base-mcp'}
            onClick={() => switchSubtab('base-mcp')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              subtab === 'base-mcp'
                ? 'bg-white text-primary shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Base Tools &amp; MCP Servers ({data?.base_tools_total ?? baseTools.length})
          </button>
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-64">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search tools..."
            aria-label="Search tools catalog"
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:border-primary outline-none"
          />
        </div>
      </div>

      {subtab === 'configured' ? (
        /* Sub-Tab 1: Configured Single-Purpose Tools (contract-ready for STORY-AGENT-002) */
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold uppercase tracking-wider">
            Phase 1 · Coming in STORY-AGENT-002
          </div>
          <h2 className="text-base font-bold text-slate-900">
            Single-Purpose Configured Tools
          </h2>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            Create focused, single-purpose tools (such as <em>Get Customer Tickets</em> or{' '}
            <em>Update Slack</em>) from entitled Base Tools by locking static credentials/endpoints
            and exposing only safe dynamic inputs to Agents.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => switchSubtab('base-mcp')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
            >
              Browse Entitled Base Tools
            </button>
          </div>
        </div>
      ) : (
        /* Sub-Tab 2: Base Tools & MCP Servers */
        <div className="space-y-8">
          {/* Platform-Entitled Base Tools */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Platform-Entitled Base Tools ({data?.base_tools_total ?? baseTools.length})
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
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        taxonomy === pill.id
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                {/* Toggle between List (default) and Grid layouts for Base Tools */}
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === 'list' ? 'bg-white text-primary shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === 'grid' ? 'bg-white text-primary shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {toolsQuery.isPending ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((k) => (
                  <div key={k} className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                ))}
              </div>
            ) : toolsQuery.isError ? (
              <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                Failed to load entitled Base Tools.
              </div>
            ) : baseTools.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                No entitled Base Tools match the current filter.
              </div>
            ) : viewMode === 'list' ? (
              /* Compact List / Table View for Base Tools (default) */
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Tool / Node</th>
                        <th className="px-4 py-3 font-semibold">Taxonomy</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold hidden sm:table-cell">Usage &amp; Params</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {baseTools.map((tool) => (
                        <tr key={tool.name} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{tool.label}</div>
                            <div className="text-[11px] font-mono text-slate-400">{tool.name}</div>
                            <div className="text-slate-500 truncate max-w-md mt-0.5">
                              {tool.description || 'Reusable platform base connector.'}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">
                              {tool.taxonomy}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                              {tool.is_enabled ? 'Entitled' : 'Disabled'}
                            </span>
                          </td>
                          <td className="px-4 py-3 hidden sm:table-cell text-slate-500 whitespace-nowrap">
                            Used in {tool.usage_count} {tool.usage_count === 1 ? 'flow' : 'flows'} ·{' '}
                            {tool.parameter_names.length} params
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedContractTool(tool)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <FileJson className="h-3.5 w-3.5 text-slate-400" />
                                Contract
                              </button>
                              <button
                                type="button"
                                disabled
                                title="Single-Purpose Tool builder unlocks in STORY-AGENT-002"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 text-xs font-semibold cursor-not-allowed"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Create Tool (002)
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
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {baseTools.map((tool) => (
                  <div
                    key={tool.name}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3 hover:border-primary/40 hover:shadow-sm transition-all"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">{tool.label}</h3>
                          <p className="text-[11px] font-mono text-slate-400 truncate">{tool.name}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold uppercase shrink-0">
                          {tool.taxonomy}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 line-clamp-2 min-h-[32px]">
                        {tool.description || 'Reusable platform base connector.'}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold">
                          {tool.is_enabled ? 'Entitled' : 'Disabled'}
                        </span>
                        <span>Used in {tool.usage_count} {tool.usage_count === 1 ? 'flow' : 'flows'}</span>
                        <span>· {tool.parameter_names.length} params</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedContractTool(tool)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <FileJson className="h-3.5 w-3.5 text-slate-400" />
                        Contract
                      </button>

                      <button
                        type="button"
                        disabled
                        title="Single-Purpose Tool builder unlocks in STORY-AGENT-002"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 text-xs font-semibold cursor-not-allowed"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create Tool (002)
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
                ))}
              </div>
            )}
          </section>

          {/* Connected MCP Servers (contract-ready for STORY-AGENT-005) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Connected MCP Servers ({mcpServers.length})
              </h2>
              {(isSystemAdmin || isTenantAdmin) && (
                <button
                  type="button"
                  disabled
                  title="Governed MCP Server registration unlocks in STORY-AGENT-005"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-400 text-xs font-semibold cursor-not-allowed"
                >
                  <Plug className="h-3.5 w-3.5" />
                  Connect MCP Server (005)
                </button>
              )}
            </div>

            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center space-y-2">
              <div className="mx-auto h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Plug className="h-5 w-5" />
              </div>
              <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                Phase 1 · Coming in STORY-AGENT-005
              </div>
              <p className="text-sm font-semibold text-slate-800">
                Governed MCP Client Connector
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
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
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setSelectedContractTool(null)}
          />
          <div className="relative z-10 w-full sm:w-[480px] bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">{selectedContractTool.label}</h2>
                <p className="text-xs font-mono text-slate-400">{selectedContractTool.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContractTool(null)}
                aria-label="Close contract drawer"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div>
                <div className="font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Exposed Parameters
                </div>
                {selectedContractTool.parameter_names.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedContractTool.parameter_names.map((p) => (
                      <span
                        key={p}
                        className="px-2 py-1 rounded-lg bg-slate-100 font-mono text-slate-700"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400">No configurable user parameters.</p>
                )}
              </div>

              <div>
                <div className="font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Input Contract
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <JsonTreeView data={selectedContractTool.input_contract} />
                </div>
              </div>

              <div>
                <div className="font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Output Contract
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <JsonTreeView data={selectedContractTool.output_contract} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

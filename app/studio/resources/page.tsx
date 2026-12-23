'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  FileText,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import StudioContextResourceDrawer from '../components/StudioContextResourceDrawer';
import type { ContextResourceSummary } from '@/lib/types/studio';

export default function StudioResourcesPage() {
  const queryClient = useQueryClient();
  const { selectedCustomerId } = useStudio();

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'STATIC_DOC' | 'KNOWLEDGE_BASE'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContextResourceSummary | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const resourcesQuery = useQuery(
    studioQueries.contextResources({
      customerId: selectedCustomerId,
      sourceType: sourceFilter,
      q: debouncedSearch,
    }),
  );

  const toggleMcpMutation = useMutation({
    mutationFn: (r: ContextResourceSummary) =>
      api.updateContextResource(
        r.id,
        { is_mcp_exposed: !r.is_mcp_exposed },
        selectedCustomerId ?? undefined,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'context-resources'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteContextResource(id, selectedCustomerId ?? undefined),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'context-resources'] });
    },
  });

  const items = resourcesQuery.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="type-headline-small text-foreground flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <span>Resources (Read-Only Context)</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Anthropic/MCP context attached by Host/Agent (Static Docs &amp; Knowledge Bases). Not interchangeable with Tools.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditId(null);
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field bg-primary text-on-primary text-xs font-medium hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          New Resource
        </button>
      </div>

      {/* Toolbar: Search + Type filter + List/Grid toggle (List default) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-outline-variant/50 bg-surface-container-low p-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search resources or URIs..."
              className="w-full rounded-field border border-outline-variant/60 bg-surface-container pl-8 pr-3 py-1.5 text-xs text-foreground"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'STATIC_DOC' | 'KNOWLEDGE_BASE')}
            className="rounded-field border border-outline-variant/60 bg-surface-container px-2.5 py-1.5 text-xs text-foreground"
          >
            <option value="all">All Types</option>
            <option value="STATIC_DOC">Static Docs</option>
            <option value="KNOWLEDGE_BASE">Knowledge Bases</option>
          </select>
        </div>

        <div
          role="group"
          aria-label="Resource view"
          className="flex items-center gap-0.5 rounded-field border border-outline-variant/60 bg-surface-container p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field text-xs font-medium cursor-pointer ${
              viewMode === 'list' ? 'bg-primary text-on-primary' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-field text-xs font-medium cursor-pointer ${
              viewMode === 'grid' ? 'bg-primary text-on-primary' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid
          </button>
        </div>
      </div>

      {resourcesQuery.isLoading ? (
        <div className="rounded-card border border-outline-variant/50 bg-surface-container-low p-10 text-center text-xs text-muted-foreground">
          Loading resources...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-card border border-dashed border-outline-variant/60 bg-surface-container-low p-10 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">No context resources yet</p>
          <p className="text-xs text-muted-foreground">
            Create a Static Doc or link a Knowledge Base to attach read-only context to Agents or expose via MCP <span className="font-mono">resources/*</span>.
          </p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-card border border-outline-variant/50 bg-surface-container-low">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-outline-variant/40 text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Resource</th>
                <th scope="col" className="px-4 py-2.5 font-medium">URI</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
                <th scope="col" className="px-4 py-2.5 font-medium hidden md:table-cell">MCP</th>
                <th scope="col" className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/30">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-surface-container/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground flex items-center gap-1.5">
                      {r.source_type === 'KNOWLEDGE_BASE' ? (
                        <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                      )}
                      <span>{r.name}</span>
                    </div>
                    {r.description && <div className="text-xs text-muted-foreground truncate max-w-xs">{r.description}</div>}
                  </td>
                  <td className="px-4 py-3 font-mono text-primary">{r.uri}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded border border-outline-variant/60 bg-surface-container font-mono text-xs">
                      {r.source_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => toggleMcpMutation.mutate(r)}
                      className={`px-2 py-0.5 rounded border text-xs font-medium ${
                        r.is_mcp_exposed
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'border-outline-variant/60 text-muted-foreground'
                      }`}
                    >
                      {r.is_mcp_exposed ? 'Exposed' : 'Off'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(r.id);
                        setDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-outline-variant/60 hover:bg-surface-container text-foreground"
                    >
                      <Pencil className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(r)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-field border border-outline-variant/60 text-muted-foreground hover:text-destructive hover:bg-error-container cursor-pointer"
                      aria-label={`Delete ${r.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {items.map((r) => (
            <div key={r.id} className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-foreground truncate">{r.name}</div>
                    <div className="text-xs font-mono text-primary truncate">{r.uri}</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded border border-outline-variant/60 bg-surface-container font-mono text-xs shrink-0">
                    {r.source_type}
                  </span>
                </div>
                {r.description && <p className="text-xs text-muted-foreground line-clamp-2">{r.description}</p>}
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/30 text-xs">
                <button
                  type="button"
                  onClick={() => toggleMcpMutation.mutate(r)}
                  className={`px-2 py-0.5 rounded border text-xs font-medium ${
                    r.is_mcp_exposed
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-outline-variant/60 text-muted-foreground'
                  }`}
                >
                  {r.is_mcp_exposed ? 'MCP Exposed' : 'MCP Off'}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(r.id);
                      setDrawerOpen(true);
                    }}
                    className="px-2 py-1 rounded border border-outline-variant/60 hover:bg-surface-container"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(r)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-field border border-outline-variant/60 text-muted-foreground hover:text-destructive hover:bg-error-container cursor-pointer"
                    aria-label={`Delete ${r.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <StudioContextResourceDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        customerId={selectedCustomerId}
        editResourceId={editId}
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-card border border-outline-variant/60 bg-surface-container-low p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Delete Resource?</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Remove <span className="font-mono text-foreground">{deleteTarget.uri}</span>? Attached agents will stop receiving it.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 rounded-field border border-outline-variant/60 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
                className="px-3 py-1.5 rounded-field bg-destructive text-destructive-foreground text-xs font-medium hover:bg-destructive/90 disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

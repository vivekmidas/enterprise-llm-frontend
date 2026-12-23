'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ChevronRight, Database, Plus, Settings, Wrench, X } from 'lucide-react';
import { studioQueries } from '@/lib/queries';
import type { TenantResourceSummary, TenantToolSummary } from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioConfigToolsDrawerProps {
  open: boolean;
  resource: TenantResourceSummary | null;
  customerId?: string | null;
  canCreate?: boolean;
  canEditResource?: boolean;
  onClose: () => void;
  onSelectTool: (tool: TenantToolSummary) => void;
  onCreateTool?: (resourceId: string) => void;
  onEditResource?: (resourceId: string) => void;
}

export default function StudioConfigToolsDrawer({
  open,
  resource,
  customerId,
  canCreate = false,
  canEditResource = false,
  onClose,
  onSelectTool,
  onCreateTool,
  onEditResource,
}: StudioConfigToolsDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(open && Boolean(resource), onClose);
  const toolsQuery = useQuery({
    ...studioQueries.v2Tools({
      customerId,
      parentResourceId: resource?.id ?? null,
      limit: 100,
    }),
    enabled: Boolean(open && resource?.id),
  });

  if (!open || !resource) return null;

  const tools = toolsQuery.data?.items ?? [];

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Tools using ${resource.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-field bg-primary/10 text-primary">
              <Database className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground truncate">
                Tools using {resource.name}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                <code className="font-mono">{resource.slug}</code> ·{' '}
                <span>{resource.base_node_label || resource.base_node_name}</span> ·{' '}
                <span>
                  {toolsQuery.data?.total ?? resource.child_tool_count} tool(s) inheriting live
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canEditResource && onEditResource && (
              <button
                type="button"
                onClick={() => onEditResource(resource.id)}
                className="inline-flex items-center gap-1 rounded-field border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Edit Config</span>
              </button>
            )}
            {canCreate && onCreateTool && (
              <button
                type="button"
                onClick={() => onCreateTool(resource.id)}
                className="inline-flex items-center gap-1 rounded-field bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Tool</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tools drawer"
              className="rounded-field p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {toolsQuery.isPending ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-20 rounded-card border border-border bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : toolsQuery.isError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-card border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>Failed to load tools for this node config.</span>
            </div>
          ) : tools.length === 0 ? (
            <div className="rounded-card border border-dashed border-border bg-muted/20 p-8 text-center space-y-2">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-card bg-primary/10 text-primary">
                <Wrench className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-foreground">No tools inheriting this config</p>
              <p className="text-xs text-muted-foreground">
                Create a Tier-2 Tool from <code className="font-mono">{resource.slug}</code> to reuse its settings live.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-card border border-border bg-card overflow-hidden">
              {tools.map((tool) => (
                <div
                  key={tool.id}
                  className="p-3.5 flex items-start justify-between gap-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectTool(tool)}
                        className="text-sm font-semibold text-primary hover:underline text-left cursor-pointer"
                      >
                        {tool.name}
                      </button>
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        {tool.slug}
                      </code>
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                        v{tool.active_version_number}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold border ${
                          tool.is_enabled
                            ? 'border-success/30 bg-success-container text-on-success-container'
                            : 'border-border bg-secondary text-muted-foreground'
                        }`}
                      >
                        {tool.is_enabled ? 'Enabled' : 'Disabled'}
                      </span>
                      {tool.is_mcp_exposed && (
                        <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs font-medium text-success ">
                          MCP Exposed
                        </span>
                      )}
                      {tool.hitl_policy === 'ADMIN_REQUIRED' && (
                        <span className="rounded-full border border-warning/40 px-2 py-0.5 text-xs font-medium text-warning ">
                          HITL Locked
                        </span>
                      )}
                    </div>

                    {tool.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {tool.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {tool.author_name && (
                        <span>
                          Author: <strong className="font-medium text-foreground">{tool.author_name}</strong>
                        </span>
                      )}
                      <span>
                        Inputs:{' '}
                        {tool.exposed_param_names.length > 0
                          ? tool.exposed_param_names.slice(0, 4).map((p) => (
                              <code
                                key={p}
                                className="mr-1 rounded border border-border bg-background px-1 py-0.5 font-mono text-xs text-foreground"
                              >
                                {p}
                              </code>
                            ))
                          : 'None'}
                        {tool.exposed_param_names.length > 4 && (
                          <span>+{tool.exposed_param_names.length - 4} more</span>
                        )}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTool(tool)}
                    aria-label={`Open ${tool.name} configuration`}
                    className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-field border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
                  >
                    <span>Configure</span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

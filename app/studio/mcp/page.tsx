'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plug, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import StudioToolMcpModal, { type McpModalTool } from '../components/StudioToolMcpModal';
import type { ContextResourceSummary, TenantToolSummary } from '@/lib/types/studio';

export default function StudioMcpPage() {
  const queryClient = useQueryClient();
  const { selectedCustomerId } = useStudio();
  const [mcpModalTool, setMcpModalTool] = useState<McpModalTool | null>(null);

  const toolsQuery = useQuery(studioQueries.v2Tools({ customerId: selectedCustomerId }));
  const resourcesQuery = useQuery(studioQueries.contextResources({ customerId: selectedCustomerId }));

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

  const tools = toolsQuery.data?.items ?? [];
  const resources = resourcesQuery.data?.items ?? [];
  const exposedToolsCount = tools.filter((t) => t.is_mcp_exposed).length;
  const exposedResourcesCount = resources.filter((r) => r.is_mcp_exposed).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
          <Plug className="h-5 w-5 text-primary" />
          <span>MCP Server Exposure</span>
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Dedicated control plane separated from Base Nodes. Manage executable <span className="font-mono">tools/*</span> and read-only <span className="font-mono">resources/*</span> independently.
        </p>
      </div>

      <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5">
          <div className="font-semibold text-foreground">Gateway Streamable HTTP Endpoint</div>
          <div className="font-mono text-muted-foreground">
            POST /api/mcp · Protocol 2025-06-18 · Auth: Bearer &lt;JWT | gw_live_ API Key&gt;
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="px-2.5 py-1 rounded-lg border border-outline-variant/60 bg-surface-container font-mono">
            tools/* ({exposedToolsCount})
          </span>
          <span className="px-2.5 py-1 rounded-lg border border-outline-variant/60 bg-surface-container font-mono">
            resources/* ({exposedResourcesCount})
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Exposed Tools */}
        <section className="rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Wrench className="h-4 w-4 text-primary" />
                Exposed Tools
              </h2>
              <p className="text-[11px] font-mono text-muted-foreground">tools/list · tools/call (Model-Controlled)</p>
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
                  className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant/40 bg-surface-container p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{t.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground truncate">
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
                      className="px-2 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high text-[11px]"
                    >
                      Spec
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleToolMcp.mutate(t)}
                      className={`px-2 py-1 rounded border text-[11px] font-medium ${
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
        <section className="rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-primary" />
                Exposed Resources
              </h2>
              <p className="text-[11px] font-mono text-muted-foreground">resources/list · resources/read (Host-Controlled)</p>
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
                  className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant/40 bg-surface-container p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{r.name}</div>
                    <div className="font-mono text-[11px] text-primary truncate">{r.uri}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleResourceMcp.mutate(r)}
                    className={`px-2 py-1 rounded border text-[11px] font-medium shrink-0 ${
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
    </div>
  );
}

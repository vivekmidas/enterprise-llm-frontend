'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plug, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import type {
  McpOAuthAppSummary,
  McpServerSummary,
  McpServerToolBindingSummary,
  TenantToolSummary,
} from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface Props {
  open: boolean;
  tool: TenantToolSummary | null;
  customerId?: string | null;
  onClose: () => void;
}

interface RowState {
  checked: boolean;
  scopesText: string;
  existingBindingId?: string;
  initialChecked: boolean;
  initialScopes: string[];
}

export default function StudioAssignToolMcpModal({
  open,
  tool,
  customerId,
  onClose,
}: Props) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const queryClient = useQueryClient();

  const [defaultExposed, setDefaultExposed] = useState(false);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [error, setError] = useState<string | null>(null);

  const serversQuery = useQuery({
    ...studioQueries.mcpServers({ customerId: customerId ?? undefined }),
    enabled: open && Boolean(tool),
  });
  const oauthAppsQuery = useQuery({
    ...studioQueries.mcpOAuthApps(customerId ?? undefined),
    enabled: open && Boolean(tool),
  });

  const hostedServers = ((serversQuery.data?.items ?? []) as McpServerSummary[]).filter(
    (s) => s.server_kind === 'hosted',
  );
  const oauthAppsById = new Map(
    ((oauthAppsQuery.data?.items ?? []) as McpOAuthAppSummary[]).map((a) => [a.id, a]),
  );

  // Hydrate current binding state for every hosted server when opened
  useEffect(() => {
    if (!open || !tool || serversQuery.isLoading) return;
    setDefaultExposed(Boolean(tool.is_mcp_exposed));
    setError(null);

    let cancelled = false;
    (async () => {
      const next: Record<string, RowState> = {};
      await Promise.all(
        hostedServers.map(async (srv) => {
          try {
            const res = await api.listMcpServerBindings(srv.id);
            const match = ((res?.items ?? []) as McpServerToolBindingSummary[]).find(
              (b) => b.target_type === 'TIER2_TOOL' && b.target_id === tool.id,
            );
            const scopes = match?.required_scopes ?? [];
            next[srv.id] = {
              checked: Boolean(match),
              scopesText: scopes.join(', '),
              existingBindingId: match?.id,
              initialChecked: Boolean(match),
              initialScopes: scopes,
            };
          } catch {
            next[srv.id] = {
              checked: false,
              scopesText: '',
              initialChecked: false,
              initialScopes: [],
            };
          }
        }),
      );
      if (!cancelled) setRows(next);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tool?.id, serversQuery.isLoading, hostedServers.length]);

  const parseScopes = (text: string): string[] =>
    Array.from(
      new Set(
        text
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ).sort();

  const toggleScopeChip = (serverId: string, scope: string) => {
    setRows((prev) => {
      const cur = prev[serverId] ?? {
        checked: true,
        scopesText: '',
        initialChecked: false,
        initialScopes: [],
      };
      const list = parseScopes(cur.scopesText);
      const nextList = list.includes(scope) ? list.filter((s) => s !== scope) : [...list, scope];
      return {
        ...prev,
        [serverId]: { ...cur, checked: true, scopesText: nextList.join(', ') },
      };
    });
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!tool) return;
      const tasks: Promise<unknown>[] = [];

      if (defaultExposed !== Boolean(tool.is_mcp_exposed)) {
        tasks.push(
          api.updateStudioV2Tool(
            tool.id,
            { is_mcp_exposed: defaultExposed },
            customerId && customerId !== 'all' ? customerId : undefined,
          ),
        );
      }

      for (const srv of hostedServers) {
        const row = rows[srv.id];
        if (!row) continue;
        const nextScopes = parseScopes(row.scopesText);
        const prevScopes = [...row.initialScopes].sort();
        const scopesChanged = nextScopes.join(',') !== prevScopes.join(',');

        if (row.checked && !row.initialChecked) {
          tasks.push(
            api.createMcpServerBinding(srv.id, {
              target_type: 'TIER2_TOOL',
              target_id: tool.id,
              required_scopes: nextScopes,
              is_enabled: true,
            }),
          );
        } else if (!row.checked && row.initialChecked && row.existingBindingId) {
          tasks.push(api.deleteMcpServerBinding(srv.id, row.existingBindingId));
        } else if (row.checked && row.initialChecked && row.existingBindingId && scopesChanged) {
          tasks.push(
            api.updateMcpServerBinding(srv.id, row.existingBindingId, {
              required_scopes: nextScopes,
            }),
          );
        }
      }

      await Promise.all(tasks);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'v2-tools'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-bindings'] });
      onClose();
    },
    onError: (err: any) => setError(err?.message || 'Failed to save MCP server assignments.'),
  });

  if (!open || !tool) return null;

  const isAnyAssigned =
    defaultExposed || Object.values(rows).some((r) => r.checked);

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Assign ${tool.name} to MCP Servers`}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl rounded-card border border-border bg-card text-card-foreground shadow-2xl flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Plug className="h-4 w-4 text-primary" />
              Assign &ldquo;{tool.name}&rdquo; to MCP Servers
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select which MCP endpoints expose this tool and set per-server required scopes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-field hover:bg-secondary cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
          {error && (
            <div role="alert" className="rounded-field border border-error/40 bg-error/10 p-2.5 text-error">
              {error}
            </div>
          )}

          {/* Legacy default /api/mcp */}
          <label className="flex items-center justify-between gap-3 rounded-field border border-border bg-background p-3 cursor-pointer">
            <div className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={defaultExposed}
                onChange={(e) => setDefaultExposed(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <div>
                <div className="font-semibold text-foreground font-mono">default (/api/mcp)</div>
                <div className="text-muted-foreground">Legacy Gateway MCP endpoint</div>
              </div>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-secondary text-muted-foreground font-mono">
              legacy
            </span>
          </label>

          <div className="pt-1 font-medium text-muted-foreground">
            Gateway-Hosted MCP Servers ({hostedServers.length})
          </div>

          {serversQuery.isLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground py-4 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading MCP servers...
            </div>
          ) : hostedServers.length === 0 ? (
            <div className="rounded-field border border-dashed border-border p-4 text-center text-muted-foreground">
              No Gateway-hosted MCP servers yet. Create one in Studio → MCP Server.
            </div>
          ) : (
            <div className="space-y-2.5">
              {hostedServers.map((srv) => {
                const row = rows[srv.id] ?? {
                  checked: false,
                  scopesText: '',
                  initialChecked: false,
                  initialScopes: [],
                };
                const oauthApp = srv.oauth_app_id ? oauthAppsById.get(srv.oauth_app_id) : undefined;
                const suggestedScopes = oauthApp?.scopes ? parseScopes(oauthApp.scopes) : [];
                const activeScopes = parseScopes(row.scopesText);

                return (
                  <div
                    key={srv.id}
                    className={`rounded-field border p-3 space-y-2 ${
                      row.checked ? 'border-primary/40 bg-primary/5' : 'border-border bg-background'
                    }`}
                  >
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={row.checked}
                          onChange={(e) =>
                            setRows((prev) => ({
                              ...prev,
                              [srv.id]: { ...row, checked: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 accent-primary"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate">{srv.name}</div>
                          <div className="font-mono text-muted-foreground truncate">
                            {srv.endpoint_url}
                          </div>
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-secondary text-muted-foreground font-mono shrink-0">
                        {srv.auth_type || 'bearer'}
                      </span>
                    </label>

                    {row.checked && (
                      <div className="pl-6 space-y-1.5">
                        <input
                          type="text"
                          value={row.scopesText}
                          onChange={(e) =>
                            setRows((prev) => ({
                              ...prev,
                              [srv.id]: { ...row, scopesText: e.target.value },
                            }))
                          }
                          placeholder="Required scopes (blank = no extra scope check)"
                          aria-label={`Required scopes for ${srv.slug}`}
                          className="w-full px-2.5 py-1.5 rounded-field border border-border bg-card font-mono text-xs"
                        />
                        {suggestedScopes.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {suggestedScopes.map((sc) => {
                              const selected = activeScopes.includes(sc);
                              return (
                                <button
                                  key={sc}
                                  type="button"
                                  onClick={() => toggleScopeChip(srv.id, sc)}
                                  className={`px-1.5 py-0.5 rounded border font-mono text-xs cursor-pointer ${
                                    selected
                                      ? 'border-primary/40 bg-primary/15 text-primary'
                                      : 'border-border bg-card text-muted-foreground hover:bg-secondary'
                                  }`}
                                >
                                  {selected ? '✓ ' : '+ '}
                                  {sc}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-border flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">
            {isAnyAssigned ? 'Changes sync with Studio → MCP Server.' : 'Not exposed on any MCP server.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-field border border-border hover:bg-secondary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saveMut.isPending}
              onClick={() => saveMut.mutate()}
              className="px-3.5 py-1.5 rounded-field bg-primary text-primary-foreground font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saveMut.isPending ? 'Saving...' : 'Save Assignments'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

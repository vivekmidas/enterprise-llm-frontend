'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, Loader2, Search, Wrench, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import type { McpServerSummary } from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioMcpTenantsDrawerProps {
  server: McpServerSummary | null;
  onClose: () => void;
  onManageTools: (customerId: string) => void;
}

export default function StudioMcpTenantsDrawer({
  server,
  onClose,
  onManageTools,
}: StudioMcpTenantsDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(server), onClose);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [draftEnabled, setDraftEnabled] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState('');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const tenantsQuery = useQuery(studioQueries.mcpServerTenants(server?.id));

  useEffect(() => {
    if (!tenantsQuery.data) return;
    const initial: Record<string, boolean> = {};
    for (const item of tenantsQuery.data.items) {
      initial[item.customer_id] = item.is_enabled;
    }
    setDraftEnabled(initial);
  }, [tenantsQuery.data]);

  const items = tenantsQuery.data?.items ?? [];

  const changedAssignments = useMemo(() => {
    return items
      .filter((item) => Boolean(draftEnabled[item.customer_id]) !== item.is_enabled)
      .map((item) => ({
        customer_id: item.customer_id,
        is_enabled: Boolean(draftEnabled[item.customer_id]),
      }));
  }, [items, draftEnabled]);

  const enablingAny = changedAssignments.some((a) => a.is_enabled);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.customer_name.toLowerCase().includes(q) ||
        (i.customer_domain || '').toLowerCase().includes(q) ||
        i.customer_id.toLowerCase().includes(q),
    );
  }, [items, search]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!server) throw new Error('No server selected');
      return api.bulkAssignMcpServerTenants(server.id, {
        assignments: changedAssignments,
        reason: reason.trim() || undefined,
      });
    },
    onSuccess: (res) => {
      const nameById = new Map(items.map((i) => [i.customer_id, i.customer_name]));
      const skippedMsg = res.skipped.length
        ? ` · Skipped ${res.skipped.length}: ${res.skipped.map((s) => `${nameById.get(s.customer_id) || s.customer_id} — ${s.reason}`).join('; ')}`
        : '';
      setBanner({
        kind: res.skipped.length ? 'err' : 'ok',
        text: `Updated ${res.updated} tenant assignment(s)${skippedMsg}`,
      });
      setReason('');
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-servers'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-server-tenants'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'mcp-tools-available'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'overview'] });
    },
    onError: (err: any) => {
      setBanner({ kind: 'err', text: err?.message || 'Failed to update tenant assignments.' });
    },
  });

  if (!server) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Tenant access for ${server.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:w-1/2 h-full bg-surface-container-low border-l border-outline-variant/60 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-outline-variant/50 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary shrink-0" />
              <h2 className="text-base font-semibold text-foreground truncate">
                Assign Tenants — {server.name}
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Enable this generic MCP server for one or more tenants, then manage per-tenant tools for Designers.
            </p>
            {!server.is_enabled && (
              <p className="text-xs text-warning">
                Note: Server is currently Global: Off. Tenant assignments are saved and activate when Global is turned On.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-field hover:bg-surface-container text-muted-foreground cursor-pointer"
            aria-label="Close tenants drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
          {/* Guided 3-step checklist */}
          <div className="rounded-field border border-outline-variant/50 bg-surface-container p-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className={server.is_enabled ? 'text-primary font-medium' : 'text-warning font-medium'}>
              1. Global: {server.is_enabled ? 'On ✓' : 'Off'}
            </span>
            <span>→</span>
            <span className={changedAssignments.length > 0 ? 'text-foreground font-medium' : ''}>
              2. Check tenant, enter Audit Reason &amp; click <strong>Save Assignments</strong>
            </span>
            <span>→</span>
            <span>3. Click <strong>Assign Tools</strong></span>
          </div>

          {banner && (
            <div
              className={`rounded-field border p-2.5 text-xs flex items-start gap-2 ${
                banner.kind === 'ok'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-error/40 bg-error/10 text-error'
              }`}
            >
              {banner.kind === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
              <span className="break-words">{banner.text}</span>
            </div>
          )}

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenants by name or domain..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-xs"
            />
          </div>

          {tenantsQuery.isLoading ? (
            <p className="text-muted-foreground py-6 text-center">Loading tenants…</p>
          ) : tenantsQuery.isError ? (
            <p className="text-error py-4">
              {(tenantsQuery.error as any)?.message || 'Failed to load tenants.'}
            </p>
          ) : filtered.length === 0 ? (
            <div className="rounded-card border border-dashed border-outline-variant/60 p-6 text-center text-muted-foreground">
              No matching tenants found.
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((t) => {
                const checked = Boolean(draftEnabled[t.customer_id]);
                const hasError = t.health_status === 'error';
                return (
                  <div
                    key={t.customer_id}
                    className="rounded-field border border-outline-variant/50 bg-surface-container p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setDraftEnabled((prev) => ({
                            ...prev,
                            [t.customer_id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 accent-primary cursor-pointer"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{t.customer_name}</span>
                          {t.is_enabled ? (
                            <span className="px-1.5 py-0.5 rounded border border-primary/40 bg-primary/10 text-primary text-xs">
                              Assigned
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded border border-outline-variant/60 text-muted-foreground text-xs">
                              Not assigned
                            </span>
                          )}
                          {hasError && (
                            <span className="px-1.5 py-0.5 rounded border border-error/40 bg-error/10 text-error text-xs">
                              Health: error
                            </span>
                          )}
                          {t.auth_mode === 'override' && (
                            <span className="px-1.5 py-0.5 rounded bg-secondary text-foreground text-xs">
                              Override Auth
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-3">
                          {t.customer_domain && <span>{t.customer_domain}</span>}
                          <span>
                            Tools for Designers: {t.enabled_tools_count}/{t.total_tools_count}
                          </span>
                        </div>
                      </div>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        if (
                          changedAssignments.length > 0 &&
                          !confirm(
                            `You have ${changedAssignments.length} unsaved tenant change(s). Discard them and open Assign Tools?`,
                          )
                        ) {
                          return;
                        }
                        onManageTools(t.customer_id);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant/60 hover:bg-surface-container-high text-xs font-medium shrink-0 cursor-pointer"
                    >
                      <Wrench className="h-3 w-3" />
                      Assign Tools
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-outline-variant/50 space-y-2.5 text-xs">
          {changedAssignments.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Audit Reason {enablingAny ? '(required when enabling tenants)' : '(optional)'}
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Approved rollout for Acme Corp support team"
                className="w-full px-2.5 py-1.5 rounded-field border border-outline-variant/60 bg-surface-container text-xs"
              />
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {changedAssignments.length} pending change{changedAssignments.length === 1 ? '' : 's'}
              {changedAssignments.length > 0 && enablingAny && !reason.trim()
                ? ' · Enter Audit Reason to save'
                : ''}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-field border border-outline-variant/60 hover:bg-surface-container text-xs cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={
                  changedAssignments.length === 0 ||
                  (enablingAny && !reason.trim()) ||
                  saveMutation.isPending
                }
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Assignments
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

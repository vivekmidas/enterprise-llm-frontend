'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Loader2, ShieldCheck, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import type { ApprovalStatus, PendingActionSummary } from '@/lib/types/studio';

function formatDuration(seconds?: number | null): string {
  if (seconds == null || seconds < 0) return '—';
  if (seconds < 60) return `${seconds}s`;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function formatSlaBadge(a: PendingActionSummary): { text: string; urgent: boolean } {
  if (a.status === 'PENDING') {
    return {
      text: `${formatDuration(a.seconds_remaining)} left`,
      urgent: a.is_expiring_soon,
    };
  }
  if (a.status === 'EXPIRED') {
    return {
      text: `Expired (${formatDuration(a.sla_seconds)})`,
      urgent: true,
    };
  }
  return { text: 'SLA Met', urgent: false };
}

export default function StudioApprovalsPage() {
  const queryClient = useQueryClient();
  const { selectedCustomerId, isSystemAdmin, isTenantAdmin } = useStudio();
  const canDecide = isSystemAdmin || isTenantAdmin;

  const [subtab, setSubtab] = useState<'runtime' | 'publish'>('runtime');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApprovalStatus>('ALL');
  const [selectedAction, setSelectedAction] = useState<PendingActionSummary | null>(null);
  const [payloadDraft, setPayloadDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const approvalsQuery = useQuery({
    ...studioQueries.approvals({ status: statusFilter, customerId: selectedCustomerId }),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!selectedAction) return;
    setPayloadDraft(JSON.stringify(selectedAction.proposed_payload || {}, null, 2));
    setCommentDraft('');
    setDrawerError(null);
  }, [selectedAction]);

  const decideMutation = useMutation({
    mutationFn: async ({
      actionId,
      decision,
      comment,
      rawPayload,
    }: {
      actionId: string;
      decision: 'APPROVED' | 'REJECTED';
      comment: string;
      rawPayload?: string;
    }) => {
      if (decision === 'REJECTED' && !comment.trim()) {
        throw new Error('A decision comment is required when rejecting an action.');
      }
      let modifiedPayload: Record<string, any> | undefined;
      if (decision === 'APPROVED' && rawPayload != null) {
        try {
          modifiedPayload = JSON.parse(rawPayload);
        } catch {
          throw new Error('Proposed Tool Inputs must be valid JSON.');
        }
      }
      return api.decideStudioApproval(
        actionId,
        {
          decision,
          decision_comment: comment.trim() || undefined,
          modified_payload: modifiedPayload,
        },
        selectedCustomerId ?? undefined,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'approvals'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'v2-tools'] });
      setSelectedAction(null);
    },
    onError: (err: any) => {
      setDrawerError(err?.message || 'Failed to submit decision');
    },
  });

  const data = approvalsQuery.data;
  const kpis = data?.kpis ?? {
    pending_count: 0,
    expiring_soon_count: 0,
    avg_mttr_seconds: null,
    sla_compliance_pct: null,
  };
  const runtimeActions = data?.runtime_actions ?? [];
  const publishRequests = data?.publish_requests ?? [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold text-foreground">Approvals · Pending Actions</h1>
            <p className="text-xs text-muted-foreground">
              Opt-in HITL actions (and Tenant-Admin-locked tools) pause here. Expired actions fail safe and stay distinct from Rejected for MTTR analytics.
            </p>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1 font-semibold transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Card KPI Strip (True to Wireframe Screen 5) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Pending Actions</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {kpis.pending_count}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Expiring Soon (&lt;15m)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {kpis.expiring_soon_count}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Avg MTTR (7d)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {formatDuration(kpis.avg_mttr_seconds)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">SLA Compliance</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {kpis.sla_compliance_pct != null ? `${kpis.sla_compliance_pct}%` : '—'}
          </div>
        </div>
      </div>

      {/* 2 Sub-Tabs (True to Wireframe Screen 5) */}
      <div className="flex items-center gap-6 border-b border-border text-xs">
        <button
          type="button"
          onClick={() => setSubtab('runtime')}
          className={`pb-2.5 font-semibold transition cursor-pointer ${
            subtab === 'runtime'
              ? 'border-b-2 border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Runtime Actions ({data?.total_runtime ?? runtimeActions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubtab('publish')}
          className={`pb-2.5 font-semibold transition cursor-pointer ${
            subtab === 'publish'
              ? 'border-b-2 border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Tool Publish Requests ({data?.total_publish ?? publishRequests.length})
        </button>
      </div>

      {/* List Content */}
      {approvalsQuery.isPending ? (
        <div className="space-y-2">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-20 rounded-xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : subtab === 'runtime' ? (
        runtimeActions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-1.5">
            <Clock className="h-6 w-6 mx-auto text-muted-foreground" />
            <div className="text-sm font-semibold text-foreground">No runtime actions in queue</div>
            <p className="text-xs text-muted-foreground">
              When an Agent or Workflow pauses on a HITL-enabled tool, it appears here with a live SLA countdown.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
            {runtimeActions.map((a) => {
              const sla = formatSlaBadge(a);
              const toolLabel = a.tool_slug
                ? `${a.tool_slug}${a.tool_version_number ? `@v${a.tool_version_number}` : ''}`
                : 'Action';
              return (
                <div
                  key={a.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-muted/20 transition"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">{a.short_code}</span>
                      <span className="text-sm font-semibold text-foreground">{toolLabel}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          a.status === 'PENDING'
                            ? 'bg-secondary text-secondary-foreground'
                            : a.status === 'APPROVED'
                              ? 'border border-emerald-500/50 text-emerald-600 dark:text-emerald-400'
                              : 'border border-destructive/50 text-destructive'
                        }`}
                      >
                        {a.status}
                      </span>
                      <span
                        className={
                          sla.urgent
                            ? 'font-semibold text-amber-600 dark:text-amber-400'
                            : 'text-muted-foreground'
                        }
                      >
                        SLA: {sla.text}
                      </span>
                    </div>
                    <div className="text-foreground">{a.summary}</div>
                    <div className="text-muted-foreground">
                      Source: <strong className="text-foreground">{a.workflow_name || 'Workflow / Agent'}</strong> · MTTR:{' '}
                      <strong className="text-foreground">{formatDuration(a.mttr_seconds)}</strong>
                    </div>
                  </div>

                  <div>
                    {a.status === 'PENDING' ? (
                      canDecide ? (
                        <button
                          type="button"
                          onClick={() => setSelectedAction(a)}
                          className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                        >
                          Review &amp; Act
                        </button>
                      ) : (
                        <span className="text-muted-foreground">Awaiting Admin</span>
                      )
                    ) : (
                      <span className="text-muted-foreground">
                        {a.status === 'EXPIRED' ? 'Failed safe (not executed)' : 'Completed'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : publishRequests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-xs text-muted-foreground">
          No pending Tool publish requests.
        </div>
      ) : (
        <div className="space-y-2.5">
          {publishRequests.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">{p.short_code}</span>
                  <span className="text-sm font-semibold text-foreground">
                    {p.tool_slug || 'Draft Tool'} (Draft v{p.tool_version_number || 1})
                  </span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium">
                    {p.status}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {p.summary} · Submitted by <strong className="text-foreground">{p.requester_name || 'Designer'}</strong>
                </div>
              </div>
              {p.status === 'PENDING' && canDecide && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedAction(p)}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={decideMutation.isPending}
                    onClick={() =>
                      decideMutation.mutate({
                        actionId: p.id,
                        decision: 'APPROVED',
                        comment: 'Approved for Tenant Catalog',
                      })
                    }
                    className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                  >
                    Approve &amp; Publish
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Review & Act Slide-Over Drawer (True to Wireframe Screen 5) */}
      {selectedAction && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAction(null);
          }}
        >
          <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card p-5 shadow-2xl gap-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Review Action · {selectedAction.short_code}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {selectedAction.workflow_name || 'Studio'} → {selectedAction.tool_slug || 'Tool'} · SLA:{' '}
                  {formatSlaBadge(selectedAction).text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAction(null)}
                aria-label="Close review drawer"
                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drawerError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {drawerError}
              </div>
            )}

            <div className="space-y-3 text-xs flex-1">
              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <div className="font-semibold text-foreground mb-1">Proposed Action Summary</div>
                <div className="text-foreground">{selectedAction.summary}</div>
              </div>

              {selectedAction.action_type === 'RUNTIME_EXECUTION' && (
                <div className="space-y-1">
                  <label className="font-semibold text-foreground block">
                    Proposed Tool Inputs (Editable JSON on Approve)
                  </label>
                  <textarea
                    rows={7}
                    value={payloadDraft}
                    onChange={(e) => setPayloadDraft(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-foreground block">
                  Decision Comment (Required on Reject)
                </label>
                <textarea
                  rows={3}
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Add approval note or rejection reason..."
                  className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground"
                />
              </div>
            </div>

            <div className="mt-auto flex items-center justify-end gap-2 border-t border-border pt-3 text-xs">
              <button
                type="button"
                disabled={decideMutation.isPending}
                onClick={() =>
                  decideMutation.mutate({
                    actionId: selectedAction.id,
                    decision: 'REJECTED',
                    comment: commentDraft,
                  })
                }
                className="rounded-lg border border-destructive text-destructive px-3.5 py-2 font-semibold hover:bg-destructive/10 disabled:opacity-50 cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={decideMutation.isPending}
                onClick={() =>
                  decideMutation.mutate({
                    actionId: selectedAction.id,
                    decision: 'APPROVED',
                    comment: commentDraft,
                    rawPayload:
                      selectedAction.action_type === 'RUNTIME_EXECUTION' ? payloadDraft : undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                {decideMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {selectedAction.action_type === 'TOOL_PUBLISH'
                  ? 'Approve & Publish'
                  : 'Approve & Resume'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

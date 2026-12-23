'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Loader2, ShieldCheck, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import { useModalFocus } from '../components/useModalFocus';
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
  if (a.status === 'PENDING' || a.status === 'HOLD' || a.status === 'ESCALATED') {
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

function getStatusBadgeStyle(status: ApprovalStatus): React.CSSProperties {
  switch (status) {
    case 'APPROVED':
      return {
        color: 'var(--on-hitl-approved-container)',
        backgroundColor: 'var(--hitl-approved-container)',
        borderColor: 'var(--hitl-approved)',
      };
    case 'AUTO_APPROVED':
      return {
        color: 'var(--on-hitl-auto-approved-container)',
        backgroundColor: 'var(--hitl-auto-approved-container)',
        borderColor: 'var(--hitl-auto-approved)',
      };
    case 'REJECTED':
      return {
        color: 'var(--on-hitl-rejected-container)',
        backgroundColor: 'var(--hitl-rejected-container)',
        borderColor: 'var(--hitl-rejected)',
      };
    case 'HOLD':
      return {
        color: 'var(--on-hitl-hold-container)',
        backgroundColor: 'var(--hitl-hold-container)',
        borderColor: 'var(--hitl-hold)',
      };
    case 'ESCALATED':
      return {
        color: 'var(--on-hitl-escalated-container)',
        backgroundColor: 'var(--hitl-escalated-container)',
        borderColor: 'var(--hitl-escalated)',
      };
    case 'EXPIRED':
      return {
        color: 'var(--on-hitl-expired-container)',
        backgroundColor: 'var(--hitl-expired-container)',
        borderColor: 'var(--hitl-expired)',
      };
    case 'PENDING':
    default:
      return {
        color: 'var(--on-hitl-pending-container)',
        backgroundColor: 'var(--hitl-pending-container)',
        borderColor: 'var(--hitl-pending)',
      };
  }
}

const ACTIVE_WAITING_STATUSES = new Set<ApprovalStatus>(['PENDING', 'HOLD', 'ESCALATED']);

export default function StudioApprovalsPage() {
  const queryClient = useQueryClient();
  const { selectedCustomerId, isSystemAdmin, isTenantAdmin } = useStudio();
  const canDecideDefault = isSystemAdmin || isTenantAdmin;

  const [subtab, setSubtab] = useState<'workflow' | 'runtime' | 'publish'>('workflow');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WAITING' | 'HISTORY' | ApprovalStatus>('ALL');
  const [selectedAction, setSelectedAction] = useState<PendingActionSummary | null>(null);
  const reviewDialogRef = useModalFocus<HTMLDivElement>(
    Boolean(selectedAction),
    () => setSelectedAction(null),
  );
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
      decision: 'APPROVED' | 'REJECTED' | 'HOLD' | 'ESCALATED';
      comment: string;
      rawPayload?: string;
    }) => {
      if ((decision === 'REJECTED' || decision === 'HOLD' || decision === 'ESCALATED') && !comment.trim()) {
        throw new Error(`A decision comment is required when setting status to ${decision}.`);
      }
      let modifiedPayload: Record<string, any> | undefined;
      if (decision === 'APPROVED' && rawPayload != null) {
        try {
          modifiedPayload = JSON.parse(rawPayload);
        } catch {
          throw new Error('Proposed Inputs must be valid JSON.');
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
    hold_count: 0,
    escalated_count: 0,
    expiring_soon_count: 0,
    avg_mttr_seconds: null,
    sla_compliance_pct: null,
  };
  const workflowApprovals = data?.workflow_approvals ?? [];
  const runtimeActions = data?.runtime_actions ?? [];
  const publishRequests = data?.publish_requests ?? [];

  const rowCanDecide = (a: PendingActionSummary) =>
    ACTIVE_WAITING_STATUSES.has(a.status) && Boolean(a.can_decide ?? canDecideDefault);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-card bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="type-headline-small text-foreground">Approvals · Pending Actions</h1>
            <p className="text-xs text-muted-foreground">
              Waiting workflow gates, HITL tool actions, and publish requests. Timeouts fail safe (never auto-approve).
            </p>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['ALL', 'WAITING', 'PENDING', 'HOLD', 'ESCALATED', 'HISTORY', 'APPROVED', 'REJECTED', 'EXPIRED'] as const).map((st) => (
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-card border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Pending</div>
          <div className="mt-1 text-headline-medium sm:text-headline-large font-medium tabular-nums" style={{ color: 'var(--hitl-pending)' }}>
            {kpis.pending_count}
          </div>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">On Hold</div>
          <div className="mt-1 text-headline-medium sm:text-headline-large font-medium tabular-nums" style={{ color: 'var(--hitl-hold)' }}>
            {kpis.hold_count ?? 0}
          </div>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Escalated</div>
          <div className="mt-1 text-headline-medium sm:text-headline-large font-medium tabular-nums" style={{ color: 'var(--hitl-escalated)' }}>
            {kpis.escalated_count ?? 0}
          </div>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Avg MTTR</div>
          <div className="mt-1 text-headline-medium sm:text-headline-large font-medium tabular-nums text-foreground">
            {formatDuration(kpis.avg_mttr_seconds)}
          </div>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">SLA Compliance</div>
          <div className="mt-1 text-headline-medium sm:text-headline-large font-medium tabular-nums" style={{ color: 'var(--hitl-approved)' }}>
            {kpis.sla_compliance_pct != null ? `${kpis.sla_compliance_pct}%` : '—'}
          </div>
        </div>
      </div>

      {/* 3 Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Approval queues"
        className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-border text-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subtab === 'workflow'}
          onClick={() => setSubtab('workflow')}
          className={`pb-2.5 font-semibold transition cursor-pointer ${
            subtab === 'workflow'
              ? 'border-b-2 border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Workflow Approvals ({data?.total_workflow ?? workflowApprovals.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subtab === 'runtime'}
          onClick={() => setSubtab('runtime')}
          className={`pb-2.5 font-semibold transition cursor-pointer ${
            subtab === 'runtime'
              ? 'border-b-2 border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Runtime Tool Actions ({data?.total_runtime ?? runtimeActions.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subtab === 'publish'}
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
            <div key={k} className="h-20 rounded-card border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : subtab === 'workflow' ? (
        workflowApprovals.length === 0 ? (
          <div className="rounded-card border border-dashed border-border bg-card p-10 text-center space-y-1.5">
            <Clock className="h-6 w-6 mx-auto text-muted-foreground" />
            <div className="text-sm font-semibold text-foreground">No workflow approvals</div>
            <p className="text-xs text-muted-foreground">
              When a workflow pauses at an Approval Gate node, it appears here with context, matched rule, and prior-step history.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border rounded-card border border-border bg-card overflow-hidden">
            {workflowApprovals.map((a) => {
              const sla = formatSlaBadge(a);
              return (
                <div
                  key={a.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-muted/20 transition"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">{a.short_code}</span>
                      <span className="text-sm font-semibold text-foreground">
                        {a.node_label || a.workflow_name || 'Approval Gate'}
                      </span>
                      <span
                        className="rounded-full border px-2 py-0.5 text-xs font-semibold"
                        style={getStatusBadgeStyle(a.status)}
                      >
                        {a.status}
                      </span>
                      <span
                        className={
                          sla.urgent
                            ? 'font-semibold text-warning '
                            : 'text-muted-foreground'
                        }
                      >
                        SLA: {sla.text}
                      </span>
                    </div>
                    <div className="text-foreground">{a.summary}</div>
                    <div className="text-muted-foreground flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>
                        Workflow: <strong className="text-foreground">{a.workflow_name || 'Workflow'}</strong>
                      </span>
                      <span>
                        · Assigned:{' '}
                        <strong className="text-foreground">
                          {a.assigned_approver_name || a.assigned_approver_role}
                        </strong>
                      </span>
                      {a.matched_rule_summary && (
                        <span>
                          · Rule: <strong className="text-foreground">{a.matched_rule_summary}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedAction(a)}
                      className={
                        rowCanDecide(a)
                          ? 'rounded-field bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer'
                          : 'rounded-field border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer'
                      }
                    >
                      {rowCanDecide(a) ? 'Review & Act' : 'View History'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : subtab === 'runtime' ? (
        runtimeActions.length === 0 ? (
          <div className="rounded-card border border-dashed border-border bg-card p-10 text-center space-y-1.5">
            <Clock className="h-6 w-6 mx-auto text-muted-foreground" />
            <div className="text-sm font-semibold text-foreground">No runtime actions in queue</div>
            <p className="text-xs text-muted-foreground">
              When an Agent or Workflow pauses on a HITL-enabled tool, it appears here with a live SLA countdown.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border rounded-card border border-border bg-card overflow-hidden">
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
                        className="rounded-full border px-2 py-0.5 text-xs font-semibold"
                        style={getStatusBadgeStyle(a.status)}
                      >
                        {a.status}
                      </span>
                      <span
                        className={
                          sla.urgent
                            ? 'font-semibold text-warning '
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
                    {rowCanDecide(a) ? (
                      <button
                        type="button"
                        onClick={() => setSelectedAction(a)}
                        className="rounded-field bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                      >
                        Review &amp; Act
                      </button>
                    ) : (
                      <span className="text-muted-foreground">
                        {a.status === 'EXPIRED' ? 'Failed safe (not executed)' : ACTIVE_WAITING_STATUSES.has(a.status) ? 'Awaiting Approver' : 'Completed'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : publishRequests.length === 0 ? (
        <div className="rounded-card border border-dashed border-border bg-card p-10 text-center text-xs text-muted-foreground">
          No pending Tool publish requests.
        </div>
      ) : (
        <div className="space-y-2.5">
          {publishRequests.map((p) => (
            <div
              key={p.id}
              className="rounded-card border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">{p.short_code}</span>
                  <span className="text-sm font-semibold text-foreground">
                    {p.tool_slug || 'Draft Tool'} (Draft v{p.tool_version_number || 1})
                  </span>
                  <span
                    className="rounded-full border px-2 py-0.5 text-xs font-semibold"
                    style={getStatusBadgeStyle(p.status)}
                  >
                    {p.status}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {p.summary} · Submitted by <strong className="text-foreground">{p.requester_name || 'Designer'}</strong>
                </div>
              </div>
              {rowCanDecide(p) && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedAction(p)}
                    className="rounded-field border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted cursor-pointer"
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
                    className="rounded-field bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                  >
                    Approve &amp; Publish
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Review & Act Slide-Over Drawer */}
      {selectedAction && (
        <div
          ref={reviewDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Review action ${selectedAction.short_code}`}
          className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAction(null);
          }}
        >
          <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card p-5 shadow-2xl gap-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-foreground">
                    Review · {selectedAction.short_code}
                  </h2>
                  <span
                    className="rounded-full border px-2 py-0.5 text-xs font-semibold"
                    style={getStatusBadgeStyle(selectedAction.status)}
                  >
                    {selectedAction.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedAction.workflow_name || 'Studio'} →{' '}
                  {selectedAction.node_label || selectedAction.tool_slug || 'Action'} · SLA:{' '}
                  {formatSlaBadge(selectedAction).text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAction(null)}
                aria-label="Close review drawer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-field border border-border text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drawerError && (
              <div className="rounded-field border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {drawerError}
              </div>
            )}

            <div className="space-y-3 text-xs flex-1">
              <div className="rounded-field border border-border bg-muted/20 p-3 space-y-1">
                <div className="font-semibold text-foreground">Summary</div>
                <div className="text-foreground">{selectedAction.summary}</div>
                {selectedAction.pause_reason && (
                  <div className="text-muted-foreground">Pause reason: {selectedAction.pause_reason}</div>
                )}
                {selectedAction.matched_rule_summary && (
                  <div className="text-muted-foreground">
                    Matched rule: <strong className="text-foreground">{selectedAction.matched_rule_summary}</strong>
                  </div>
                )}
                <div className="text-muted-foreground">
                  Assigned to:{' '}
                  <strong className="text-foreground">
                    {selectedAction.assigned_approver_name || selectedAction.assigned_approver_role}
                  </strong>
                </div>
              </div>

              {selectedAction.context_snapshot && Object.keys(selectedAction.context_snapshot).length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-foreground">Decision Context Snapshot</div>
                  <pre className="max-h-40 overflow-auto rounded-field border border-border bg-background p-2.5 font-mono text-xs text-foreground">
                    {JSON.stringify(selectedAction.context_snapshot, null, 2)}
                  </pre>
                </div>
              )}

              {selectedAction.workflow_history && selectedAction.workflow_history.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-foreground">Workflow History So Far</div>
                  <div className="space-y-1.5 rounded-field border border-border bg-muted/10 p-2.5">
                    {selectedAction.workflow_history.map((h, i) => (
                      <div key={i} className="border-b border-border/60 last:border-b-0 pb-1.5 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{String(h.label || h.node_id || `Step ${i + 1}`)}</span>
                          <span className="text-xs uppercase text-muted-foreground">{String(h.decision || h.status || 'done')}</span>
                        </div>
                        {h.comment && (
                          <div className="text-xs text-muted-foreground italic">&ldquo;{String(h.comment)}&rdquo;</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedAction.audit_trail && selectedAction.audit_trail.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-foreground">Approval Audit Trail</div>
                  <div className="space-y-1 rounded-field border border-border bg-muted/10 p-2.5">
                    {selectedAction.audit_trail.map((ev, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-foreground">{String(ev.event)}</span>{' '}
                          <span className="text-muted-foreground">by {String(ev.actor || 'system')}</span>
                          {ev.detail && <div className="text-muted-foreground">{String(ev.detail)}</div>}
                        </div>
                        <span className="text-xs text-muted-foreground shrink-0">
                          {ev.at ? new Date(String(ev.at)).toLocaleString() : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(selectedAction.action_type === 'RUNTIME_EXECUTION' ||
                selectedAction.action_type === 'WORKFLOW_APPROVAL') &&
                rowCanDecide(selectedAction) && (
                  <div className="space-y-1">
                    <label className="font-semibold text-foreground block">
                      Proposed Payload (Editable JSON on Approve)
                    </label>
                    <textarea
                      rows={5}
                      value={payloadDraft}
                      onChange={(e) => setPayloadDraft(e.target.value)}
                      className="w-full rounded-field border border-border bg-background p-2.5 font-mono text-xs text-foreground"
                    />
                  </div>
                )}

              {rowCanDecide(selectedAction) && (
                <div className="space-y-1">
                  <label className="font-semibold text-foreground block">
                    Decision Comment (Required on Reject / Hold / Escalate)
                  </label>
                  <textarea
                    rows={3}
                    value={commentDraft}
                    onChange={(e) => setCommentDraft(e.target.value)}
                    placeholder="Add approval note, hold reason, escalation note, or rejection reason..."
                    className="w-full rounded-field border border-border bg-background p-2.5 text-xs text-foreground"
                  />
                </div>
              )}
            </div>

            {rowCanDecide(selectedAction) && (
              <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3 text-xs">
                {selectedAction.action_type === 'WORKFLOW_APPROVAL' && (
                  <>
                    <button
                      type="button"
                      disabled={decideMutation.isPending}
                      onClick={() =>
                        decideMutation.mutate({
                          actionId: selectedAction.id,
                          decision: 'HOLD',
                          comment: commentDraft,
                        })
                      }
                      className="rounded-field border px-3 py-2 font-semibold disabled:opacity-50 cursor-pointer"
                      style={{
                        color: 'var(--on-hitl-hold-container)',
                        backgroundColor: 'var(--hitl-hold-container)',
                        borderColor: 'var(--hitl-hold)',
                      }}
                    >
                      Hold
                    </button>
                    <button
                      type="button"
                      disabled={decideMutation.isPending}
                      onClick={() =>
                        decideMutation.mutate({
                          actionId: selectedAction.id,
                          decision: 'ESCALATED',
                          comment: commentDraft,
                        })
                      }
                      className="rounded-field border px-3 py-2 font-semibold disabled:opacity-50 cursor-pointer"
                      style={{
                        color: 'var(--on-hitl-escalated-container)',
                        backgroundColor: 'var(--hitl-escalated-container)',
                        borderColor: 'var(--hitl-escalated)',
                      }}
                    >
                      Escalate
                    </button>
                  </>
                )}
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
                  className="rounded-field border border-destructive text-destructive px-3.5 py-2 font-semibold hover:bg-destructive/10 disabled:opacity-50 cursor-pointer"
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
                        selectedAction.action_type === 'RUNTIME_EXECUTION' ||
                        selectedAction.action_type === 'WORKFLOW_APPROVAL'
                          ? payloadDraft
                          : undefined,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-field bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                >
                  {decideMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {selectedAction.action_type === 'TOOL_PUBLISH'
                    ? 'Approve & Publish'
                    : 'Approve & Resume'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

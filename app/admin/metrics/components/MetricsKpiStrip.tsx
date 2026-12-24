'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Coins,
  PlayCircle,
  ShieldAlert,
} from 'lucide-react';
import { MetricCard } from '@components/MetricCard';
import { Card } from '@components/ui/card';
import type { KpiSummary } from '@/lib/types/metrics';

interface MetricsKpiStripProps {
  kpi?: KpiSummary;
  isLoading: boolean;
  bucketMinutes?: number;
}

export function MetricsKpiStrip({ kpi, isLoading, bucketMinutes }: MetricsKpiStripProps) {
  if (isLoading || !kpi) {
    return (
      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        aria-busy="true"
        aria-label="Loading KPI summary"
      >
        {Array.from({ length: 6 }).map((_, idx) => (
          <Card key={idx} className="h-32 animate-pulse bg-surface-container p-6" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <MetricCard
        title="Total Executions"
        value={kpi.total_executions.toLocaleString()}
        subtext={bucketMinutes ? `${bucketMinutes}m buckets` : undefined}
        icon={<Activity className="h-4 w-4" aria-hidden="true" />}
      />
      <MetricCard
        title="Error Rate"
        value={kpi.error_rate_pct.toFixed(1)}
        unit="%"
        isPositive={false}
        subtext="Failed / terminal runs"
        icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
      />
      <MetricCard
        title="P95 Latency"
        value={Math.round(kpi.p95_latency_ms).toLocaleString()}
        unit="ms"
        subtext="End-to-end execution"
        icon={<Clock className="h-4 w-4" aria-hidden="true" />}
      />
      <MetricCard
        title="Active Now"
        value={kpi.active_running.toLocaleString()}
        subtext="In-flight executions"
        icon={<PlayCircle className="h-4 w-4" aria-hidden="true" />}
      />
      <MetricCard
        title="Tokens / Cost"
        value={kpi.total_tokens.toLocaleString()}
        subtext={`Est. $${kpi.estimated_cost_usd.toFixed(4)}`}
        icon={<Coins className="h-4 w-4" aria-hidden="true" />}
      />
      <MetricCard
        title="Pending HITL"
        value={kpi.pending_hitl_approvals.toLocaleString()}
        subtext={`${kpi.guardrail_triggers.toLocaleString()} guardrail triggers`}
        icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
      />
    </div>
  );
}

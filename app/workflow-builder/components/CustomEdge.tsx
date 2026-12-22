'use client';

import React from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  type Edge,
  type EdgeProps,
  getBezierPath,
  useReactFlow,
} from '@xyflow/react';

type CustomLabelEdgeType = Edge<{
  condition?: string;
  expression?: string;
  label?: string;
}>;

type CustomLabelEdgeProps = EdgeProps<CustomLabelEdgeType>;

export function CustomLabelEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  sourceHandleId,
  data,
  style = {},
  markerEnd,
  markerStart,
}: CustomLabelEdgeProps) {
  const { getEdge } = useReactFlow();
  // Retrieve the edge definition to get any saved condition or expression fields
  const edge = getEdge(id);
  let condition =
    data?.condition || (edge as any)?.condition || sourceHandleId || edge?.sourceHandle || '';
  if (condition === 'source-right' || condition === 'source-bottom') {
    condition = 'default';
  }
  const expression = data?.expression || (edge as any)?.expression || '';

  const normalized = String(condition || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const isSuccessType = normalized === 'success';
  const isFailureType = normalized === 'failure';

  // STORY-HITL-WF-001: Semantic HITL outcome styling from globals.css tokens with hex fallbacks
  // so SVG strokes/markers remain strictly visible even before CSS vars hydrate or inside SVG defs.
  const HITL_EDGE_STYLES: Record<string, { stroke: string; text: string; bg: string; border: string; label: string }> = {
    approved: {
      stroke: 'var(--hitl-approved, #047857)',
      text: 'var(--on-hitl-approved-container, #065f46)',
      bg: 'var(--hitl-approved-container, #ecfdf5)',
      border: 'var(--hitl-approved, #047857)',
      label: 'Approved',
    },
    auto_approved: {
      stroke: 'var(--hitl-auto-approved, #0f766e)',
      text: 'var(--on-hitl-auto-approved-container, #115e59)',
      bg: 'var(--hitl-auto-approved-container, #ccfbf1)',
      border: 'var(--hitl-auto-approved, #0f766e)',
      label: 'Auto-Approved',
    },
    rejected: {
      stroke: 'var(--hitl-rejected, #b3261e)',
      text: 'var(--on-hitl-rejected-container, #991b1b)',
      bg: 'var(--hitl-rejected-container, #fef2f2)',
      border: 'var(--hitl-rejected, #b3261e)',
      label: 'Rejected',
    },
    hold: {
      stroke: 'var(--hitl-hold, #b45309)',
      text: 'var(--on-hitl-hold-container, #92400e)',
      bg: 'var(--hitl-hold-container, #fffbeb)',
      border: 'var(--hitl-hold, #b45309)',
      label: 'Hold',
    },
    escalated: {
      stroke: 'var(--hitl-escalated, #c2410c)',
      text: 'var(--on-hitl-escalated-container, #9a3412)',
      bg: 'var(--hitl-escalated-container, #fff7ed)',
      border: 'var(--hitl-escalated, #c2410c)',
      label: 'Escalated',
    },
    expired: {
      stroke: 'var(--hitl-expired, #475569)',
      text: 'var(--on-hitl-expired-container, #334155)',
      bg: 'var(--hitl-expired-container, #f1f5f9)',
      border: 'var(--hitl-expired, #475569)',
      label: 'Expired',
    },
    pending: {
      stroke: 'var(--hitl-pending, #4338ca)',
      text: 'var(--on-hitl-pending-container, #3730a3)',
      bg: 'var(--hitl-pending-container, #eef2ff)',
      border: 'var(--hitl-pending, #4338ca)',
      label: 'Pending',
    },
  };

  const hitlStyle = HITL_EDGE_STYLES[normalized];

  // Always show the condition/expression directly on the connector (no click needed to read condition)
  const rawLabel = hitlStyle
    ? expression
      ? `${hitlStyle.label} · ${expression}`
      : hitlStyle.label
    : expression
      ? condition && condition !== 'default' && condition !== 'success' && condition !== 'failure'
        ? `${condition}: ${expression}`
        : expression
      : condition && condition !== 'default'
        ? condition.charAt(0).toUpperCase() + condition.slice(1)
        : '';
  const displayLabel = rawLabel.length > 42 ? `${rawLabel.slice(0, 39)}…` : rawLabel;

  // Edge stroke and label colors based on the condition type (always visible high-contrast fallback)
  let strokeColor = '#64748b';
  let strokeWidth = 2.5;
  let labelColor = 'var(--on-surface-variant, #334155)';
  let labelBgColor = 'var(--surface-container-low, #ffffff)';
  let labelBorderColor = 'var(--outline-variant, #94a3b8)';

  if (hitlStyle) {
    strokeColor = hitlStyle.stroke;
    labelColor = hitlStyle.text;
    labelBgColor = hitlStyle.bg;
    labelBorderColor = hitlStyle.border;
  } else if (isSuccessType) {
    strokeColor = 'var(--success, #047857)';
    labelColor = 'var(--on-success-container, #065f46)';
    labelBgColor = 'var(--success-container, #ecfdf5)';
    labelBorderColor = 'var(--success, #047857)';
  } else if (isFailureType) {
    strokeColor = 'var(--destructive, #b3261e)';
    labelColor = 'var(--on-error-container, #991b1b)';
    labelBgColor = 'var(--error-container, #fef2f2)';
    labelBorderColor = 'var(--destructive, #b3261e)';
  } else if ((condition && condition !== 'default') || expression) {
    strokeColor = 'var(--info, #1d4ed8)';
    labelColor = 'var(--on-info-container, #1e40af)';
    labelBgColor = 'var(--info-container, #eff6ff)';
    labelBorderColor = 'var(--info, #1d4ed8)';
  }

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...(style || {}),
          stroke: strokeColor,
          strokeWidth,
          transition: 'stroke 0.3s ease, stroke-width 0.3s ease',
        }}
        markerEnd={markerEnd ? `url(#${id}-marker-end)` : undefined}
        markerStart={markerStart ? `url(#${id}-marker-start)` : undefined}
      />

      {/* Dynamic colored SVG markers for edge arrows */}
      <svg style={{ position: 'absolute', width: 0, height: 0 }}>
        <defs>
          <marker
            id={`${id}-marker-end`}
            viewBox="0 0 16 16"
            refX="12"
            refY="8"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path
              d="M 0 0 L 16 8 L 0 16 z"
              fill={strokeColor}
              style={{ transition: 'fill 0.3s ease' }}
            />
          </marker>
        </defs>
      </svg>

      {/* Render the Condition Pill Badge */}
      {displayLabel && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'none', // Set to none so clicks fall through to select the edge path underneath
              backgroundColor: labelBgColor,
              color: labelColor,
              padding: '3px 10px',
              borderRadius: 'var(--shape-full)',
              fontSize: 'var(--type-label-small-size)',
              fontWeight: 500,
              whiteSpace: 'nowrap',
              border: `1.5px solid ${labelBorderColor}`,
              boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
              userSelect: 'none',
              transition: 'all 0.3s ease',
            }}
            className="nodrag nopan hover:scale-105 active:scale-95"
          >
            {displayLabel}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

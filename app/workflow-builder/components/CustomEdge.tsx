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

  const isSuccessType = String(condition || '').toLowerCase() === 'success';
  const isFailureType = String(condition || '').toLowerCase() === 'failure';

  // Label to render (only show the condition name/label, and not the raw expression)
  const labelText = condition || (expression ? 'Custom' : '');
  const displayLabel = labelText ? labelText.charAt(0).toUpperCase() + labelText.slice(1) : '';

  // Edge stroke and label colors based on the condition type
  let strokeColor = 'var(--outline)';
  let strokeWidth = 2.5;
  let labelColor = 'var(--on-surface-variant)';
  let labelBgColor = 'var(--surface-container-low)';
  let labelBorderColor = 'var(--outline-variant)';

  if (isSuccessType) {
    strokeColor = 'var(--success)';
    labelColor = 'var(--on-success-container)';
    labelBgColor = 'var(--success-container)';
    labelBorderColor = 'var(--success)';
  } else if (isFailureType) {
    strokeColor = 'var(--destructive)';
    labelColor = 'var(--on-error-container)';
    labelBgColor = 'var(--error-container)';
    labelBorderColor = 'var(--destructive)';
  } else if ((condition && condition !== 'default') || expression) {
    strokeColor = 'var(--info)';
    labelColor = 'var(--on-info-container)';
    labelBgColor = 'var(--info-container)';
    labelBorderColor = 'var(--info)';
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

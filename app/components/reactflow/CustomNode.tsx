import { type NodeProps, type Node, Handle, Position } from '@xyflow/react';
import { CustomNodeData } from './CustomNodeData';
import { renderNodeIcon } from '@/lib/icons';
import { Loader2, CheckCircle2, XCircle, Zap, Share2, UserCheck } from 'lucide-react';
import { getCategory, resolveThemeColor } from '../component-categoriees';

export const CustomNode = ({ data, selected }: NodeProps<Node<CustomNodeData>>) => {
  const {
    label,
    name,
    model,
    node_type,
    icon,
    color,
    category_color,
    executionStatus,
    description,
    readOnly,
  } = data;
  const title = label || name || 'Untitled Node';

  const outputContractRules =
    (data as any)?.output_contract?.rules || (data as any)?.outputContract?.rules || [];
  const sharesState =
    Array.isArray(outputContractRules) &&
    outputContractRules.some((r: any) => r && (r.stateable || r.state_required));

  const handleStyle = readOnly ? { opacity: 0, pointerEvents: 'none' as const } : undefined;

  const isConditionNode =
    node_type?.toLowerCase() === 'condition' ||
    name?.toLowerCase().includes('condition') ||
    (data as any).category?.toString().toLowerCase() === 'condition' ||
    (data as any).group?.toString().toLowerCase() === 'condition';

  // STORY-HITL-WF-001: Compact Approval Gate node variant with UserCheck icon and multiple I/O handles
  const isApprovalNode =
    name?.toLowerCase() === 'approval_gate' ||
    (data as any).group?.toString().toLowerCase() === 'governance';

  if (isApprovalNode) {
    const props = (data as any)?.properties || {};
    const rulesCount = Array.isArray(props.approval_rules) ? props.approval_rules.length : 0;
    const defaultRole = props.default_approver_role || 'tenant_admin';

    const stLower = String(executionStatus || '').toLowerCase();
    const dotColor =
      stLower === 'paused' || stLower === 'pending'
        ? 'var(--hitl-pending, #4338ca)'
        : stLower === 'hold'
          ? 'var(--hitl-hold, #b45309)'
          : stLower === 'escalated'
            ? 'var(--hitl-escalated, #c2410c)'
            : stLower === 'success' || stLower === 'approved'
              ? 'var(--hitl-approved, #047857)'
              : stLower === 'error' || stLower === 'failure' || stLower === 'rejected'
                ? 'var(--hitl-rejected, #b3261e)'
                : stLower === 'expired'
                  ? 'var(--hitl-expired, #475569)'
                  : '#94a3b8';

    const minH = 64;

    return (
      <div
        className={`relative w-[178px] rounded-xl border bg-[var(--surface-container-low,#ffffff)] px-2.5 py-2 flex items-center gap-2 transition-all duration-200 ${
          selected
            ? 'border-[var(--hitl-pending,#4338ca)] shadow-md ring-2 ring-[var(--hitl-pending,#4338ca)]/20'
            : 'border-[var(--outline-variant,#e2e8f0)] shadow-sm hover:border-[var(--hitl-pending,#4338ca)]/60'
        }`}
        style={{
          minHeight: `${minH}px`,
        }}
      >
        <span
          aria-hidden="true"
          className="w-[3px] self-stretch rounded-full shrink-0"
          style={{ backgroundColor: 'var(--hitl-pending, #4338ca)' }}
        />
        <div
          className="relative w-7 h-7 shrink-0 rounded-full flex items-center justify-center"
          style={{
            backgroundColor: 'var(--hitl-pending-container, #eef2ff)',
            color: 'var(--on-hitl-pending-container, #3730a3)',
          }}
        >
          <UserCheck size={14} />
          <span
            className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white"
            style={{ backgroundColor: dotColor }}
            title={executionStatus || 'ready'}
          />
        </div>

        <div className="flex-1 min-w-0 pr-1">
          <h4 className="text-[12px] font-semibold text-slate-800 truncate" title={title}>
            {title}
          </h4>
          <p className="text-[12px] truncate" style={{ color: 'var(--on-surface-variant, #475569)' }}>
            {rulesCount > 0 ? `${rulesCount} rule${rulesCount > 1 ? 's' : ''}` : defaultRole}
          </p>
        </div>

        {/* Standard Input Handles */}
        <Handle
          type="target"
          position={Position.Left}
          id="target-left"
          className="!-left-[4px] shadow-sm cursor-pointer"
          style={handleStyle}
        />
        <Handle
          type="target"
          position={Position.Top}
          id="target-top"
          className="!-top-[4px] shadow-sm cursor-pointer"
          style={handleStyle}
        />
        <Handle
          type="target"
          position={Position.Bottom}
          id="target-bottom"
          className="!-bottom-[4px] shadow-sm cursor-pointer"
          style={handleStyle}
        />

        {/* Standard Output Handles — outcome color & label come from the connector's selected condition */}
        <Handle
          type="source"
          position={Position.Right}
          id="source-right"
          title="Connect outcome branch and choose condition on the connector"
          className="!-right-[4px] shadow-sm cursor-pointer"
          style={handleStyle}
        />
        <Handle
          type="source"
          position={Position.Bottom}
          id="source-bottom"
          title="Connect outcome branch and choose condition on the connector"
          className="!-bottom-[4px] shadow-sm cursor-pointer"
          style={handleStyle}
        />
      </div>
    );
  }

  // Determine status-specific styling
  const getStatusStyles = () => {
    switch (executionStatus) {
      case 'running':
        return {
          cardBorder: 'border-blue-500 shadow-md ring-1 ring-blue-500/20',
          badge: (
            <span className="flex items-center text-[8px] text-primary animate-pulse bg-blue-50/50 px-1 rounded font-semibold border border-blue-200">
              <Loader2 size={8} className="animate-spin mr-0.5" /> Run
            </span>
          ),
        };
      case 'success':
        return {
          cardBorder: 'border-emerald-500 shadow-sm',
          badge: (
            <span className="flex items-center text-[8px] text-emerald-600 bg-emerald-50/50 px-1 rounded font-semibold border border-emerald-200">
              <CheckCircle2 size={8} className="mr-0.5" /> Done
            </span>
          ),
        };
      case 'error':
      case 'failure':
        return {
          cardBorder: 'border-rose-500 shadow-md ring-1 ring-rose-500/10',
          badge: (
            <span className="flex items-center text-[8px] text-rose-600 bg-rose-50/50 px-1 rounded font-semibold border border-rose-200 animate-bounce">
              <XCircle size={8} className="mr-0.5" /> Err
            </span>
          ),
        };
      case 'idle':
      default:
        // Undefined or idle on initial load: render neutral border with no run badge
        return {
          cardBorder: selected ? 'border-slate-100' : 'border-slate-200 hover:border-slate-300',
          badge: null,
        };
    }
  };

  const statusStyles = getStatusStyles();
  const fallbackCategory = getCategory((data as any).category || (data as any).group);
  const themeColor = resolveThemeColor(
    category_color,
    color,
    fallbackCategory?.color,
    '#3b82f6',
  );
  const iconBgColor =
    themeColor.startsWith('#') && themeColor.length === 7
      ? `${themeColor}18`
      : `color-mix(in srgb, ${themeColor} 12%, transparent)`;
  const isTrigger =
    node_type?.toLowerCase() === 'trigger' ||
    (data as any).category?.toString().toLowerCase() === 'trigger' ||
    (data as any).group?.toString().toLowerCase() === 'trigger';

  const renderOutput = () => {
    if (executionStatus === 'error' || executionStatus === 'failure') {
      const errorMsg =
        typeof data.output === 'string'
          ? data.output
          : data.output?.error || data.error || 'Execution failed';
      return (
        <div className="mt-2.5 pt-2 border-t border-rose-100 w-full text-left animate-in fade-in duration-200">
          <span className="font-bold text-[8px] text-rose-500 uppercase tracking-wider block mb-1">
            Error
          </span>
          <pre className="bg-rose-50/50 border border-rose-100 rounded-lg p-1.5 font-mono text-[8px] text-rose-700 max-h-20 overflow-y-auto whitespace-pre-wrap break-all custom-scrollbar leading-normal">
            {errorMsg}
          </pre>
        </div>
      );
    }

    if (executionStatus !== 'success' || !data.output) return null;

    let outputData = data.output;
    if (typeof outputData === 'string') {
      try {
        outputData = JSON.parse(outputData);
      } catch (e) {
        // Raw string
      }
    }

    let displayContent = '';
    if (typeof outputData === 'string') {
      displayContent = outputData;
    } else if (typeof outputData === 'object' && outputData !== null) {
      const innerData = outputData.output || outputData.data || outputData;
      if (typeof innerData === 'string') {
        displayContent = innerData;
      } else {
        displayContent = JSON.stringify(innerData, null, 2);
      }
    }

    if (!displayContent || displayContent === '{}') return null;

    return (
      <div className="mt-2.5 pt-2 border-t border-slate-100 w-full text-left animate-in fade-in duration-200">
        <span className="font-bold text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
          Output
        </span>
        <pre className="bg-slate-50 border border-slate-100 rounded-lg p-1.5 font-mono text-[8px] text-slate-600 max-h-20 overflow-y-auto whitespace-pre-wrap break-all custom-scrollbar leading-normal">
          {displayContent}
        </pre>
      </div>
    );
  };

  return (
    <div
      className={`relative w-52.5 bg-white border rounded-xl p-2 flex flex-col gap-1 transition-all duration-300 ${statusStyles.cardBorder}`}
      style={{
        borderLeft: `3px solid ${themeColor}`,
        borderLeftColor: themeColor,
      }}
    >
      <div className="flex items-start gap-2.5 w-full">
        {/* Node Icon Container */}
        <div
          className="relative w-8 h-8 shrink-0 rounded-lg flex items-center justify-center shadow-sm"
          style={{
            backgroundColor: iconBgColor,
            color: themeColor,
          }}
        >
          {renderNodeIcon(icon, themeColor)}

          {/* If it's a trigger node_type, show a tiny zap badge overlay in the bottom right corner */}
          {isTrigger && (
            <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-amber-500 rounded-full border border-white flex items-center justify-center shadow-sm">
              <Zap size={8} className="text-white fill-white" />
            </div>
          )}
        </div>

        {/* Node Description and Content */}
        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center justify-between gap-1 mb-0.5">
            <h4 className="text-[12px] font-bold text-slate-800 truncate" title={title}>
              {title}
            </h4>
            <div className="flex items-center gap-1 shrink-0">
              {sharesState && (
                <span
                  className="flex items-center text-[7px] text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded font-bold border border-success/30/70"
                  title="Shares state variables"
                >
                  <Share2 size={7} className="mr-0.5 text-emerald-500" /> State
                </span>
              )}
              {statusStyles.badge}
            </div>
          </div>

          {/* {description && (
            <p
              className="text-[9px] text-muted-foreground leading-tight truncate"
              title={String(description)}
            >
              {String(description)}
            </p>
          )} */}

          <div className="flex items-center gap-0 mt-0 flex-wrap">
            {model && (
              <span className="inline-block text-[12px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded px-1 py-0.2 leading-none">
                {model}
              </span>
            )}
            {/* STORY-OBS-CLEAR-001: Show Ready when node has not run (undefined or idle) */}
            {(!executionStatus || executionStatus === 'idle') && (
              <span className="text-[12px] font-mono text-slate-600">Ready</span>
            )}
          </div>
        </div>
      </div>

      {/* Render Output preview */}
      {renderOutput()}

      {/* React Flow Connection Handles */}
      {/* Left Target Handle */}
      <Handle
        type="target"
        position={Position.Left}
        id="target-left"
        className="!-left-[4px] shadow-sm cursor-pointer"
        style={handleStyle}
      />

      {/* Top Target Handle */}
      <Handle
        type="target"
        position={Position.Top}
        id="target-top"
        className="!-top-[4px] shadow-sm cursor-pointer"
        style={handleStyle}
      />

      {isConditionNode ? (
        <>
          {/* Success / True Branch */}
          <div className="absolute right-0 top-1/4 translate-x-1/2 flex items-center gap-1">
            <Handle
              type="source"
              position={Position.Right}
              id="success"
              className="cursor-pointer shadow-sm"
              style={handleStyle}
            />
            <span className="absolute right-2.5 text-[7px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 rounded px-0.5 scale-90 pointer-events-none">
              True
            </span>
          </div>
          {/* Failure / False Branch */}
          <div className="absolute right-0 bottom-1/4 translate-x-1/2 flex items-center gap-1">
            <Handle
              type="source"
              position={Position.Right}
              id="failure"
              className="cursor-pointer shadow-sm"
              style={handleStyle}
            />
            <span className="absolute right-2.5 text-[7px] font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded px-0.5 scale-90 pointer-events-none">
              False
            </span>
          </div>
        </>
      ) : (
        <>
          {/* Standard Right Source Handle */}
          <Handle
            type="source"
            position={Position.Right}
            id="source-right"
            className="!-right-[4px] shadow-sm cursor-pointer"
            style={handleStyle}
          />
          {/* Bottom Source Handle */}
          <Handle
            type="source"
            position={Position.Bottom}
            id="source-bottom"
            className="!-bottom-[4px] shadow-sm cursor-pointer"
            style={handleStyle}
          />
        </>
      )}
    </div>
  );
};

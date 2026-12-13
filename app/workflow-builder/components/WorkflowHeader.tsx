'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft, Edit2, Trash2, Plus, Building2 } from 'lucide-react';

import WorkflowToolbar from '../../components/WorkflowToolbar';

type CustomerOption = {
  id: string;
  name: string;
  domain?: string | null;
};

type WorkflowHeaderProps = {
  agentId: string;
  agentName: string;
  assetType?: 'workflow' | 'agent';
  agentVersion: number | null;
  agentDescription: string;
  isAgentEnabled: boolean;
  isDirty: boolean;
  isEditingName: boolean;
  isExecuting: boolean;
  status: string;
  canDelete: boolean;
  isSystemAdmin?: boolean;
  customersList?: CustomerOption[];
  customerId?: string | number | null;
  onCustomerIdChange?: (customerId: string) => void;
  onAgentNameChange: (name: string) => void;
  onAgentEnabledChange: (enabled: boolean) => void;
  onEditingNameChange: (isEditing: boolean) => void;
  onDirtyChange: (isDirty: boolean) => void;
  onDelete: () => void;
  onValidate: () => boolean;
  onSave: () => Promise<void>;
  onSaveAs: () => Promise<void>;
  onGet: () => Promise<void>;
  onExecute: () => Promise<void>;
  onCenter: () => void;
  onNewAgent: () => void;
  onExport?: () => void;
  hasRunStatus?: boolean;
  onClearRunStatus?: () => void;
};

export default function WorkflowHeader({
  agentId,
  agentName,
  assetType = 'workflow',
  agentVersion,
  isAgentEnabled,
  isDirty,
  isEditingName,
  isExecuting,
  status,
  canDelete,
  isSystemAdmin,
  customersList = [],
  customerId,
  onCustomerIdChange,
  agentDescription,
  onAgentNameChange,
  onAgentEnabledChange,
  onEditingNameChange,
  onDirtyChange,
  onDelete,
  onValidate,
  onSave,
  onSaveAs,
  onGet,
  onExecute,
  onCenter,
  onNewAgent,
  onExport,
  hasRunStatus = false,
  onClearRunStatus,
}: WorkflowHeaderProps) {
  const router = useRouter();
  const handleBackToStudio = () => {
    if (
      isDirty &&
      !window.confirm('You have unsaved changes. Leave builder and return to Studio?')
    ) {
      return;
    }
    router.push(assetType === 'agent' ? '/studio/agents' : '/studio/workflows');
  };

  return (
    <div className="min-h-16 border-b border-workflow-header-border bg-workflow-header-bg text-workflow-header-fg flex flex-wrap items-center gap-3 px-4 sm:px-6 py-2 justify-between shadow-xs">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleBackToStudio}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-field border border-border bg-card text-xs font-semibold text-card-foreground hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-colors cursor-pointer shrink-0"
          title="Return to Studio Control Panel"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Studio</span>
        </button>

        <div className="flex items-center gap-2">
          {isEditingName ? (
            <input
              type="text"
              aria-label="Workflow name"
              value={agentName}
              onChange={(e) => {
                onAgentNameChange(e.target.value);
                onDirtyChange(true);
              }}
              onBlur={() => onEditingNameChange(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') onEditingNameChange(false);
              }}
              autoFocus
              className="text-xl font-bold text-foreground border-b-2 border-primary focus:outline-none bg-transparent py-0.5 px-1 max-w-[250px]"
            />
          ) : (
            <button
              type="button"
              onClick={() => onEditingNameChange(true)}
              className="flex items-center gap-2 cursor-pointer group hover:bg-surface-container rounded-field py-1 px-2 transition-colors -ml-2 text-left"
              title="Click to rename workflow"
            >
              <h1 className="type-headline-small text-foreground font-normal tracking-tight">
                {agentName || 'Unnamed Workflow'}
              </h1>
              <Edit2
                size={14}
                aria-hidden="true"
                className="text-muted-foreground opacity-60 group-hover:opacity-100 transition-opacity"
              />
            </button>
          )}

          {/* New Workflow Button */}
          <button
            type="button"
            onClick={onNewAgent}
            aria-label="Create new workflow"
            title="New Workflow"
            className="flex items-center justify-center p-1.5 rounded-field border border-border bg-card hover:bg-surface-container hover:border-outline transition-colors text-card-foreground cursor-pointer shadow-2xs"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5">
          <span aria-hidden="true" className="text-outline">
            •
          </span>
          <span className="bg-primary/10 px-1.5 py-0.5 rounded text-primary font-mono text-xs font-semibold border border-primary/20">
            v{agentVersion ?? 1}
          </span>

          {isSystemAdmin && customersList.length > 0 && (
            <>
              <span aria-hidden="true" className="text-outline">
                •
              </span>
              <div className="flex items-center gap-1 bg-card border border-border rounded-field px-2 py-0.5">
                <Building2
                  size={12}
                  className="text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
                <select
                  aria-label="Target tenant for workflow"
                  value={customerId !== null && customerId !== undefined ? String(customerId) : ''}
                  onChange={(e) => {
                    onCustomerIdChange?.(e.target.value);
                    onDirtyChange(true);
                  }}
                  title="Target Tenant for Workflow"
                  className="text-xs font-medium bg-transparent text-card-foreground focus:outline-none cursor-pointer"
                >
                  <option value="">Select Tenant...</option>
                  {customersList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <span aria-hidden="true" className="text-outline">
            •
          </span>

          {isDirty ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-on-warning-container bg-warning-container px-2.5 py-0.5 rounded-full border border-warning/25 font-semibold">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-warning" />
              Unsaved changes
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-on-success-container bg-success-container px-2.5 py-0.5 rounded-full border border-success/25 font-semibold">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-success" />
              Saved
            </span>
          )}

          <span aria-hidden="true" className="text-outline">
            •
          </span>

          <label className="inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={isAgentEnabled}
              onChange={(e) => {
                onAgentEnabledChange(e.target.checked);
                onDirtyChange(true);
              }}
              className="sr-only peer"
            />
            <div className="relative w-8 h-4.5 bg-outline peer-focus-visible:ring-2 peer-focus-visible:ring-ring/50 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-card after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-card after:border-outline after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-primary" />
            <span className="ms-2 text-xs font-semibold text-card-foreground">
              {isAgentEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>

          {canDelete && (
            <>
              <span aria-hidden="true" className="text-outline">
                •
              </span>
              <button
                type="button"
                onClick={onDelete}
                aria-label="Delete workflow"
                className="flex items-center gap-1 text-destructive hover:bg-error-container transition-colors p-1.5 rounded-field border border-transparent hover:border-destructive/20 cursor-pointer"
                title="Delete Workflow"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      <WorkflowToolbar
        onValidate={onValidate}
        onSave={onSave}
        onSaveAs={onSaveAs}
        onGet={onGet}
        onExecute={onExecute}
        isExecuting={isExecuting}
        status={status}
        onCenter={onCenter}
        onExport={onExport}
        hasRunStatus={hasRunStatus}
        onClearRunStatus={onClearRunStatus}
      />
    </div>
  );
}

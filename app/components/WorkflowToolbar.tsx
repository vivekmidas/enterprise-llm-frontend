'use client';

import {
  Download,
  Save,
  SaveAll,
  CheckCircle,
  Maximize2,
  FlaskRound,
} from 'lucide-react';
import { Button, IconButton } from '@components/ui/button';

interface WorkflowToolbarProps {
  onValidate: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onGet: () => void;
  onExecute: () => void;
  onCenter: () => void;
  onExport?: () => void;
  isExecuting?: boolean;
  status?: string;
}

export default function WorkflowToolbar({
  onValidate,
  onSave,
  onSaveAs,
  onExecute,
  onCenter,
  onExport,
  isExecuting,
}: WorkflowToolbarProps) {
  return (
    <div className="flex items-center gap-1.5" role="toolbar" aria-label="Workflow actions">
      <Button variant="warning" size="sm" onClick={onValidate}>
        <CheckCircle aria-hidden="true" />
        Validate
      </Button>

      <Button
        variant="outline"
        size="sm"
        onClick={onCenter}
        title="Center/Fit graph view"
      >
        <Maximize2 aria-hidden="true" />
        Center
      </Button>

      <Button variant="outline" size="sm" onClick={onSaveAs}>
        <SaveAll aria-hidden="true" />
        Save As
      </Button>

      {onExport && (
        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          title="Export / Backup workflow as JSON"
        >
          <Download aria-hidden="true" />
          Export
        </Button>
      )}

      <IconButton
        variant="tonal"
        size="icon-sm"
        onClick={onSave}
        aria-label="Save workflow"
        title="Save workflow"
      >
        <Save aria-hidden="true" />
      </IconButton>

      <Button
        variant="default"
        size="sm"
        onClick={onExecute}
        loading={isExecuting}
        disabled={isExecuting}
      >
        {!isExecuting && <FlaskRound aria-hidden="true" />}
        {isExecuting ? 'Executing...' : 'Run'}
      </Button>
    </div>
  );
}

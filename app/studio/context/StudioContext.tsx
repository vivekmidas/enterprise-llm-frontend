'use client';

import React, { createContext, useContext } from 'react';
import type { StudioAssetSummary, StudioRunSummary } from '@/lib/types/studio';

export interface StudioToast {
  id: string;
  message: string;
  severity: 'success' | 'error' | 'info';
  actionLabel?: string;
  actionHref?: string;
}

export interface StudioContextValue {
  userId: string | null;
  userRole: string;
  userPermissions: string[];
  isSystemAdmin: boolean;
  isTenantAdmin: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExecute: boolean;
  selectedCustomerId: string | null;
  setSelectedCustomerId: (cid: string | null) => void;
  customers: Array<{ id: string; name: string; domain?: string | null }>;
  tenantName: string | null;
  tenantDomain: string | null;
  openQuickRunner: (asset: Pick<StudioAssetSummary, 'id' | 'name' | 'asset_type' | 'is_enabled' | 'is_runnable'>) => void;
  openApiDetails: (asset: Pick<StudioAssetSummary, 'id' | 'name' | 'asset_type' | 'is_enabled'>) => void;
  inspectTrace: (run: Pick<StudioRunSummary, 'trace_id' | 'workflow_id' | 'workflow_name' | 'status'>) => void;
  showToast: (toast: Omit<StudioToast, 'id'>) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({
  value,
  children,
}: {
  value: StudioContextValue;
  children: React.ReactNode;
}) {
  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudio must be used within a StudioProvider');
  }
  return ctx;
}

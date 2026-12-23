'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { slugify } from '@/lib/utils';
import type { StudioCategoryOption } from '@/lib/types/studio';

interface StudioCategorySelectProps {
  label?: string;
  value: string;
  onChange: (categoryId: string) => void;
  categories: StudioCategoryOption[];
  emptyOptionLabel?: string;
  canCreate?: boolean;
}

const slugifyGroup = (text: string) =>
  slugify(text, {
    allowHyphen: false,
    requireLeadingLetter: false,
    trimUnderscores: true,
    maxLength: 48,
  });

/**
 * Functional Category dropdown with inline "+ New" creator for Admins.
 * Used in both StudioResourceDrawer and StudioV2ToolDrawer.
 */
export default function StudioCategorySelect({
  label = 'Functional Category',
  value,
  onChange,
  categories,
  emptyOptionLabel = 'Uncategorized',
  canCreate = false,
}: StudioCategorySelectProps) {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: async () => {
      const trimmed = newLabel.trim();
      const group = slugifyGroup(trimmed);
      if (!trimmed || !group) {
        throw new Error('Enter a category name.');
      }
      return api.createCategory({
        label: trimmed,
        group,
        icon: 'Folder',
        color: '#6366f1',
      });
    },
    onSuccess: (created: { id: string }) => {
      queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      if (created?.id) {
        onChange(created.id);
      }
      setNewLabel('');
      setErrMsg(null);
      setCreating(false);
    },
    onError: (err: any) => {
      setErrMsg(err?.message || 'Failed to create category');
    },
  });

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-foreground">{label}</label>
        {canCreate && !creating && (
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setErrMsg(null);
            }}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>New</span>
          </button>
        )}
      </div>

      {creating ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (newLabel.trim() && !createMutation.isPending) {
                    createMutation.mutate();
                  }
                } else if (e.key === 'Escape') {
                  setCreating(false);
                  setErrMsg(null);
                }
              }}
              placeholder="e.g. Customer Support"
              autoFocus
              className="flex-1 min-w-0 rounded-field border border-primary/50 bg-background px-2.5 py-1.5 text-xs text-foreground outline-none"
            />
            <button
              type="button"
              disabled={!newLabel.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
              aria-label="Save category"
              className="inline-flex h-9 w-9 items-center justify-center rounded-field bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
            >
              {createMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setErrMsg(null);
              }}
              aria-label="Cancel new category"
              className="inline-flex h-9 w-9 items-center justify-center rounded-field border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {errMsg && <p className="text-xs text-destructive">{errMsg}</p>}
        </div>
      ) : (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
        >
          <option value="">{emptyOptionLabel}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

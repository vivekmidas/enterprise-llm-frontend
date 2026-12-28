'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Database, Loader2, Lock, Plus, Trash2, X } from 'lucide-react';
import { api, formatApiError } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { slugify as baseSlugify, toTitleCase } from '@/lib/utils';
import type {
  StudioBaseToolSummary,
  StudioCategoryOption,
  TenantResourceMode,
} from '@/lib/types/studio';
import StudioCategorySelect from './StudioCategorySelect';
import { useModalFocus } from './useModalFocus';

interface StudioResourceDrawerProps {
  open: boolean;
  onClose: () => void;
  resourceId?: string | null;
  initialBaseNodeName?: string | null;
  initialResourceMode?: TenantResourceMode;
  baseTools: StudioBaseToolSummary[];
  categories: StudioCategoryOption[];
  customerId?: string | null;
  zIndexClass?: string;
  backdropClassName?: string;
}

const slugify = (text: string) =>
  baseSlugify(text, { allowHyphen: false, requireLeadingLetter: false, trimUnderscores: true });

export function ContractFieldBadges({
  title,
  schema,
}: {
  title: string;
  schema?: Record<string, any> | null;
}) {
  const entries: Array<{ name: string; type: string; required: boolean; description?: string }> = [];
  if (schema?.properties && typeof schema.properties === 'object') {
    const requiredSet = new Set<string>(Array.isArray(schema.required) ? schema.required : []);
    Object.entries(schema.properties as Record<string, any>).forEach(([fieldName, def]) => {
      entries.push({
        name: fieldName,
        type: def?.type || 'any',
        required: requiredSet.has(fieldName),
        description: def?.description,
      });
    });
  } else if (Array.isArray(schema?.rules)) {
    (schema.rules as Array<Record<string, any>>).forEach((rule) => {
      if (rule && typeof rule.field_name === 'string') {
        entries.push({
          name: rule.field_name,
          type: rule.field_type || 'any',
          required: Boolean(rule.required),
          description: rule.description,
        });
      }
    });
  }

  return (
    <div className="rounded-field border border-border bg-muted/20 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-foreground">{title}</span>
        <span className="inline-flex items-center gap-1 text-warning font-medium">
          <Lock className="h-3 w-3" /> Sacrosanct · Manifest Locked
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">No fields declared in manifest.</p>
      ) : (
        <div className="divide-y divide-border rounded border border-border bg-card overflow-hidden">
          {entries.map((item) => (
            <div key={item.name} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-foreground">{item.name}</span>
                <span className="ml-1.5 font-mono text-muted-foreground">({item.type})</span>
                {item.description && (
                  <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                )}
              </div>
              <span
                className={
                  item.required
                    ? 'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium border border-destructive/40 text-destructive'
                    : 'shrink-0 rounded px-1.5 py-0.5 text-xs bg-muted text-muted-foreground'
                }
              >
                {item.required ? 'Required *' : 'Optional'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function StudioResourceDrawer({
  open,
  onClose,
  resourceId,
  initialBaseNodeName,
  initialResourceMode = 'BASE_ONLY',
  baseTools,
  categories,
  customerId,
  zIndexClass = 'z-50',
  backdropClassName = 'bg-scrim backdrop-blur-[1px]',
}: StudioResourceDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const queryClient = useQueryClient();
  const isEdit = Boolean(resourceId);

  const [nodeCategoryFilter, setNodeCategoryFilter] = useState('all');
  const [baseNodeName, setBaseNodeName] = useState(initialBaseNodeName || baseTools[0]?.name || '');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categoryEdited, setCategoryEdited] = useState(false);
  const [resourceMode, setResourceMode] = useState<TenantResourceMode>('BASE_ONLY');
  const [sysProps, setSysProps] = useState<
    Array<{ key: string; value: string; label?: string; description?: string; isSecret?: boolean; isFromManifest?: boolean }>
  >([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Hydration guards prevent background TanStack Query refetches (e.g. window focus
  // while copying DB credentials) from wiping in-progress form edits.
  const initializedCreateRef = useRef(false);
  const hydratedCreateBaseRef = useRef<string | null>(null);
  const hydratedEditKeyRef = useRef<string | null>(null);

  const detailQuery = useQuery({
    ...studioQueries.resourceDetail(open ? resourceId : null, customerId),
  });

  const blueprintQuery = useQuery({
    ...studioQueries.baseToolBlueprint(open ? baseNodeName : null, customerId),
  });

  const filteredBaseTools = useMemo(() => {
    if (isEdit || !nodeCategoryFilter || nodeCategoryFilter === 'all') {
      return baseTools;
    }
    return baseTools.filter((b) => (b.category || '') === nodeCategoryFilter);
  }, [isEdit, nodeCategoryFilter, baseTools]);

  const matchBaseCategoryId = (baseNode?: StudioBaseToolSummary) => {
    const raw = (baseNode?.category || '').trim();
    if (!raw) return '';
    if (categories.some((c) => c.id === raw)) return raw;
    const lower = raw.toLowerCase();
    return (
      categories.find(
        (c) => (c.group || '').trim().toLowerCase() === lower || c.label.trim().toLowerCase() === lower,
      )?.id || ''
    );
  };

  const handleNodeCategoryChange = (nextCategory: string) => {
    setNodeCategoryFilter(nextCategory);
    if (isEdit) return;
    const nextFiltered =
      nextCategory === 'all'
        ? baseTools
        : baseTools.filter((b) => (b.category || '') === nextCategory);
    if (!nextFiltered.some((b) => b.name === baseNodeName)) {
      const nextBase = nextFiltered[0];
      setBaseNodeName(nextBase?.name || '');
      if (!categoryEdited) {
        setCategoryId(matchBaseCategoryId(nextBase));
      }
    }
  };

  useEffect(() => {
    if (!open) {
      initializedCreateRef.current = false;
      hydratedCreateBaseRef.current = null;
      hydratedEditKeyRef.current = null;
      return;
    }
    setErrorMsg(null);
    if (!isEdit && !initializedCreateRef.current) {
      initializedCreateRef.current = true;
      const initialBase = initialBaseNodeName
        ? baseTools.find((b) => b.name === initialBaseNodeName)
        : baseTools[0];
      setNodeCategoryFilter(initialBase?.category || 'all');
      setBaseNodeName(initialBase?.name || '');
      setName('');
      setSlug('');
      setSlugEdited(false);
      setDescription('');
      setCategoryEdited(false);
      setCategoryId(matchBaseCategoryId(initialBase));
      setResourceMode(initialResourceMode);
      setSysProps([]);
    }
  }, [open, isEdit, initialBaseNodeName, initialResourceMode, baseTools, categories]);

  // Sync system_properties once per selected Platform Base Node (create mode).
  useEffect(() => {
    if (!open || isEdit) return;
    if (!baseNodeName) {
      hydratedCreateBaseRef.current = null;
      setSysProps([]);
      return;
    }
    const bp = blueprintQuery.data;
    if (!bp || bp.base_node_name !== baseNodeName) return;
    if (hydratedCreateBaseRef.current === baseNodeName) return;
    hydratedCreateBaseRef.current = baseNodeName;
    const props = (bp.properties || [])
      .filter((p) => p.scope === 'system')
      .map((p) => {
      const rawVal = p.value !== undefined && p.value !== null && p.value !== '' ? p.value : p.default;
      return {
        key: p.key,
        value: rawVal == null ? '' : typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal),
        label: p.label,
        description: p.description,
        isSecret: Boolean(p.is_secret || /pass|secret|token|key/i.test(p.key)),
        isFromManifest: true,
      };
    });
    setSysProps(props);
  }, [open, isEdit, baseNodeName, blueprintQuery.data]);

  useEffect(() => {
    if (!open || !isEdit || !detailQuery.data) return;
    const d = detailQuery.data;
    const bpLoaded = blueprintQuery.data?.base_node_name === d.base_node_name;
    const editKey = `${d.id}:${bpLoaded ? 'bp' : 'no-bp'}`;
    if (hydratedEditKeyRef.current === editKey) return;
    const isInitialForResource = !hydratedEditKeyRef.current?.startsWith(`${d.id}:`);
    hydratedEditKeyRef.current = editKey;

    if (isInitialForResource) {
      setBaseNodeName(d.base_node_name);
      setName(d.name);
      setSlug(d.slug);
      setSlugEdited(true);
      setDescription(d.description || '');
      setCategoryId(d.category_id || '');
      setResourceMode(d.resource_mode);
    }

    const bpProps = bpLoaded
      ? (blueprintQuery.data!.properties || []).filter((p) => p.scope === 'system')
      : [];
    const bpMap = new Map(bpProps.map((p) => [p.key, p]));
    const saved = d.system_properties || {};

    setSysProps((prev) => {
      // Preserve any values the user already edited before blueprint arrived.
      const prevMap = isInitialForResource ? new Map<string, string>() : new Map(prev.map((p) => [p.key, p.value]));
      const seen = new Set<string>();
      const merged: Array<{
        key: string;
        value: string;
        label?: string;
        description?: string;
        isSecret?: boolean;
        isFromManifest?: boolean;
      }> = [];

      // First include all manifest-defined properties (non-deletable)
      for (const p of bpProps) {
        seen.add(p.key);
        const rawVal = p.key in saved ? saved[p.key] : p.default;
        const serverVal = rawVal == null ? '' : typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal);
        merged.push({
          key: p.key,
          value: prevMap.has(p.key) ? prevMap.get(p.key)! : serverVal,
          label: p.label,
          description: p.description,
          isSecret: Boolean(p.is_secret || /pass|secret|token|key/i.test(p.key)),
          isFromManifest: true,
        });
      }
      // Then include any extra custom properties saved on the resource (deletable once blueprint loaded)
      for (const [key, val] of Object.entries(saved)) {
        if (seen.has(key)) continue;
        const serverVal = val == null ? '' : String(val);
        merged.push({
          key,
          value: prevMap.has(key) ? prevMap.get(key)! : serverVal,
          label: bpMap.get(key)?.label,
          isSecret: /pass|secret|token|key/i.test(key),
          isFromManifest: !bpLoaded,
        });
      }
      return merged;
    });
  }, [open, isEdit, detailQuery.data, blueprintQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const sysDict: Record<string, any> = {};
      sysProps.forEach((p) => {
        const k = p.key.trim();
        if (k) sysDict[k] = p.value;
      });
      if (isEdit && resourceId) {
        return api.updateStudioResource(
          resourceId,
          {
            name: name.trim(),
            description: description.trim() || null,
            category_id: categoryId || null,
            resource_mode: resourceMode,
            system_properties: sysDict,
          },
          customerId ?? undefined,
        );
      }
      return api.createStudioResource({
        base_node_name: baseNodeName,
        name: name.trim(),
        slug: (slug || slugify(name)).trim(),
        description: description.trim() || null,
        category_id: categoryId || null,
        resource_mode: resourceMode,
        system_properties: sysDict,
        customer_id: customerId ?? undefined,
      });
    },
    onMutate: () => {
      setErrorMsg(null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'resources'] });
      onClose();
    },
    onError: (err: unknown) => {
      setErrorMsg(formatApiError(err, 'Failed to save Node Config'));
    },
  });

  if (!open) return null;

  const selectedBaseTool = baseTools.find((b) => b.name === baseNodeName);
  const manifestIn = detailQuery.data?.manifest_input_contract ?? selectedBaseTool?.input_contract ?? null;
  const manifestOut =
    detailQuery.data?.manifest_output_contract ??
    blueprintQuery.data?.output_contract ??
    selectedBaseTool?.output_contract ??
    null;

  return (
    <div
      ref={dialogRef}
      className={`fixed inset-0 ${zIndexClass} flex justify-end ${backdropClassName}`}
      role="dialog"
      aria-modal="true"
      aria-label="Resource details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-field bg-primary/10 text-primary">
              <Database className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {isEdit ? 'Edit Tier-1 Config' : 'Create Tier-1 Config'}
              </h2>
              <p className="text-xs text-muted-foreground">
                Tenant Admin owns locked <code className="font-mono">system_properties</code> — child Tools inherit live.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-field p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* 1. Node Category Filter & Platform Base Node Picker */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-foreground">1. Platform Base Node</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="resource-node-category"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Node Category
                </label>
                <select
                  id="resource-node-category"
                  value={isEdit ? selectedBaseTool?.category || 'all' : nodeCategoryFilter}
                  disabled={isEdit}
                  onChange={(e) => handleNodeCategoryChange(e.target.value)}
                  className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-60"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="resource-base-node"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Platform Base Node
                </label>
                <select
                  id="resource-base-node"
                  value={baseNodeName}
                  disabled={isEdit}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setBaseNodeName(nextName);
                    if (!isEdit && !categoryEdited) {
                      setCategoryId(matchBaseCategoryId(baseTools.find((b) => b.name === nextName)));
                    }
                  }}
                  className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-60"
                >
                  {filteredBaseTools.length === 0 ? (
                    <option value="" disabled>
                      No base nodes in this category
                    </option>
                  ) : (
                    filteredBaseTools.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.label || b.name} ({b.name})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* 2. Identity & Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Resource Name *</label>
              <input
                value={name}
                onChange={(e) => {
                  const formatted = toTitleCase(e.target.value);
                  setName(formatted);
                  if (!slugEdited) setSlug(slugify(formatted));
                }}
                onBlur={() => setName((prev) => toTitleCase(prev))}
                placeholder="e.g. Customer Tickets DB"
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Slug *</label>
              <input
                value={slug}
                disabled={isEdit}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(slugify(e.target.value));
                }}
                placeholder="customer_tickets_db"
                className="w-full rounded-field border border-border bg-background px-3 py-2 font-mono text-xs text-foreground disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StudioCategorySelect
              value={categoryId}
              onChange={(val) => {
                setCategoryEdited(true);
                setCategoryId(val);
              }}
              categories={categories}
              emptyOptionLabel="Uncategorized"
              canCreate={true}
            />
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Resource Mode</label>
              <select
                value={resourceMode}
                onChange={(e) => setResourceMode(e.target.value as TenantResourceMode)}
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="BASE_ONLY">Base Only (Extendable Parent)</option>
                <option value="RUNNABLE">Runnable Tool (Usable in DAGs &amp; Agents)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Connection details & operational purpose..."
              className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          {/* 3. Locked system_properties */}
          <div className="rounded-field border border-border bg-muted/20 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                2. Locked <code className="font-mono">system_properties</code> (Tenant Admin Only)
              </span>
              <button
                type="button"
                onClick={() => setSysProps([...sysProps, { key: '', value: '' }])}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium hover:bg-muted"
              >
                <Plus className="h-3 w-3" /> Add Property
              </button>
            </div>
            <div className="space-y-2">
              {!isEdit && blueprintQuery.isFetching ? (
                <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Loading Base Node properties...</span>
                </div>
              ) : sysProps.length === 0 ? (
                <p className="text-xs text-muted-foreground py-1">
                  No properties defined on this Base Node. Click <strong>Add Property</strong> to add custom config if needed.
                </p>
              ) : (
                sysProps.map((row, idx) => {
                  const isSecret = row.isSecret ?? /pass|secret|token|key/i.test(row.key);
                  return (
                    <div key={`${row.key}-${idx}`} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <input
                          value={row.key}
                          readOnly={Boolean(row.isFromManifest)}
                          onChange={(e) => {
                            if (row.isFromManifest) return;
                            const next = [...sysProps];
                            next[idx] = { ...next[idx], key: e.target.value };
                            setSysProps(next);
                          }}
                          placeholder="property_key"
                          title={
                            row.isFromManifest
                              ? `${row.label || row.key} (defined by Base Node — cannot be renamed or deleted)`
                              : row.label || row.key
                          }
                          className={`w-40 rounded-md border border-border px-2.5 py-1.5 font-mono text-xs ${
                            row.isFromManifest
                              ? 'bg-muted/50 text-muted-foreground cursor-not-allowed'
                              : 'bg-card text-foreground'
                          }`}
                        />
                        <input
                          type={isSecret ? 'password' : 'text'}
                          value={row.value}
                          onChange={(e) => {
                            const next = [...sysProps];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setSysProps(next);
                          }}
                          placeholder={isSecret ? '••••••••' : row.label || 'value'}
                          className="flex-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                        />
                        {row.isFromManifest ? (
                          <span
                            title="Required by Base Node manifest (cannot delete)"
                            className="inline-flex items-center justify-center rounded p-1.5 text-muted-foreground/70"
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSysProps(sysProps.filter((_, i) => i !== idx))}
                            aria-label={`Remove ${row.key || 'property'}`}
                            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {row.description && (
                        <p className="pl-42 text-[11px] leading-snug text-muted-foreground">
                          {row.description}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Secret keys (password, token, api_key) are automatically masked for Designers and inherited live by Tier-2 Tools.
            </p>
          </div>

          {/* 4. Sacrosanct Read-Only Manifest Contracts */}
          <div className="grid grid-cols-1 gap-3">
            <ContractFieldBadges title="input_contract" schema={manifestIn} />
            <ContractFieldBadges title="output_contract" schema={manifestOut} />
          </div>
        </div>

        {/* Footer */}
        {errorMsg && (
          <div
            role="alert"
            className="mx-5 mt-3 flex items-start gap-2 rounded-field border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="break-words">{errorMsg}</span>
          </div>
        )}
        <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4 mt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-field border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!name.trim() || !baseNodeName || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-field bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? 'Save Config' : 'Create Config'}
          </button>
        </div>
      </div>
    </div>
  );
}

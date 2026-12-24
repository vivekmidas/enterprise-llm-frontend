'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  FlaskConical,
  Loader2,
  Lock,
  Save,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import { api, formatApiError } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { slugify, toTitleCase } from '@/lib/utils';
import type {
  StudioBaseToolSummary,
  StudioCategoryOption,
  ToolParameterBinding,
  ToolPropertyField,
} from '@/lib/types/studio';
import type { ToolTestTarget } from './StudioToolTestDrawer';
import { useModalFocus } from './useModalFocus';

interface StudioToolConfigDrawerProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialBaseNodeName?: string | null;
  editToolId?: string | null;
  eligibleBaseTools: StudioBaseToolSummary[];
  fallbackCategories: StudioCategoryOption[];
  selectedCustomerId?: string | null;
  isSystemAdmin: boolean;
  isTenantAdmin: boolean;
  onClose: () => void;
  onSaved: () => void;
  onOpenTestDraft: (target: ToolTestTarget) => void;
}

const slugifyToolName = (raw: string): string =>
  slugify(raw, { allowHyphen: false, trimUnderscores: true, fallbackPrefix: 't_' });

export default function StudioToolConfigDrawer({
  isOpen,
  mode,
  initialBaseNodeName,
  editToolId,
  eligibleBaseTools,
  fallbackCategories,
  selectedCustomerId,
  isSystemAdmin,
  isTenantAdmin,
  onClose,
  onSaved,
  onOpenTestDraft,
}: StudioToolConfigDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(isOpen, onClose);
  const queryClient = useQueryClient();

  const [baseNodeName, setBaseNodeName] = useState<string>(initialBaseNodeName || '');
  const [name, setName] = useState('');
  const [toolSlug, setToolSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('all');
  const [scope, setScope] = useState<'tenant' | 'system'>('tenant');
  const [isMcpExposed, setIsMcpExposed] = useState(false);
  const [propValues, setPropValues] = useState<Record<string, any>>({});
  const [bindings, setBindings] = useState<ToolParameterBinding[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const creatableBaseTools = useMemo(
    () => eligibleBaseTools.filter((t) => t.node_type !== 'TRIGGER' && t.can_create_tool !== false),
    [eligibleBaseTools],
  );

  // In create mode, the Category dropdown also filters the Source Base Tool list
  const filteredBaseTools = useMemo(() => {
    if (mode !== 'create' || !category || category === 'all') {
      return creatableBaseTools;
    }
    return creatableBaseTools.filter((t) => (t.category || '') === category);
  }, [mode, category, creatableBaseTools]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (mode === 'create') {
      const initialBase = initialBaseNodeName
        ? creatableBaseTools.find((t) => t.name === initialBaseNodeName)
        : undefined;
      const firstBase = initialBaseNodeName || creatableBaseTools[0]?.name || '';
      setCategory(initialBase?.category || 'all');
      setBaseNodeName(firstBase);
      setName('');
      setToolSlug('');
      setSlugTouched(false);
      setDescription('');
      setScope(isSystemAdmin && (!selectedCustomerId || selectedCustomerId === 'all') ? 'system' : 'tenant');
      setIsMcpExposed(false);
    }
  }, [isOpen, mode, initialBaseNodeName, creatableBaseTools, isSystemAdmin, selectedCustomerId]);

  const blueprintQuery = useQuery({
    ...studioQueries.baseToolBlueprint(
      isOpen && mode === 'create' && baseNodeName ? baseNodeName : null,
      selectedCustomerId,
    ),
  });

  const detailQuery = useQuery({
    ...studioQueries.configuredToolDetail(
      isOpen && mode === 'edit' && editToolId ? editToolId : null,
      selectedCustomerId,
    ),
  });

  // Hydrate create mode defaults when Base Tool blueprint loads
  useEffect(() => {
    if (mode !== 'create' || !blueprintQuery.data) return;
    const bp = blueprintQuery.data;
    const nextProps: Record<string, any> = {};
    bp.properties.forEach((p) => {
      nextProps[p.key] = p.value ?? p.default ?? '';
    });
    setPropValues(nextProps);
    setBindings(bp.parameter_bindings.map((b) => ({ ...b })));
    if (!name.trim()) {
      const suggestedName = `${bp.base_node_label} Tool`;
      setName(suggestedName);
      if (!slugTouched) {
        setToolSlug(slugifyToolName(suggestedName));
      }
    }
    if (!description.trim() && bp.base_description) {
      setDescription(bp.base_description);
    }
  }, [mode, blueprintQuery.data]);

  // Hydrate edit mode fields when Configured Tool detail loads
  useEffect(() => {
    if (mode !== 'edit' || !detailQuery.data) return;
    const det = detailQuery.data;
    setBaseNodeName(det.tool.parent_base_tool);
    setName(det.tool.name);
    setToolSlug(det.tool.slug);
    setSlugTouched(true);
    setDescription(det.tool.description);
    setCategory(det.tool.category || 'tools');
    setScope(det.tool.scope || 'tenant');
    setIsMcpExposed(Boolean(det.tool.is_mcp_exposed));
    const nextProps: Record<string, any> = {};
    det.properties.forEach((p) => {
      nextProps[p.key] = p.value ?? p.default ?? '';
    });
    setPropValues(nextProps);
    setBindings(det.parameter_bindings.map((b) => ({ ...b })));
  }, [mode, detailQuery.data]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeProperties: ToolPropertyField[] =
    mode === 'edit'
      ? detailQuery.data?.properties ?? []
      : blueprintQuery.data?.properties ?? [];

  // Manifest-required input_contract fields cannot be dropped or downgraded to optional (create & edit)
  const manifestRequiredFields = useMemo(() => {
    const req = new Set<string>();
    const baseTool = eligibleBaseTools.find((t) => t.name === baseNodeName);
    const contract = baseTool?.input_contract;
    if (contract && typeof contract === 'object') {
      if (Array.isArray(contract.required)) {
        contract.required.forEach((f: any) => {
          if (typeof f === 'string' && f) req.add(f);
        });
      }
      if (Array.isArray(contract.rules)) {
        contract.rules.forEach((r: any) => {
          if (r && r.required === true) {
            const fname = String(r.field_name || r.field || r.name || '').trim();
            if (fname) req.add(fname);
          }
        });
      }
    }
    return req;
  }, [eligibleBaseTools, baseNodeName]);

  const categories: StudioCategoryOption[] = useMemo(() => {
    const src =
      (mode === 'edit' ? detailQuery.data?.categories : blueprintQuery.data?.categories) ??
      fallbackCategories;
    return src && src.length > 0
      ? src
      : [{ id: 'tools', label: 'Tools & Integrations' }];
  }, [mode, detailQuery.data, blueprintQuery.data, fallbackCategories]);

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    if (mode !== 'create') return;
    const nextFiltered =
      nextCategory === 'all'
        ? creatableBaseTools
        : creatableBaseTools.filter((t) => (t.category || '') === nextCategory);
    if (!nextFiltered.some((t) => t.name === baseNodeName)) {
      const nextBase = nextFiltered[0]?.name || '';
      setBaseNodeName(nextBase);
      setName('');
      setDescription('');
      if (!slugTouched) setToolSlug('');
      if (!nextBase) {
        setPropValues({});
        setBindings([]);
      }
    }
  };

  const canEdit = mode === 'create' ? true : Boolean(detailQuery.data?.tool.can_edit);
  const canTest =
    mode === 'create'
      ? Boolean(blueprintQuery.data?.can_test)
      : Boolean(detailQuery.data?.tool.can_test);
  const canExposeMcp = isSystemAdmin || isTenantAdmin;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      const trimmedDesc = description.trim();
      const trimmedSlug = slugifyToolName(toolSlug);
      if (!baseNodeName) throw new Error('Select a Base Tool first.');
      if (!trimmedName) throw new Error('Tool Name is required.');
      if (trimmedSlug.length < 2) throw new Error('Valid Tool Slug (at least 2 characters) is required.');
      if (!trimmedDesc) throw new Error('Tool Purpose Description is required for LLM tool selection.');

      const cleanProps: Record<string, any> = {};
      activeProperties.forEach((p) => {
        if (p.is_editable && propValues[p.key] !== undefined) {
          cleanProps[p.key] = propValues[p.key];
        }
      });

      if (mode === 'create') {
        const selectedBaseTool = creatableBaseTools.find((t) => t.name === baseNodeName);
        const resolvedCategory =
          category && category !== 'all'
            ? category
            : selectedBaseTool?.category ||
              blueprintQuery.data?.default_category ||
              categories[0]?.id ||
              'tools';

        return api.createConfiguredTool({
          base_node_name: baseNodeName,
          name: trimmedName,
          tool_slug: trimmedSlug,
          description: trimmedDesc,
          category: resolvedCategory,
          scope,
          ...(scope === 'tenant' && selectedCustomerId && selectedCustomerId !== 'all'
            ? { customer_id: selectedCustomerId }
            : {}),
          properties: cleanProps,
          parameter_bindings: bindings,
          is_mcp_exposed: canExposeMcp ? isMcpExposed : false,
        });
      }

      if (!editToolId) throw new Error('Missing Tool ID for update.');
      return api.updateConfiguredTool(editToolId, {
        name: trimmedName,
        description: trimmedDesc,
        category,
        properties: cleanProps,
        parameter_bindings: bindings,
        ...(canExposeMcp ? { is_mcp_exposed: isMcpExposed } : {}),
        ...(selectedCustomerId && selectedCustomerId !== 'all'
          ? { customer_id: selectedCustomerId }
          : {}),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: studioQueries.all() });
      onSaved();
      onClose();
    },
    onMutate: () => {
      setFormError(null);
    },
    onError: (err: unknown) => {
      setFormError(formatApiError(err, 'Failed to save Configured Tool.'));
    },
  });

  if (!isOpen) return null;

  const isLoadingMeta =
    (mode === 'create' && blueprintQuery.isPending && Boolean(baseNodeName)) ||
    (mode === 'edit' && detailQuery.isPending);

  const buildDraftSampleInput = (): Record<string, any> => {
    const sample: Record<string, any> = {};
    bindings
      .filter((b) => b.mode === 'dynamic')
      .forEach((b) => {
        if (b.default_value !== undefined && b.default_value !== null && b.default_value !== '') {
          sample[b.field_name] = b.default_value;
        } else if (b.allowed_values && b.allowed_values.length > 0) {
          sample[b.field_name] = b.allowed_values[0];
        } else if (b.field_type === 'integer' || b.field_type === 'number') {
          sample[b.field_name] = 1;
        } else if (b.field_type === 'boolean') {
          sample[b.field_name] = false;
        } else if (b.field_type === 'array') {
          sample[b.field_name] = [];
        } else if (b.field_type === 'object' || b.field_type === 'json') {
          sample[b.field_name] = {};
        } else {
          sample[b.field_name] = `sample_${b.field_name}`;
        }
      });
    return sample;
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'create' ? 'Create Single-Purpose Tool' : `Configure Tool ${name}`}
    >
      <div className="fixed inset-0 bg-scrim backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 w-full md:w-1/2 bg-card text-card-foreground h-full shadow-2xl flex flex-col border-l border-border">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-card bg-primary/10 text-primary shrink-0">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-foreground truncate">
                {mode === 'create'
                  ? 'Create Single-Purpose Tool'
                  : canEdit
                    ? `Edit Tool — ${name}`
                    : `View Tool — ${name}`}
              </h2>
              <p className="text-xs text-muted-foreground truncate">
                Configure purpose, category, properties, and locked vs. dynamic inputs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close configure tool drawer"
            className="p-1.5 rounded-field text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {/* Section 1: Base Node, Identity, Category & Purpose */}
          <section className="space-y-4 rounded-card border border-border p-4 bg-secondary/30">
            <div className="font-bold uppercase tracking-wider text-muted-foreground">
              1. Base Node &amp; Tool Purpose
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="tool-category" className="block font-semibold text-foreground mb-1">
                  Category
                </label>
                <select
                  id="tool-category"
                  disabled={!canEdit}
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary disabled:opacity-60"
                >
                  {mode === 'create' && <option value="all">All Categories</option>}
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tool-base-node" className="block font-semibold text-foreground mb-1">
                  Source Base Tool
                </label>
                {mode === 'create' ? (
                  <select
                    id="tool-base-node"
                    value={baseNodeName}
                    onChange={(e) => {
                      setBaseNodeName(e.target.value);
                      setName('');
                      setDescription('');
                      if (!slugTouched) setToolSlug('');
                    }}
                    className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary"
                  >
                    <option value="" disabled>
                      {filteredBaseTools.length === 0
                        ? 'No entitled Base Tools in this category'
                        : 'Select an entitled Base Tool...'}
                    </option>
                    {filteredBaseTools.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.label} ({t.name})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="tool-base-node"
                    type="text"
                    readOnly
                    value={detailQuery.data?.tool.parent_base_label || baseNodeName}
                    className="w-full px-3 py-2 rounded-card border border-border bg-secondary text-muted-foreground font-mono"
                  />
                )}
              </div>
            </div>

            {isSystemAdmin && mode === 'create' && (
              <div>
                <label htmlFor="tool-scope" className="block font-semibold text-foreground mb-1">
                  Publishing Scope (System Admin)
                </label>
                <select
                  id="tool-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as 'tenant' | 'system')}
                  className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary"
                >
                  <option
                    value="tenant"
                    disabled={!selectedCustomerId || selectedCustomerId === 'all'}
                  >
                    Tenant-Scoped Tool (Active Workspace Tenant)
                  </option>
                  <option value="system">
                    System-Wide Global Tool (Assigned per Tenant in Admin)
                  </option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="tool-display-name" className="block font-semibold text-foreground mb-1">
                  Tool Name
                </label>
                <input
                  id="tool-display-name"
                  type="text"
                  disabled={!canEdit}
                  value={name}
                  onChange={(e) => {
                    const v = toTitleCase(e.target.value);
                    setName(v);
                    if (mode === 'create' && !slugTouched) {
                      setToolSlug(slugifyToolName(v));
                    }
                  }}
                  onBlur={() => setName((prev) => toTitleCase(prev))}
                  placeholder="e.g. Get Customer Tickets"
                  className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="tool-slug" className="block font-semibold text-foreground mb-1">
                  Tool Slug (LLM &amp; MCP Name)
                </label>
                <input
                  id="tool-slug"
                  type="text"
                  disabled={mode === 'edit'}
                  value={toolSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setToolSlug(e.target.value);
                  }}
                  placeholder="e.g. get_customer_tickets"
                  className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground font-mono outline-none focus:border-primary disabled:bg-secondary disabled:text-muted-foreground"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tool-purpose" className="block font-semibold text-foreground mb-1">
                Purpose Description (Used by Agents &amp; MCP Clients)
              </label>
              <textarea
                id="tool-purpose"
                rows={3}
                disabled={!canEdit}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what this tool does and when an Agent should invoke it..."
                className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary resize-y disabled:opacity-60"
              />
            </div>

            {canExposeMcp && canEdit && (
              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                <div>
                  <div className="font-semibold text-foreground">Expose to Anthropic MCP Registry</div>
                  <div className="text-muted-foreground">
                    Allow authorized MCP clients to discover and invoke this tool via POST /api/mcp.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isMcpExposed}
                  onChange={(e) => setIsMcpExposed(e.target.checked)}
                  className="h-4 w-4 accent-primary cursor-pointer"
                />
              </label>
            )}
          </section>

          {isLoadingMeta ? (
            <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Loading Base Tool properties and contract...</span>
            </div>
          ) : (
            <>
              {/* Section 2: Node Properties */}
              <section className="space-y-3 rounded-card border border-border p-4">
                <div className="font-bold uppercase tracking-wider text-muted-foreground">
                  2. Node Configuration Properties
                </div>

                {activeProperties.length === 0 ? (
                  <p className="text-muted-foreground">
                    This Base Tool has no static configuration properties.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {activeProperties.map((prop) => {
                      const fieldId = `tool-prop-${prop.key}`;
                      const lockedSecret = prop.is_secret && !prop.is_editable;
                      return (
                        <div
                          key={prop.key}
                          className={prop.type === 'textarea' ? 'sm:col-span-2' : ''}
                        >
                          <label
                            htmlFor={fieldId}
                            className="flex items-center justify-between gap-1 font-semibold text-foreground mb-1"
                          >
                            <span>{prop.label}</span>
                            {lockedSecret && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                <Lock className="h-3 w-3" />
                                Tenant Locked
                              </span>
                            )}
                          </label>

                          {lockedSecret ? (
                            <input
                              id={fieldId}
                              type="text"
                              readOnly
                              value="Inherited from Tenant Base Tool (••••••••)"
                              className="w-full px-3 py-2 rounded-card border border-border bg-secondary text-muted-foreground"
                            />
                          ) : prop.options && prop.options.length > 0 && !prop.multiple ? (
                            <select
                              id={fieldId}
                              disabled={!canEdit || !prop.is_editable}
                              value={String(propValues[prop.key] ?? '')}
                              onChange={(e) =>
                                setPropValues((prev) => ({ ...prev, [prop.key]: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary"
                            >
                              {prop.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : prop.type === 'boolean' ? (
                            <label className="inline-flex items-center gap-2 py-1.5 cursor-pointer">
                              <input
                                id={fieldId}
                                type="checkbox"
                                disabled={!canEdit || !prop.is_editable}
                                checked={Boolean(propValues[prop.key])}
                                onChange={(e) =>
                                  setPropValues((prev) => ({
                                    ...prev,
                                    [prop.key]: e.target.checked,
                                  }))
                                }
                                className="h-4 w-4 accent-primary"
                              />
                              <span className="text-foreground">Enabled</span>
                            </label>
                          ) : prop.type === 'textarea' ? (
                            <textarea
                              id={fieldId}
                              rows={3}
                              disabled={!canEdit || !prop.is_editable}
                              value={String(propValues[prop.key] ?? '')}
                              onChange={(e) =>
                                setPropValues((prev) => ({ ...prev, [prop.key]: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary resize-y"
                            />
                          ) : (
                            <input
                              id={fieldId}
                              type={prop.is_secret ? 'password' : prop.type === 'number' ? 'number' : 'text'}
                              disabled={!canEdit || !prop.is_editable}
                              value={String(propValues[prop.key] ?? '')}
                              onChange={(e) =>
                                setPropValues((prev) => ({
                                  ...prev,
                                  [prop.key]:
                                    prop.type === 'number' && e.target.value !== ''
                                      ? Number(e.target.value)
                                      : e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-card border border-border bg-card text-foreground outline-none focus:border-primary"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 3: Input Parameter Bindings (Locked vs Dynamic) */}
              <section className="space-y-3 rounded-card border border-border p-4">
                <div>
                  <div className="font-bold uppercase tracking-wider text-muted-foreground">
                    3. Input Parameter Bindings
                  </div>
                  <p className="text-muted-foreground mt-0.5">
                    Lock static parameters (hidden from Agents/MCP) and expose only safe dynamic inputs.
                  </p>
                </div>

                {bindings.length === 0 ? (
                  <p className="text-muted-foreground">
                    This Base Tool defines an open or empty input contract.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {bindings.map((b, idx) => {
                      const isManifestRequired = manifestRequiredFields.has(b.field_name);
                      return (
                      <div
                        key={b.field_name}
                        className="rounded-card border border-border p-3 bg-secondary/25 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground">
                              {b.field_name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground text-xs font-semibold">
                              {b.field_type}
                            </span>
                            {isManifestRequired && (
                              <span
                                title="Required by Base Node input_contract (cannot be removed or made optional)"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold"
                              >
                                <Lock className="h-2.5 w-2.5" />
                                Manifest Required
                              </span>
                            )}
                          </div>

                          <div
                            className="inline-flex rounded-field border border-border bg-card p-0.5"
                            role="group"
                            aria-label={`Binding mode for ${b.field_name}`}
                          >
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                setBindings((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, mode: 'dynamic' } : item,
                                  ),
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                b.mode === 'dynamic'
                                  ? 'bg-primary text-primary-foreground'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <Unlock className="h-3 w-3" />
                              Dynamic
                            </button>
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                setBindings((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          mode: 'locked',
                                          locked_value:
                                            item.locked_value ??
                                            item.default_value ??
                                            (item.allowed_values[0] ?? ''),
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                b.mode === 'locked'
                                  ? 'bg-primary text-primary-foreground'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <Lock className="h-3 w-3" />
                              Locked
                            </button>
                          </div>
                        </div>

                        {b.mode === 'locked' ? (
                          <div>
                            <label
                              htmlFor={`bind-locked-${b.field_name}`}
                              className="block font-semibold text-foreground mb-1"
                            >
                              Fixed Runtime Value (Hidden from LLM &amp; Callers)
                            </label>
                            {b.allowed_values && b.allowed_values.length > 0 ? (
                              <select
                                id={`bind-locked-${b.field_name}`}
                                disabled={!canEdit}
                                value={String(b.locked_value ?? '')}
                                onChange={(e) =>
                                  setBindings((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, locked_value: e.target.value } : item,
                                    ),
                                  )
                                }
                                className="w-full px-3 py-1.5 rounded-card border border-border bg-card text-foreground"
                              >
                                {b.allowed_values.map((av) => (
                                  <option key={String(av)} value={String(av)}>
                                    {String(av)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                id={`bind-locked-${b.field_name}`}
                                type="text"
                                disabled={!canEdit}
                                value={
                                  typeof b.locked_value === 'object' && b.locked_value !== null
                                    ? JSON.stringify(b.locked_value)
                                    : String(b.locked_value ?? '')
                                }
                                onChange={(e) =>
                                  setBindings((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, locked_value: e.target.value } : item,
                                    ),
                                  )
                                }
                                placeholder={`Fixed value for ${b.field_name}`}
                                className="w-full px-3 py-1.5 rounded-card border border-border bg-card text-foreground font-mono"
                              />
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`bind-desc-${b.field_name}`}
                                className="block font-semibold text-foreground mb-1"
                              >
                                Parameter Description (Shown to LLM)
                              </label>
                              <input
                                id={`bind-desc-${b.field_name}`}
                                type="text"
                                disabled={!canEdit}
                                value={b.description}
                                onChange={(e) =>
                                  setBindings((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, description: e.target.value } : item,
                                    ),
                                  )
                                }
                                placeholder={`Explain ${b.field_name} for the Agent...`}
                                className="w-full px-3 py-1.5 rounded-card border border-border bg-card text-foreground"
                              />
                            </div>

                            <label
                              title={
                                isManifestRequired
                                  ? 'Required by Base Node input_contract (cannot be made optional)'
                                  : undefined
                              }
                              className={`inline-flex items-center gap-2 pb-1.5 ${
                                isManifestRequired ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={!canEdit || isManifestRequired}
                                checked={isManifestRequired || b.required}
                                onChange={(e) => {
                                  if (isManifestRequired) return;
                                  setBindings((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, required: e.target.checked } : item,
                                    ),
                                  );
                                }}
                                className="h-4 w-4 accent-primary"
                              />
                              <span className="font-semibold text-foreground">Required</span>
                            </label>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Sticky Footer */}
        {formError && (
          <div
            role="alert"
            className="mx-5 mt-3 flex items-start gap-2 rounded-field border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="break-words">{formError}</span>
          </div>
        )}
        <div className="px-6 py-4 border-t border-border bg-card flex flex-wrap items-center justify-between gap-2.5 shrink-0 mt-2">
          <button
            type="button"
            disabled={!baseNodeName}
            onClick={() =>
              onOpenTestDraft({
                title: name.trim() || baseNodeName,
                subtitle: `Draft Test · Base: ${baseNodeName}`,
                toolId: mode === 'edit' ? editToolId : null,
                baseNodeName,
                canTest,
                sampleInput: buildDraftSampleInput(),
                properties: propValues,
                parameterBindings: bindings,
                customerId: selectedCustomerId,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-field border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary disabled:opacity-50 cursor-pointer"
          >
            <FlaskConical className="h-3.5 w-3.5 text-primary" />
            <span>Test Tool</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-field border border-border bg-card text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
            >
              {canEdit ? 'Cancel' : 'Close'}
            </button>
            {canEdit && (
              <button
                type="button"
                disabled={saveMutation.isPending || isLoadingMeta}
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>{mode === 'create' ? 'Create Tool' : 'Save Changes'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

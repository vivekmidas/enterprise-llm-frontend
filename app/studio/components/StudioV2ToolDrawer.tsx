'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2, Lock, Pencil, Plus, ShieldAlert, Sparkles, Trash2, Undo2, Wrench, X } from 'lucide-react';
import { api, formatApiError } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { slugify as baseSlugify, toTitleCase } from '@/lib/utils';
import type {
  ExposedParamSpec,
  StudioCategoryOption,
  TenantResourceSummary,
  ToolHitlPolicy,
  ToolRiskLevel,
} from '@/lib/types/studio';
import StudioCategorySelect from './StudioCategorySelect';
import { ContractFieldBadges } from './StudioResourceDrawer';
import { useModalFocus } from './useModalFocus';

interface StudioV2ToolDrawerProps {
  open: boolean;
  onClose: () => void;
  toolId?: string | null;
  initialParentResourceId?: string | null;
  resources: TenantResourceSummary[];
  categories: StudioCategoryOption[];
  isAdmin: boolean;
  customerId?: string | null;
  zIndexClass?: string;
  backdropClassName?: string;
  onOpenParentResource?: (resourceId: string) => void;
}

const slugify = (text: string) =>
  baseSlugify(text, { allowHyphen: false, requireLeadingLetter: false, trimUnderscores: true });

const extractPlaceholders = (entries: Array<{ key: string; value: string }>): string[] => {
  const found = new Set<string>();
  const re = /(?::([a-zA-Z_][a-zA-Z0-9_]*))|(?:\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\})/g;
  entries.forEach(({ value }) => {
    let m: RegExpExecArray | null;
    while ((m = re.exec(value || '')) !== null) {
      const name = m[1] || m[2];
      if (name) found.add(name);
    }
  });
  return Array.from(found);
};

export default function StudioV2ToolDrawer({
  open,
  onClose,
  toolId,
  initialParentResourceId,
  resources,
  categories,
  isAdmin,
  customerId,
  zIndexClass = 'z-50',
  backdropClassName = 'bg-scrim backdrop-blur-[1px]',
  onOpenParentResource,
}: StudioV2ToolDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const queryClient = useQueryClient();
  const isEdit = Boolean(toolId);

  const [parentResourceId, setParentResourceId] = useState(
    initialParentResourceId || resources[0]?.id || '',
  );
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [riskLevel, setRiskLevel] = useState<ToolRiskLevel>('READ_ONLY');
  const [hitlPolicy, setHitlPolicy] = useState<ToolHitlPolicy>('OPTIONAL');
  const [isMcpExposed, setIsMcpExposed] = useState(false);
  const [slaValue, setSlaValue] = useState<string>('');
  const [slaUnit, setSlaUnit] = useState<'sec' | 'min' | 'hr'>('min');
  const [changelog, setChangelog] = useState('');
  const [lockedEntries, setLockedEntries] = useState<
    Array<{ key: string; value: string; isCustom?: boolean }>
  >([]);
  const [paramSpecs, setParamSpecs] = useState<Record<string, ExposedParamSpec>>({});
  const [previousDescription, setPreviousDescription] = useState<string | null>(null);
  const [descNotice, setDescNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const detailQuery = useQuery({
    ...studioQueries.v2ToolDetail(open ? toolId : null, customerId),
  });

  const parentDetailQuery = useQuery({
    ...studioQueries.resourceDetail(open ? parentResourceId || null : null, customerId),
  });

  const parentResource = useMemo(
    () => resources.find((r) => r.id === parentResourceId) || null,
    [resources, parentResourceId],
  );

  const detectedPlaceholders = useMemo(
    () => extractPlaceholders(lockedEntries),
    [lockedEntries],
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (!isEdit) {
      setParentResourceId(initialParentResourceId || resources[0]?.id || '');
      setName('');
      setSlug('');
      setSlugEdited(false);
      setDescription('');
      setCategoryId('');
      setRiskLevel('READ_ONLY');
      setHitlPolicy('OPTIONAL');
      setIsMcpExposed(false);
      setSlaValue('');
      setSlaUnit('min');
      setChangelog('');
      setLockedEntries([]);
      setParamSpecs({});
    }
  }, [open, isEdit, initialParentResourceId, resources, categories]);

  // Parse parent Base Node manifest input_contract metadata (supports JSON Schema & rules format)
  const manifestInputMeta = useMemo(() => {
    const contract = parentDetailQuery.data?.manifest_input_contract;
    const meta: Record<
      string,
      { required: boolean; defaultValue: string; placeholder: string; description: string }
    > = {};
    if (!contract || typeof contract !== 'object') return meta;

    if (contract.properties && typeof contract.properties === 'object') {
      const reqSet = new Set<string>(Array.isArray(contract.required) ? contract.required : []);
      Object.entries(contract.properties as Record<string, any>).forEach(([k, def]) => {
        meta[k] = {
          required: reqSet.has(k),
          defaultValue: def?.default != null ? String(def.default) : '',
          placeholder: def?.placeholder || def?.description || '',
          description: def?.description || '',
        };
      });
    } else if (Array.isArray(contract.rules)) {
      (contract.rules as Array<Record<string, any>>).forEach((r) => {
        const k = typeof r?.field_name === 'string' ? r.field_name : '';
        if (!k) return;
        meta[k] = {
          required: Boolean(r.required),
          defaultValue: r.default != null ? String(r.default) : '',
          placeholder: r.placeholder || r.description || '',
          description: r.description || '',
        };
      });
    }
    return meta;
  }, [parentDetailQuery.data?.manifest_input_contract]);

  // Populate default locked_functional_config keys from parent Resource's manifest input_contract (create mode)
  useEffect(() => {
    if (!open || isEdit) return;
    const parentDetail = parentDetailQuery.data;
    if (!parentDetail || parentDetail.id !== parentResourceId) return;
    const lockedByParent = new Set(Object.keys(parentDetail.system_properties || {}));
    const candidateKeys = Object.keys(manifestInputMeta).filter(
      (k) => k !== 'params' && !lockedByParent.has(k),
    );
    setLockedEntries(
      candidateKeys.length > 0
        ? candidateKeys.map((k) => ({ key: k, value: manifestInputMeta[k]?.defaultValue ?? '' }))
        : [{ key: '', value: '' }],
    );
  }, [open, isEdit, parentResourceId, parentDetailQuery.data, manifestInputMeta]);

  useEffect(() => {
    if (!open || !isEdit || !detailQuery.data) return;
    const d = detailQuery.data;
    setParentResourceId(d.parent_resource_id);
    setName(d.name);
    setSlug(d.slug);
    setSlugEdited(true);
    setDescription(d.description || '');
    setCategoryId(d.category_inherited ? '' : d.category_id || '');
    setRiskLevel(d.risk_level);
    setHitlPolicy(d.hitl_policy);
    setIsMcpExposed(Boolean(d.is_mcp_exposed));
    if (d.default_sla_seconds) {
      if (d.default_sla_seconds % 3600 === 0) {
        setSlaValue(String(d.default_sla_seconds / 3600));
        setSlaUnit('hr');
      } else if (d.default_sla_seconds % 60 === 0) {
        setSlaValue(String(d.default_sla_seconds / 60));
        setSlaUnit('min');
      } else {
        setSlaValue(String(d.default_sla_seconds));
        setSlaUnit('sec');
      }
    } else {
      setSlaValue('');
    }
    const locked = Object.entries(d.active_version?.locked_functional_config || {}).map(
      ([key, value]) => ({ key, value: value == null ? '' : String(value) }),
    );
    setLockedEntries(locked.length > 0 ? locked : [{ key: '', value: '' }]);
    const props = (d.active_version?.exposed_input_schema?.properties || {}) as Record<string, any>;
    const reqSet = new Set<string>(d.active_version?.exposed_input_schema?.required || []);
    const mapped: Record<string, ExposedParamSpec> = {};
    Object.entries(props).forEach(([pName, def]) => {
      mapped[pName] = {
        name: pName,
        type: def?.type || 'string',
        required: reqSet.has(pName),
        description: def?.description || '',
      };
    });
    setParamSpecs(mapped);
  }, [open, isEdit, detailQuery.data]);

  // In edit mode, ensure any manifest input_contract field (required or optional) missing from an older tool is shown
  useEffect(() => {
    if (!open || !isEdit) return;
    const parentDetail = parentDetailQuery.data;
    if (!parentDetail || parentDetail.id !== parentResourceId) return;
    const lockedByParent = new Set(Object.keys(parentDetail.system_properties || {}));
    const missingFromManifest = Object.entries(manifestInputMeta)
      .filter(([k]) => k !== 'params' && !lockedByParent.has(k))
      .map(([k, meta]) => ({ key: k, value: meta.defaultValue, required: meta.required }));
    if (missingFromManifest.length === 0) return;

    setLockedEntries((prev) => {
      const existingKeys = new Set(prev.map((e) => e.key.trim()).filter(Boolean));
      const toAdd = missingFromManifest.filter((r) => !existingKeys.has(r.key));
      if (toAdd.length === 0) return prev;
      const cleaned = prev.filter((e) => e.key.trim() !== '' || e.value.trim() !== '');
      const addedRequired = toAdd.filter((r) => r.required).map(({ key, value }) => ({ key, value }));
      const addedOptional = toAdd.filter((r) => !r.required).map(({ key, value }) => ({ key, value }));
      return [...addedRequired, ...cleaned, ...addedOptional];
    });
  }, [open, isEdit, parentResourceId, parentDetailQuery.data, manifestInputMeta]);

  const effectiveParams: ExposedParamSpec[] = useMemo(() => {
    const map = new Map<string, ExposedParamSpec>();
    detectedPlaceholders.forEach((p) => {
      map.set(
        p,
        paramSpecs[p] || {
          name: p,
          type: 'string',
          required: true,
          description: '',
        },
      );
    });
    return Array.from(map.values());
  }, [detectedPlaceholders, paramSpecs]);

  const rephraseDescriptionMutation = useMutation({
    mutationFn: async () => {
      const lockedConfig: Record<string, any> = {};
      lockedEntries.forEach((e) => {
        const k = e.key.trim();
        if (!k) return;
        // Do not lock blank optional manifest fields so runtime/test inputs pass through cleanly.
        if (e.value.trim() === '' && !manifestInputMeta[k]?.required) return;
        lockedConfig[k] = e.value;
      });
      return api.draftStudioToolDescription({
        name: name.trim() || undefined,
        slug: slug.trim() || undefined,
        description: description.trim() || undefined,
        risk_level: riskLevel,
        locked_config: lockedConfig,
        exposed_params: effectiveParams,
        customer_id: customerId || undefined,
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setPreviousDescription(description);
      setDescription(res.description);
      setDescNotice(
        res.llm_mode === 'llm'
          ? 'Rephrased with AI for clearer tool invocation.'
          : 'Drafted from template (no reachable LLM profile).',
      );
    },
    onError: (err: any) => setErrorMsg(formatApiError(err, 'Failed to rephrase description')),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const lockedConfig: Record<string, any> = {};
      lockedEntries.forEach((e) => {
        const k = e.key.trim();
        if (!k) return;
        // Do not lock blank optional manifest fields so runtime/test inputs pass through cleanly.
        if (e.value.trim() === '' && !manifestInputMeta[k]?.required) return;
        lockedConfig[k] = e.value;
      });
      let defaultSlaSeconds: number | null = null;
      const numericSla = Number(slaValue);
      if (slaValue.trim() && Number.isFinite(numericSla) && numericSla > 0) {
        defaultSlaSeconds =
          slaUnit === 'hr'
            ? Math.round(numericSla * 3600)
            : slaUnit === 'min'
              ? Math.round(numericSla * 60)
              : Math.round(numericSla);
      }

      if (isEdit && toolId) {
        return api.updateStudioV2Tool(
          toolId,
          {
            name: name.trim(),
            description: description.trim() || null,
            category_id: categoryId || null,
            risk_level: riskLevel,
            ...(isAdmin ? { hitl_policy: hitlPolicy, is_mcp_exposed: isMcpExposed } : {}),
            default_sla_seconds: defaultSlaSeconds,
            locked_functional_config: lockedConfig,
            exposed_params: effectiveParams,
            changelog: changelog.trim() || undefined,
          },
          customerId ?? undefined,
        );
      }
      return api.createStudioV2Tool(
        {
          parent_resource_id: parentResourceId,
          name: name.trim(),
          slug: (slug || slugify(name)).trim(),
          description: description.trim() || null,
          category_id: categoryId || null,
          risk_level: riskLevel,
          hitl_policy: isAdmin ? hitlPolicy : 'OPTIONAL',
          is_mcp_exposed: isAdmin ? isMcpExposed : false,
          default_sla_seconds: defaultSlaSeconds,
          locked_functional_config: lockedConfig,
          exposed_params: effectiveParams,
          changelog: changelog.trim() || 'Initial version',
        },
        customerId ?? undefined,
      );
    },
    onMutate: () => {
      setErrorMsg(null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'v2-tools'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'resources'] });
      onClose();
    },
    onError: (err: unknown) => {
      setErrorMsg(formatApiError(err, 'Failed to save Tool'));
    },
  });

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className={`fixed inset-0 ${zIndexClass} flex justify-end ${backdropClassName}`}
      role="dialog"
      aria-modal="true"
      aria-label="Tool details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-field bg-primary/10 text-primary">
              <Wrench className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {isEdit
                  ? `Edit Tool (Publishes v${(detailQuery.data?.active_version_number || 1) + 1})`
                  : 'Create Specialized Tool (Tier 2)'}
              </h2>
              <p className="text-xs text-muted-foreground">
                Live-inherits parent Resource credentials · Versioned per functionality.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-field text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* 1. Parent Resource */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">1. Parent Tier-1 Resource</label>
            <select
              value={parentResourceId}
              disabled={isEdit}
              onChange={(e) => setParentResourceId(e.target.value)}
              className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-60"
            >
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.base_node_label || r.base_node_name})
                </option>
              ))}
            </select>
            {parentResource && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Lock className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    Inheriting locked <code className="font-mono">system_properties</code> live from{' '}
                    <strong className="font-mono text-foreground">{parentResource.slug}</strong> (secrets hidden).
                  </span>
                </div>
                {onOpenParentResource && (
                  <button
                    type="button"
                    onClick={() => onOpenParentResource(parentResource.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-primary/40 bg-background px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/5 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit Tier-1 Config</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 2. Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Tool Name *</label>
              <input
                value={name}
                onChange={(e) => {
                  const formatted = toTitleCase(e.target.value);
                  setName(formatted);
                  if (!slugEdited) setSlug(slugify(formatted));
                }}
                onBlur={() => setName((prev) => toTitleCase(prev))}
                placeholder="e.g. Retrieve Customer Tickets"
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">LLM / MCP Slug *</label>
              <input
                value={slug}
                disabled={isEdit}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(slugify(e.target.value));
                }}
                placeholder="retrieve_customer_tickets"
                className="w-full rounded-field border border-border bg-background px-3 py-2 font-mono text-xs text-foreground disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StudioCategorySelect
              value={categoryId}
              onChange={setCategoryId}
              categories={categories}
              emptyOptionLabel={
                parentResource?.category_label
                  ? `Inherit from Resource (${parentResource.category_label})`
                  : 'Inherit from Resource'
              }
              canCreate={isAdmin}
            />
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Risk Level</label>
              <select
                value={riskLevel}
                onChange={(e) => setRiskLevel(e.target.value as ToolRiskLevel)}
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="READ_ONLY">Read-Only (Safe)</option>
                <option value="MUTATING">Mutating (Write / Action)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">
                Description (Read by Agents to decide when to invoke)
              </label>
              <div className="flex items-center gap-1.5">
                {previousDescription !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setDescription(previousDescription);
                      setPreviousDescription(null);
                      setDescNotice(null);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
                  >
                    <Undo2 className="h-3 w-3" /> Undo
                  </button>
                )}
                <button
                  type="button"
                  disabled={rephraseDescriptionMutation.isPending}
                  onClick={() => rephraseDescriptionMutation.mutate()}
                  className="inline-flex items-center gap-1 rounded border border-primary/40 bg-primary/5 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-50 cursor-pointer"
                >
                  {rephraseDescriptionMutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  Rephrase with AI
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (descNotice) setDescNotice(null);
              }}
              placeholder="Fetch open support tickets for a given customer ID and priority..."
              className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
            {descNotice && (
              <p className="text-xs text-muted-foreground">{descNotice}</p>
            )}
          </div>

          {/* 3. Locked Functional Config + Auto-Detected Parameters */}
          <div className="rounded-field border border-border bg-muted/20 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                2. Locked Manifest Inputs (use <code className="font-mono">:param</code> or{' '}
                <code className="font-mono">{'{{param}}'}</code>)
              </span>
              <button
                type="button"
                onClick={() =>
                  setLockedEntries([...lockedEntries, { key: '', value: '', isCustom: true }])
                }
                className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium hover:bg-muted"
              >
                <Plus className="h-3 w-3" /> Add Field
              </button>
            </div>
            <div className="space-y-2">
              {lockedEntries.map((row, idx) => {
                const fieldMeta = manifestInputMeta[row.key];
                const isManifestField = Boolean(fieldMeta) && !row.isCustom;
                const isRequiredManifestField = isManifestField && Boolean(fieldMeta?.required);
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      value={row.key}
                      readOnly={isManifestField}
                      onChange={(e) => {
                        if (isManifestField) return;
                        const next = [...lockedEntries];
                        next[idx] = { ...next[idx], key: e.target.value };
                        setLockedEntries(next);
                      }}
                      placeholder="manifest_field (e.g. query)"
                      title={
                        isRequiredManifestField
                          ? `${row.key} (required by Base Node input_contract — cannot be renamed or deleted)`
                          : isManifestField
                            ? `${fieldMeta?.description ? `${fieldMeta.description} — ` : ''}${row.key} (defined by Base Node input_contract — cannot be renamed)`
                            : row.key
                      }
                      className={`w-36 rounded-md border border-border px-2.5 py-1.5 font-mono text-xs ${
                        isManifestField
                          ? 'bg-muted/50 text-muted-foreground cursor-not-allowed'
                          : 'bg-card text-foreground'
                      }`}
                    />
                    <input
                      value={row.value}
                      onChange={(e) => {
                        const next = [...lockedEntries];
                        next[idx] = { ...next[idx], value: e.target.value };
                        setLockedEntries(next);
                      }}
                      placeholder={
                        fieldMeta?.placeholder ||
                        'SELECT * FROM tickets WHERE customer_id = :customer_id'
                      }
                      className="flex-1 rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
                    />
                    {isRequiredManifestField ? (
                      <span
                        title="Required by Base Node input_contract (cannot delete)"
                        className="inline-flex items-center justify-center rounded p-1.5 text-muted-foreground/70"
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setLockedEntries(lockedEntries.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${row.key || 'field'}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-field text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Auto-Detected Exposed Parameters */}
            <div className="rounded-md border border-primary/30 bg-card p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-primary">
                  Exposed Runtime Parameters ({effectiveParams.length})
                </span>
                <span className="text-xs text-muted-foreground">
                  Mapped in DAGs or filled by LLM
                </span>
              </div>
              {effectiveParams.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No template placeholders detected. Add <code className="font-mono">:customer_id</code> or{' '}
                  <code className="font-mono">{'{{order_id}}'}</code> above to expose runtime inputs.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {effectiveParams.map((p) => (
                    <div
                      key={p.name}
                      className="flex flex-wrap items-center gap-2 rounded border border-border bg-background px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono font-semibold text-primary">{p.name}</span>
                      <select
                        value={p.type}
                        onChange={(e) =>
                          setParamSpecs({
                            ...paramSpecs,
                            [p.name]: { ...p, type: e.target.value as ExposedParamSpec['type'] },
                          })
                        }
                        className="rounded border border-border bg-card px-1.5 py-0.5 text-xs"
                      >
                        <option value="string">string</option>
                        <option value="integer">integer</option>
                        <option value="number">number</option>
                        <option value="boolean">boolean</option>
                      </select>
                      <input
                        value={p.description || ''}
                        onChange={(e) =>
                          setParamSpecs({
                            ...paramSpecs,
                            [p.name]: { ...p, description: e.target.value },
                          })
                        }
                        placeholder="Plain-English description for LLM..."
                        className="flex-1 min-w-[140px] rounded border border-border bg-card px-2 py-0.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4. HITL & SLA */}
          <div className="rounded-field border border-border p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldAlert className="h-3.5 w-3.5 text-warning" />
              3. Governance, HITL &amp; SLA
            </div>
            <label className={`flex items-center gap-2 ${isAdmin ? 'cursor-pointer' : 'opacity-60'}`}>
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={hitlPolicy === 'ADMIN_REQUIRED'}
                onChange={(e) => setHitlPolicy(e.target.checked ? 'ADMIN_REQUIRED' : 'OPTIONAL')}
                className="accent-primary"
              />
              <span>
                <strong>Lock Human Approval (HITL) ON</strong>{' '}
                <span className="text-muted-foreground">
                  {isAdmin
                    ? '(Designers cannot disable in Workflows or Agents)'
                    : '(Only Tenant Admin can force-lock)'}
                </span>
              </span>
            </label>
            <label className={`flex items-center gap-2 ${isAdmin ? 'cursor-pointer' : 'opacity-60'}`}>
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={isMcpExposed}
                onChange={(e) => setIsMcpExposed(e.target.checked)}
                className="accent-primary"
              />
              <span>
                <strong>Expose to Inbound MCP</strong>{' '}
                <span className="text-muted-foreground">
                  {isAdmin
                    ? '(Explicit opt-in — off by default; makes tool callable via /api/mcp)'
                    : '(Only Tenant Admin can expose to MCP)'}
                </span>
              </span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Default SLA:</span>
              <input
                type="number"
                min={1}
                value={slaValue}
                onChange={(e) => setSlaValue(e.target.value)}
                placeholder="Tenant default"
                className="w-28 rounded-md border border-border bg-background px-2.5 py-1 text-xs"
              />
              <select
                value={slaUnit}
                onChange={(e) => setSlaUnit(e.target.value as 'sec' | 'min' | 'hr')}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs"
              >
                <option value="sec">Seconds</option>
                <option value="min">Minutes</option>
                <option value="hr">Hours</option>
              </select>
            </div>
          </div>

          {/* Parent Base Node Output Contract (Read-Only Reference for Tool Designer) */}
          <div className="grid grid-cols-1 gap-3">
            <ContractFieldBadges
              title="Parent output_contract"
              schema={parentDetailQuery.data?.manifest_output_contract ?? null}
            />
          </div>

          {isEdit && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Version Changelog</label>
              <input
                value={changelog}
                onChange={(e) => setChangelog(e.target.value)}
                placeholder="Describe what changed in this version..."
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          )}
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
            disabled={!name.trim() || !parentResourceId || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-field bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {saveMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? 'Publish New Version' : 'Publish v1'}
          </button>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, BACKEND_URL, getHeaders } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import StudioResourceDrawer from '@/app/studio/components/StudioResourceDrawer';
import { IconMap, renderNodeIcon } from '@/lib/icons';
import { AgentNode, NodeCategory } from '@components/component-categoriees';
import JsonSchemaGeneratorModal from '@components/JsonSchemaGeneratorModal';
import ChoiceCheckboxList, { toSelectedList } from '@components/ChoiceCheckboxList';
import {
  Plus,
  Box,
  Code2,
  Trash2,
  Lock,
  Edit2,
  X,
  Settings,
  Info,
  CheckCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Play,
  Terminal,
  FlaskRound,
  Copy,
} from 'lucide-react';

type PropertyTarget = 'user' | 'system';

type PropertyEntry = {
  key: string;
  label?: string;
  type?: string;
  value?: any;
  default?: any;
  multiple?: boolean;
  description?: string;
  source?: string;
  // EPIC-NODE-PROPS-UI-001: preserve choice options + textarea placeholder across edits/saves
  options?: string[];
  placeholder?: string;
  // EPIC-LLM-001: compulsory admin validation, tenant-editable system keys, and hidden admin prompts
  required?: boolean;
  tenant_editable?: boolean;
  secret_to_non_admin?: boolean;
  optional_in_workflow?: boolean;
};

type PropertyRow = PropertyEntry & {
  category: PropertyTarget;
  sourceIndex: number;
};

/* ==============================================================================
   BLOCK COMMENT: ADMIN SOURCE DROPDOWN SELECTOR (EPIC-LLM-001)
   Allows System Admin and Tenant Admin in /admin/nodes to select a value (e.g.
   llm_profile_id) from a manifest `type: "source"` API endpoint while keeping
   the manifest source URL read-only.
   ============================================================================== */
function AdminSourceSelect({
  sourceUrl,
  value,
  disabled,
  placeholder,
  onChange,
}: {
  sourceUrl: string;
  value: string;
  disabled: boolean;
  placeholder?: string;
  onChange: (val: string) => void;
}) {
  const [options, setOptions] = useState<{ value: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!sourceUrl || (!sourceUrl.startsWith('/') && !sourceUrl.startsWith('http'))) {
      setOptions([]);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const fullUrl = sourceUrl.startsWith('http')
          ? sourceUrl
          : `${BACKEND_URL}${sourceUrl.startsWith('/') ? '' : '/'}${sourceUrl}`;
        const res = await fetch(fullUrl, {
          credentials: 'include',
          headers: getHeaders({ 'Content-Type': 'application/json' }),
        });
        if (!res.ok) return;
        const json = await res.json();
        const items: any[] = Array.isArray(json)
          ? json
          : json?.items || json?.profiles || json?.bases || json?.results || json?.data || [];
        if (active && Array.isArray(items)) {
          setOptions(
            items
              .filter((it) => it && typeof it === 'object')
              .map((it) => {
                const v = String(it.id ?? it.key ?? it.value ?? it.name ?? '');
                const lbl = it.model
                  ? `${it.name || v} (${it.model})`
                  : String(it.label || it.name || v);
                return { value: v, label: lbl };
              })
              .filter((o) => o.value),
          );
        }
      } catch {
        // Leave options empty; fallback text input still available
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [sourceUrl]);

  return (
    <div className="space-y-1 w-full font-sans">
      <select
        className="w-full bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 text-sm text-black disabled:bg-gray-50 disabled:text-gray-500"
        value={value}
        disabled={disabled || loading}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{loading ? 'Loading options...' : placeholder || 'Select option...'}</option>
        {value && !options.some((o) => o.value === value) && (
          <option value={value}>{value}</option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {sourceUrl && (
        <div className="text-[10px] font-mono text-gray-400 truncate" title={sourceUrl}>
          source: {sourceUrl}
        </div>
      )}
    </div>
  );
}

type ContractRule = {
  field_name: string;
  field_type: string;
  required?: boolean | string;
  stateable?: boolean;
  description?: string;
  default?: any;
  min_length?: number | '';
  max_length?: number | '';
  min_items?: number | '';
  max_items?: number | '';
  minimum?: number | '';
  maximum?: number | '';
  allow_negative?: boolean;
  format?: string;
  allowed_values?: string[];
  redact?: boolean;
  nullable?: boolean;
  items?: {
    field_type: string;
    [key: string]: any;
  };
};

/* BLOCK COMMENT: Robust choice options parser supporting arrays, objects, comma-separated strings, and nested schemas */
const parseChoiceOptions = (rawOptions: any): string[] => {
  if (!rawOptions) return [];
  if (Array.isArray(rawOptions)) {
    const result: string[] = [];
    rawOptions.forEach((opt) => {
      if (typeof opt === 'string') {
        if (opt.includes(',')) {
          opt.split(',').forEach((s) => {
            const trimmed = s.trim();
            if (trimmed && !result.includes(trimmed)) result.push(trimmed);
          });
        } else {
          const trimmed = opt.trim();
          if (trimmed && !result.includes(trimmed)) result.push(trimmed);
        }
      } else if (typeof opt === 'number' || typeof opt === 'boolean') {
        const str = String(opt);
        if (!result.includes(str)) result.push(str);
      } else if (typeof opt === 'object' && opt !== null) {
        const val = opt.key ?? opt.value ?? opt.label ?? opt.name ?? opt.id ?? '';
        const str = String(val).trim();
        if (str && !result.includes(str)) result.push(str);
      }
    });
    return result;
  }
  if (typeof rawOptions === 'object' && rawOptions !== null) {
    if (Array.isArray(rawOptions.options)) return parseChoiceOptions(rawOptions.options);
    if (Array.isArray(rawOptions.choices)) return parseChoiceOptions(rawOptions.choices);
    if (Array.isArray(rawOptions.values)) return parseChoiceOptions(rawOptions.values);
    if (Array.isArray(rawOptions.allowed_values))
      return parseChoiceOptions(rawOptions.allowed_values);
    if (Array.isArray(rawOptions.allowedValues))
      return parseChoiceOptions(rawOptions.allowedValues);
    if (Array.isArray(rawOptions.enum)) return parseChoiceOptions(rawOptions.enum);
    const keys = Object.keys(rawOptions);
    if (keys.length > 0) {
      return keys.map((k) => String(rawOptions[k] || k).trim()).filter(Boolean);
    }
  }
  if (typeof rawOptions === 'string' && rawOptions.trim()) {
    const trimmed = rawOptions.trim();
    if (
      (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
      (trimmed.startsWith('{') && trimmed.endsWith('}'))
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed) return parseChoiceOptions(parsed);
      } catch (e) {
        // Fall back
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

type FlatInputContract = {
  version: string;
  rules: ContractRule[];
  additional_fields?: boolean;
};

const CONTRACT_FIELD_TYPES = [
  'string',
  'number',
  'integer',
  'boolean',
  'object',
  'array',
  'enum',
  'json',
  'email',
  'password',
  'phone',
  'credit_card',
  'url',
  'uuid',
  'date',
  'datetime',
  'ip_address',
  'file',
  'pdf',
  'doc',
  'docx',
  'image',
];

const IS_PII = ['email', 'password', 'phone', 'credit_card'];

const numberOrEmpty = (value: any) => {
  if (value === '' || value === null || value === undefined) return '';
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : '';
};

const hasNumberValue = (value: number | '' | undefined) => value !== '' && value !== undefined;

const boolFromValue = (value: any) =>
  value === true || String(value).trim().toLowerCase() === 'true';

const safeJsonParse = (value: string) => {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

/* ==============================================================================
   BLOCK COMMENT: CHOICE ENTRY NORMALIZATION (EDIT NODE REGISTRY)
   Reference: EPIC-NODE-PROPS-UI-001 / STORY-CHOICE-TEXTAREA-VALUES-001
   Description:
       Lifts choice options from options/choices/allowed_values (or legacy
       comma-separated `value`) into `options` so selecting a value never
       destroys the option list.
   ============================================================================== */
const CHOICE_FIELD_TYPES = ['choice', 'select'];
const TEXTAREA_FIELD_TYPES = ['textarea', 'text area', 'text_area'];

const normalizeChoiceEntry = (entry: any): PropertyEntry => {
  const type = String(entry?.type || '').toLowerCase();
  if (!CHOICE_FIELD_TYPES.includes(type)) return entry;
  let options = parseChoiceOptions(entry.options || entry.choices || entry.allowed_values);
  const next = { ...entry };
  if (options.length === 0 && !entry.multiple) {
    for (const src of ['value', 'default'] as const) {
      const raw = entry[src];
      if (typeof raw === 'string' && raw.includes(',')) {
        options = parseChoiceOptions(raw);
        next[src] = '';
        break;
      }
    }
  }
  if (options.length) next.options = options;
  return next;
};

const isEmptyVal = (v: any) => v === undefined || v === null || v === '';

const propertyEntriesFromValue = (value: any): PropertyEntry[] => {
  if (!value) return [];
  if (typeof value === 'string') {
    const parsed = safeJsonParse(value);
    return propertyEntriesFromValue(parsed);
  }
  if (Array.isArray(value)) {
    const flat: any[] = [];
    value.forEach((raw) => {
      if (Array.isArray(raw)) {
        flat.push(...raw);
      } else {
        flat.push(raw);
      }
    });
    return flat
      .map((item) => (typeof item === 'string' ? safeJsonParse(item) : item))
      .filter(
        (item): item is PropertyEntry =>
          !!item && typeof item === 'object' && typeof item.key === 'string' && item.key !== '__base_node__',
      )
      .map(normalizeChoiceEntry);
  }
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([key]) => key !== '__base_node__')
      .map(([key, entryValue]) => ({
        key,
        label: key,
        type: Array.isArray(entryValue) ? 'list' : typeof entryValue,
        value: entryValue,
      }));
  }
  return [];
};

const propertyEntriesToJsonStrings = (entries: PropertyEntry[]): any[] =>
  entries.map((entry) => ({
    key: entry.key,
    label: entry.label || entry.key,
    type: entry.type || 'string',
    value: entry.value ?? '',
    default: entry.default ?? '',
    description: entry.description ?? '',
    source: entry.source || undefined,
    multiple: entry.multiple || undefined,
    // EPIC-NODE-PROPS-UI-001: keep choice options / placeholder on save
    options: entry.options && entry.options.length ? entry.options : undefined,
    placeholder: entry.placeholder || undefined,
  }));

const normalizeContractRule = (rule: any): ContractRule => {
  const fieldType = rule.field_type || rule.type || 'string';
  return {
    field_name: rule.field_name || rule.field || rule.key || '',
    field_type: fieldType,
    required: boolFromValue(rule.required ?? rule.mandatory ?? false),
    stateable: boolFromValue(rule.stateable ?? false),
    description: rule.description || '',
    default: rule.default !== undefined ? rule.default : '',
    min_length: numberOrEmpty(rule.min_length ?? rule.minLength),
    max_length: numberOrEmpty(rule.max_length ?? rule.maxLength),
    min_items: numberOrEmpty(rule.min_items ?? rule.minItems),
    max_items: numberOrEmpty(rule.max_items ?? rule.maxItems),
    minimum: numberOrEmpty(rule.minimum),
    maximum: numberOrEmpty(rule.maximum),
    allow_negative: rule.allow_negative ?? undefined,
    format: rule.format || '',
    allowed_values: Array.isArray(rule.allowed_values)
      ? rule.allowed_values
      : Array.isArray(rule.enum)
        ? rule.enum
        : [],
    redact: boolFromValue(rule.redact ?? (IS_PII.includes(fieldType) ? true : false)),
    nullable: boolFromValue(rule.nullable ?? false),
    items: rule.items
      ? {
          field_type: rule.items.field_type || 'string',
          ...rule.items,
        }
      : undefined,
  };
};

const contractFromValue = (value: any): FlatInputContract => {
  const emptyContract = { version: '1.0', rules: [], additional_fields: true };
  if (!value) return emptyContract;

  const parsed = typeof value === 'string' ? safeJsonParse(value) : value;
  if (!parsed || typeof parsed !== 'object') return emptyContract;

  if (Array.isArray(parsed.rules)) {
    return {
      version: parsed.version || '1.0',
      rules: parsed.rules.map(normalizeContractRule),
      additional_fields: parsed.additional_fields ?? parsed.additionalProperties ?? true,
    };
  }

  const rules: ContractRule[] = [];
  const addLegacyRule = (fieldName: string, rule: any) => {
    if (!fieldName || fieldName === 'type' || fieldName === 'required') return;
    if (rule && typeof rule === 'object' && !rule.type && !rule.field_type) {
      Object.entries(rule).forEach(([childName, childRule]) => {
        if (['required', 'mandatory', 'values'].includes(childName)) return;
        addLegacyRule(`${fieldName}.${childName}`, childRule);
      });
      return;
    }
    rules.push(
      normalizeContractRule({
        field_name: fieldName,
        field_type:
          rule?.type || rule?.field_type || (Array.isArray(rule?.values) ? 'array' : 'json'),
        required: rule?.required ?? rule?.mandatory ?? false,
        description: rule?.description || '',
      }),
    );
  };

  if (parsed.type === 'object' && parsed.properties && typeof parsed.properties === 'object') {
    Object.entries(parsed.properties).forEach(([fieldName, rule]) => {
      rules.push(
        normalizeContractRule({
          ...(rule as object),
          field_name: fieldName,
          required: Array.isArray(parsed.required) && parsed.required.includes(fieldName),
        }),
      );
    });
  } else {
    Object.entries(parsed).forEach(([fieldName, rule]) => addLegacyRule(fieldName, rule));
  }

  return {
    version: parsed.version || '1.0',
    rules,
    additional_fields: parsed.additional_fields ?? parsed.additionalProperties ?? true,
  };
};

const cleanContractRule = (rule: ContractRule): ContractRule => {
  const cleaned: Record<string, any> = {
    field_name: rule.field_name.trim(),
    field_type: rule.field_type || 'string',
    required: boolFromValue(rule.required),
  };

  if (rule.stateable !== undefined) cleaned.stateable = boolFromValue(rule.stateable);
  if (rule.description?.trim()) cleaned.description = rule.description.trim();
  if (rule.default !== undefined && rule.default !== '') cleaned.default = rule.default;
  if (rule.field_type === 'array') {
    if (hasNumberValue(rule.min_items)) cleaned.min_items = Number(rule.min_items);
    if (hasNumberValue(rule.max_items)) cleaned.max_items = Number(rule.max_items);
  } else {
    if (hasNumberValue(rule.min_length)) cleaned.min_length = Number(rule.min_length);
    if (hasNumberValue(rule.max_length)) cleaned.max_length = Number(rule.max_length);
  }
  if (hasNumberValue(rule.minimum)) cleaned.minimum = Number(rule.minimum);
  if (hasNumberValue(rule.maximum)) cleaned.maximum = Number(rule.maximum);
  if (rule.allow_negative !== undefined) cleaned.allow_negative = rule.allow_negative;
  if (rule.format) cleaned.format = rule.format;
  if (rule.allowed_values?.length) cleaned.allowed_values = rule.allowed_values;
  if (rule.redact) cleaned.redact = true;
  if (rule.nullable) cleaned.nullable = true;
  if (rule.items) cleaned.items = rule.items;

  return cleaned as ContractRule;
};

const cleanInputContract = (contract: FlatInputContract): FlatInputContract => ({
  version: contract.version || '1.0',
  rules: contract.rules.map(cleanContractRule),
  additional_fields: contract.additional_fields ?? true,
});

const validateInputContract = (contract: FlatInputContract): FlatInputContract => ({
  version: contract.version || '1.0',
  rules: contract.rules.filter((rule) => rule.field_name.trim()).map(cleanContractRule),
  additional_fields: contract.additional_fields ?? true,
});

interface NodesTabProps {
  userRole: string | null;
  customerId?: string | number | null;
}

export default function NodesTab({ userRole, customerId }: NodesTabProps) {
  const [agents, setAgents] = useState<AgentNode[]>([]);
  const [categories, setCategories] = useState<NodeCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'base' | 'configs'>('base');
  const [configBaseNodeFilter, setConfigBaseNodeFilter] = useState('all');
  const [configDrawerOpen, setConfigDrawerOpen] = useState(false);
  const [configDrawerResourceId, setConfigDrawerResourceId] = useState<string | null>(null);
  const [configDrawerBaseNode, setConfigDrawerBaseNode] = useState<string | null>(null);

  const studioToolsQuery = useQuery(
    studioQueries.tools({
      tab: 'all',
      taxonomy: 'all',
      limit: 100,
      customerId: customerId ? String(customerId) : undefined,
    }),
  );
  const tenantConfigsQuery = useQuery(
    studioQueries.resources({
      customerId: customerId ? String(customerId) : undefined,
    }),
  );

  const tenantConfigs = tenantConfigsQuery.data?.items ?? [];
  const studioBaseTools = studioToolsQuery.data?.base_tools ?? [];
  const studioCategories = studioToolsQuery.data?.categories ?? [];

  const configCountByBaseNode = useMemo(() => {
    const counts: Record<string, number> = {};
    tenantConfigs.forEach((cfg) => {
      if (!cfg.base_node_name) return;
      counts[cfg.base_node_name] = (counts[cfg.base_node_name] || 0) + 1;
    });
    return counts;
  }, [tenantConfigs]);

  const [filterCategory, setFilterCategory] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTenantConfigs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenantConfigs.filter((cfg) => {
      if (configBaseNodeFilter !== 'all' && cfg.base_node_name !== configBaseNodeFilter) {
        return false;
      }
      if (!q) return true;
      return `${cfg.name} ${cfg.slug} ${cfg.base_node_name} ${cfg.description || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [tenantConfigs, configBaseNodeFilter, searchQuery]);
  const openCreateConfigDrawer = (baseNodeName?: string | null) => {
    setConfigDrawerResourceId(null);
    setConfigDrawerBaseNode(baseNodeName ?? null);
    setConfigDrawerOpen(true);
  };

  const openEditConfigDrawer = (resourceId: string) => {
    setConfigDrawerResourceId(resourceId);
    setConfigDrawerBaseNode(null);
    setConfigDrawerOpen(true);
  };

  const [jsonExpandedState, setJsonExpandedState] = useState<Record<string, boolean>>({});

  // Category Edit State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<NodeCategory> | null>(null);

  // Agent Node Edit State
  const [editingAgent, setEditingAgent] = useState<AgentNode | null>(null);
  const [isEditingProp, setIsEditingProp] = useState(false);

  // Clone / Create Configured Node State (EPIC-PROPS-CONTRACT-001 / STORY-PROPS-002)
  const [cloneModal, setCloneModal] = useState<{
    isOpen: boolean;
    baseAgent: AgentNode | null;
    label: string;
    name: string;
    description: string;
    properties: Record<string, any>;
    propertyScopes: Record<string, 'user' | 'system'>;
    saving: boolean;
  }>({
    isOpen: false,
    baseAgent: null,
    label: '',
    name: '',
    description: '',
    properties: {},
    propertyScopes: {},
    saving: false,
  });
  const [propModal, setPropModal] = useState({
    isOpen: false,
    target: 'user' as PropertyTarget,
    originalTarget: 'user' as PropertyTarget,
    sourceIndex: -1,
    key: '',
    label: '',
    type: 'string',
    defaultValue: '',
    value: '',
    description: '',
    source: '',
    multiple: false,
    // EPIC-NODE-PROPS-UI-001: comma-separated choice options editor value
    options: '',
  });

  const [contractGenerator, setContractGenerator] = useState({
    isOpen: false,
    type: 'input' as 'input' | 'output',
  });

  // Agent Node Testing Playground State
  const [testingAgent, setTestingAgent] = useState<AgentNode | null>(null);
  const [testingConfig, setTestingConfig] = useState<Record<string, any>>({});
  const [testingInputData, setTestingInputData] = useState<string>('');
  const [testingOutput, setTestingOutput] = useState<any>(null);
  const [testingLoading, setTestingLoading] = useState<boolean>(false);
  const [testingConsoleLogs, setTestingConsoleLogs] = useState<string>('');
  // Source data cache: propKey -> { options: {id, name}[], loading: bool }
  const [testingSourceData, setTestingSourceData] = useState<
    Record<string, { options: { id: any; name: string }[]; loading: boolean }>
  >({});

  useEffect(() => {
    if (testingAgent) {
      const initialConfig: Record<string, any> = {};
      const userProps = Array.isArray(testingAgent.user_properties)
        ? testingAgent.user_properties
        : [];
      const sysProps = Array.isArray(testingAgent.system_properties)
        ? testingAgent.system_properties
        : [];

      userProps.forEach((prop: any) => {
        if (prop && prop.key) {
          // If prop.value equals its own source URL, treat as unset
          const rawVal =
            prop.value !== undefined ? prop.value : prop.default !== undefined ? prop.default : '';
          const isSourceUrl = prop.source && typeof rawVal === 'string' && rawVal === prop.source;
          initialConfig[prop.key] = isSourceUrl ? '' : rawVal;
        }
      });
      sysProps.forEach((prop: any) => {
        if (prop && prop.key) {
          const rawVal =
            prop.value !== undefined ? prop.value : prop.default !== undefined ? prop.default : '';
          const isSourceUrl = prop.source && typeof rawVal === 'string' && rawVal === prop.source;
          initialConfig[prop.key] = isSourceUrl ? '' : rawVal;
        }
      });

      setTestingConfig(initialConfig);

      // Fetch source data for 'choice' or 'source' type props
      const allProps = [...userProps, ...sysProps];
      const sourceProps = allProps.filter(
        (p: any) => p && p.key && (p.source || p.type === 'source'),
      );
      if (sourceProps.length > 0) {
        const newSourceData: Record<
          string,
          { options: { id: any; name: string }[]; loading: boolean }
        > = {};
        sourceProps.forEach((p: any) => {
          newSourceData[p.key] = { options: [], loading: true };
        });
        setTestingSourceData(newSourceData);

        sourceProps.forEach(async (p: any) => {
          const effectiveSource = p.source || (typeof p.value === 'string' ? p.value : '');
          if (!effectiveSource || !effectiveSource.trim()) {
            setTestingSourceData((prev) => ({
              ...prev,
              [p.key]: { options: [], loading: false },
            }));
            return;
          }

          const isUrl = effectiveSource.startsWith('/') || effectiveSource.startsWith('http');
          if (!isUrl) {
            // Static string or JSON list in source property
            const parsed = parseChoiceOptions(effectiveSource);
            const options = parsed.map((opt) => ({ id: opt, name: opt }));
            setTestingSourceData((prev) => ({
              ...prev,
              [p.key]: { options, loading: false },
            }));
            return;
          }

          try {
            const fullUrl = effectiveSource.startsWith('http')
              ? effectiveSource
              : `${BACKEND_URL}${effectiveSource.startsWith('/') ? '' : '/'}${effectiveSource}`;

            /* ==============================================================================
               BLOCK COMMENT: DYNAMIC NODE ENUM SOURCE FETCH WITH CREDENTIALS
               ============================================================================== */
            const res = await fetch(fullUrl, {
              credentials: 'include',
              headers: getHeaders({ 'Content-Type': 'application/json' }),
            });
            if (!res.ok) throw new Error(`Failed to fetch ${effectiveSource}`);
            const json = await res.json();

            // Normalize: handle arrays or envelope objects
            const raw: any[] = Array.isArray(json)
              ? json
              : (json.items ?? json.profiles ?? json.bases ?? json.results ?? json.data ?? []);

            const options = raw.map((item: any) => {
              if (item !== null && typeof item === 'object') {
                const id =
                  item.id ??
                  item.value ??
                  item.key ??
                  item.profile_id ??
                  item.kb_id ??
                  item.name ??
                  item.label ??
                  '';
                const name =
                  item.name ??
                  item.label ??
                  item.title ??
                  item.display_name ??
                  item.profile_name ??
                  String(id);
                return { id, name: String(name || id) };
              }
              return { id: item, name: String(item) };
            });

            setTestingSourceData((prev) => ({
              ...prev,
              [p.key]: { options, loading: false },
            }));
          } catch (err) {
            console.error(`Failed to fetch source for prop ${p.key}:`, err);
            setTestingSourceData((prev) => ({
              ...prev,
              [p.key]: { options: [], loading: false },
            }));
          }
        });
      } else {
        setTestingSourceData({});
      }

      // Pre-fill input_contract template or default empty JSON
      if (testingAgent.input_contract) {
        let schema: Record<string, any> | null = null;
        try {
          schema =
            typeof testingAgent.input_contract === 'string'
              ? JSON.parse(testingAgent.input_contract)
              : (testingAgent.input_contract as Record<string, any>);
        } catch (e) {
          // ignore
        }

        if (schema && Object.keys(schema).length > 0) {
          setTestingInputData('Loading JSON sample...');
          api
            .getJsonSamples(schema)
            .then((sample) => {
              setTestingInputData(JSON.stringify(sample, null, 2));
            })
            .catch((err) => {
              console.error('Failed to load JSON sample from API', err);
              // Fallback
              setTestingInputData(JSON.stringify(schema, null, 2));
            });
        } else {
          setTestingInputData(JSON.stringify({ text: 'Sample prompt text' }, null, 2));
        }
      } else {
        setTestingInputData(JSON.stringify({ text: 'Sample prompt text' }, null, 2));
      }
      setTestingOutput(null);
      setTestingConsoleLogs('Console initialized. Ready to execute test.');
    }
  }, [testingAgent]);

  /* BLOCK COMMENT: Helper to validate JSON input string real-time */
  const getJsonValidationStatus = (inputStr: string): { isValid: boolean; message: string } => {
    const trimmed = (inputStr || '').trim();
    if (!trimmed) {
      return { isValid: true, message: 'Empty Payload' };
    }
    try {
      JSON.parse(trimmed);
      return { isValid: true, message: 'Valid JSON' };
    } catch (e: any) {
      return { isValid: false, message: e.message || 'Invalid JSON syntax' };
    }
  };

  /* BLOCK COMMENT: Synchronize property configuration change into input payload JSON and validate JSON */
  const handlePropConfigChange = (propKey: string, newValue: any) => {
    setTestingConfig((prev) => {
      const nextConfig = { ...prev, [propKey]: newValue };

      // Dynamic sync to testingInputData if it is a valid JSON object
      if (testingInputData && typeof testingInputData === 'string') {
        try {
          const parsed = JSON.parse(testingInputData);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const matchingKey = Object.keys(parsed).find(
              (k) => k === propKey || k.toLowerCase() === propKey.toLowerCase(),
            );
            if (matchingKey) {
              parsed[matchingKey] = newValue;
            } else {
              parsed[propKey] = newValue;
            }
            setTestingInputData(JSON.stringify(parsed, null, 2));
          }
        } catch (e) {
          // Do not overwrite if user is typing custom raw text or invalid JSON
        }
      }

      return nextConfig;
    });
  };

  const handleExecuteTest = async () => {
    if (!testingAgent) return;
    setTestingLoading(true);
    setTestingConsoleLogs('');
    let parsedData: any = testingInputData;
    try {
      parsedData = JSON.parse(testingInputData);
    } catch (e) {
      // Keep as string if not valid JSON
    }

    // Build comprehensive config by sweeping all defined node properties
    const userProps = Array.isArray(testingAgent.user_properties)
      ? testingAgent.user_properties
      : [];
    const sysProps = Array.isArray(testingAgent.system_properties)
      ? testingAgent.system_properties
      : [];
    const allProps = [...userProps, ...sysProps];

    const finalConfig: Record<string, any> = { ...testingConfig };

    allProps.forEach((prop: any) => {
      if (!prop || !prop.key) return;
      const currentVal = testingConfig[prop.key];

      if (currentVal !== undefined && currentVal !== null && currentVal !== '') {
        finalConfig[prop.key] = currentVal;
      } else {
        const rawVal = prop.value !== undefined ? prop.value : prop.default;
        const isSourceUrl = prop.source && typeof rawVal === 'string' && rawVal === prop.source;
        if (rawVal !== undefined && rawVal !== null && !isSourceUrl) {
          finalConfig[prop.key] = rawVal;
        }
      }
    });

    const payload = {
      node_name: testingAgent.name,
      config: finalConfig,
      data: parsedData,
    };

    setTestingConsoleLogs(
      (prev) =>
        prev +
        `\n\n>> EXECUTING [${testingAgent.name}]...\nPayload: ${JSON.stringify(payload, null, 2)}`,
    );

    try {
      const result = await api.testNode(payload);
      setTestingOutput(result);
      setTestingConsoleLogs(
        (prev) =>
          prev +
          `\n\n<< EXECUTION COMPLETED in ${result.latency_ms}ms` +
          `\nStatus: ${result.status}` +
          `\nResponse Data: ${JSON.stringify(result.data, null, 2)}` +
          (result.error_message ? `\nError Message: ${result.error_message}` : '') +
          (result.error_code ? `\nError Code: ${result.error_code}` : '') +
          (result.violations && result.violations.length > 0
            ? `\nViolations: ${JSON.stringify(result.violations, null, 2)}`
            : ''),
      );
    } catch (err: any) {
      setTestingOutput({ status: 'error', error_message: err.message });
      setTestingConsoleLogs((prev) => prev + `\n\n<< EXECUTION FAILED!\nError: ${err.message}`);
    } finally {
      setTestingLoading(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const nodesRes = (await api.getNodes()) as any;
      setAgents(nodesRes.nodes || nodesRes.agents || []);
      const catsRes = await api.getNodesCategories();
      const cats = Array.isArray(catsRes) ? catsRes : catsRes.categories || [];
      const normalizedCats = cats.map((cat: any) =>
        typeof cat === 'string'
          ? { name: cat, label: cat }
          : { ...cat, name: cat.group || cat.name },
      );
      setCategories(normalizedCats);
    } catch (err) {
      console.error('Failed to load nodes catalog data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const nodeTypes = Array.from(new Set(agents.map((a) => a.node_type.toUpperCase())));

  const filteredAgents = agents.filter((agent) => {
    if (filterCategory !== 'all') {
      const catMatches =
        agent.category === filterCategory ||
        categories.find((c) => String(c.id) === String(filterCategory))?.name === agent.category;
      if (!catMatches) return false;
    }
    if (filterType !== 'all') {
      if (agent.node_type.toLowerCase() !== filterType.toLowerCase()) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = agent.name?.toLowerCase().includes(q);
      const matchLabel = agent.label?.toLowerCase().includes(q);
      const matchDesc = agent.description?.toLowerCase().includes(q);
      const matchCat = agent.category?.toLowerCase().includes(q);
      const matchGroup = agent.group?.toLowerCase().includes(q);
      const matchBadge = agent.badge?.toLowerCase().includes(q);
      const matchNodeType = agent.node_type?.toLowerCase().includes(q);
      if (
        !matchName &&
        !matchLabel &&
        !matchDesc &&
        !matchCat &&
        !matchGroup &&
        !matchBadge &&
        !matchNodeType
      ) {
        return false;
      }
    }
    return true;
  });

  const toggleJsonExpanded = (agent: AgentNode) => {
    const agentKey = agent.id?.toString() || agent.name;
    setJsonExpandedState((prev) => ({
      ...prev,
      [agentKey]: !prev[agentKey],
    }));
  };

  const handleSaveCategory = async () => {
    if (!editingCategory) return;
    try {
      if (editingCategory.id) {
        await api.updateCategory(editingCategory.id, editingCategory);
      } else {
        await api.createCategory(editingCategory);
      }
      fetchData();
      setIsCategoryModalOpen(false);
      setEditingCategory(null);
    } catch (error) {
      console.error('Failed to save category:', error);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!confirm('Are you sure you want to delete this category?')) return;
    try {
      await api.deleteCategory(id);
      fetchData();
    } catch (error) {
      console.error('Failed to delete category:', error);
    }
  };

  const openPropModal = (field?: any, isSystem?: boolean) => {
    if (field) {
      const target = isSystem ? 'system' : 'user';
      setPropModal({
        isOpen: true,
        target,
        originalTarget: target,
        sourceIndex: field.sourceIndex ?? -1,
        key: field.key,
        label: field.label || field.key,
        // EPIC-NODE-PROPS-UI-001: normalize type aliases so Field Type <select> matches
        type: (() => {
          const t = String(field.type || 'string').toLowerCase();
          if (TEXTAREA_FIELD_TYPES.includes(t)) return 'textarea';
          if (CHOICE_FIELD_TYPES.includes(t)) return 'choice';
          return field.type || 'string';
        })(),
        defaultValue: Array.isArray(field.default)
          ? field.default.join(', ')
          : (field.default ?? ''),
        value: Array.isArray(field.value) ? field.value.join(', ') : (field.value ?? ''),
        description: field.description || '',
        source: field.source || '',
        multiple: !!field.multiple,
        options: Array.isArray(field.options) ? field.options.join(', ') : '',
      });
      setIsEditingProp(true);
    } else {
      setPropModal({
        isOpen: true,
        target: 'user',
        originalTarget: 'user',
        sourceIndex: -1,
        key: '',
        label: '',
        type: 'string',
        defaultValue: '',
        value: '',
        description: '',
        source: '',
        multiple: false,
        options: '',
      });
      setIsEditingProp(false);
    }
  };

  const handleSavePropFromModal = () => {
    if (!propModal.key || !editingAgent) return;

    setEditingAgent((prev) => {
      if (!prev) return null;

      const isUser = propModal.target === 'user';
      const userProps = propertyEntriesFromValue(prev.user_properties);
      const sysProps = propertyEntriesFromValue(prev.system_properties);
      // EPIC-NODE-PROPS-UI-001: persist choice options; multi-select values stored as arrays
      const isChoice = CHOICE_FIELD_TYPES.includes(String(propModal.type).toLowerCase());
      const modalOptions = isChoice ? parseChoiceOptions(propModal.options) : [];
      const toStored = (v: any) =>
        isChoice && propModal.multiple && typeof v === 'string' ? parseChoiceOptions(v) : v;
      const nextEntry: PropertyEntry = {
        key: propModal.key,
        label: propModal.label || propModal.key,
        type: propModal.type || 'string',
        value: toStored(propModal.value),
        default: toStored(propModal.defaultValue),
        description: propModal.description || '',
        source: propModal.source || undefined,
        multiple: propModal.multiple || undefined,
        options: modalOptions.length ? modalOptions : undefined,
      };

      if (isEditingProp && propModal.sourceIndex >= 0) {
        const originalProps = propModal.originalTarget === 'user' ? userProps : sysProps;
        originalProps.splice(propModal.sourceIndex, 1);
      }

      if (isUser) {
        userProps.push(nextEntry);
      } else {
        sysProps.push(nextEntry);
      }

      return {
        ...prev,
        user_properties: propertyEntriesToJsonStrings(userProps),
        system_properties: propertyEntriesToJsonStrings(sysProps),
      };
    });
    setPropModal((prev) => ({ ...prev, isOpen: false }));
  };

  const updateProperty = (row: PropertyRow, value: any) => {
    setEditingAgent((prev) => {
      if (!prev) return null;
      const userProps = propertyEntriesFromValue(prev.user_properties);
      const sysProps = propertyEntriesFromValue(prev.system_properties);
      const entries = row.category === 'user' ? userProps : sysProps;

      if (!entries[row.sourceIndex]) return prev;
      entries[row.sourceIndex] = { ...entries[row.sourceIndex], value };

      return {
        ...prev,
        user_properties: propertyEntriesToJsonStrings(userProps),
        system_properties: propertyEntriesToJsonStrings(sysProps),
      };
    });
  };

  const updateInputContract = (updater: (contract: FlatInputContract) => FlatInputContract) => {
    setEditingAgent((prev) => {
      if (!prev) return null;
      const currentContract = contractFromValue(prev.input_contract);
      return {
        ...prev,
        input_contract: cleanInputContract(updater(currentContract)),
      };
    });
  };

  const handleGeneratedContract = (schema: any) => {
    setEditingAgent((prev) => {
      if (!prev) return null;

      if (contractGenerator.type === 'input') {
        return {
          ...prev,
          input_contract: cleanInputContract(contractFromValue(schema)),
        };
      }

      return {
        ...prev,
        output_contract: schema,
      };
    });
  };

  /* ==============================================================================
     BLOCK COMMENT: VALUE-ONLY NODE PROPERTY SAVE (MANIFEST SOT ENFORCEMENT)
     Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
     Description:
         Contract saving and property schema mutations are disabled for all users
         (including system_admin and tenant_admin). `handleSaveNode` persists ONLY
         property values for existing manifest-defined keys via `configureCustomerNode`.
     ============================================================================== */
  // const handleSaveInputContract = async () => { ... disabled: manifest.json is SOT ... };

  const handleSaveNode = async () => {
    if (!editingAgent) return;
    if (editingAgent.is_enabled === false) {
      alert('This node is locked and cannot be configured because it has been disabled.');
      return;
    }

    try {
      const overrides: Record<string, any> = {};
      const userProps = propertyEntriesFromValue(editingAgent.user_properties);
      const sysProps = propertyEntriesFromValue(editingAgent.system_properties);

      // EPIC-LLM-001: Block saving if any compulsory property (e.g. system_prompt, user_prompt,
      // llm_profile_id) editable by the current role is empty.
      const missingFields: string[] = [];
      const checkRequired = (entry: any, isSystem: boolean) => {
        if (!entry?.required) return;
        if (isSystem && userRole !== 'system_admin' && !entry.tenant_editable) return;
        // Preserve explicit empty string "" entered by the admin rather than snapping back to entry.default
        const rawVal =
          entry.value !== undefined && entry.value !== null ? entry.value : entry.default;
        if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
          if (entry.key === 'system_prompt') {
            missingFields.push(
              'System Prompt is compulsory — please define what the role of this node is.',
            );
          } else if (entry.key === 'user_prompt') {
            missingFields.push('User Prompt is compulsory when configuring this node.');
          } else if (entry.key === 'llm_profile_id') {
            missingFields.push(
              'LLM Profile is compulsory to bind this node to an approved server and model.',
            );
          } else {
            missingFields.push(`${entry.label || entry.key} is compulsory and cannot be empty.`);
          }
        }
      };

      sysProps.forEach((entry: any) => checkRequired(entry, true));
      userProps.forEach((entry: any) => checkRequired(entry, false));

      if (missingFields.length > 0) {
        alert(missingFields.join('\n'));
        return;
      }

      [...sysProps, ...userProps].forEach((entry: any) => {
        if (entry.key && entry.key !== '__base_node__') {
          const nextVal =
            entry.value !== undefined && entry.value !== null ? entry.value : entry.default;
          if (nextVal !== '••••••••') {
            overrides[entry.key] = nextVal;
          }
        }
      });

      await api.configureCustomerNode(
        editingAgent.name,
        {
          properties: overrides,
        },
        customerId || undefined,
      );

      fetchData();
      setEditingAgent(null);
    } catch (error: any) {
      console.error('Failed to save node property values:', error);
      const detail =
        error?.response?.data?.detail || error?.message || 'Failed to save node property values.';
      alert(detail);
    }
  };

  /* ==============================================================================
     BLOCK COMMENT: TENANT NODE CLONING HANDLERS (EPIC-PROPS-CONTRACT-001 / STORY-PROPS-002)
     ============================================================================== */
  const openCloneModal = (agent: AgentNode) => {
    const userProps = propertyEntriesFromValue(agent.user_properties);
    const sysProps = propertyEntriesFromValue(agent.system_properties);
    const initialProps: Record<string, any> = {};
    const initialScopes: Record<string, 'user' | 'system'> = {};
    sysProps.forEach((p) => {
      if (p.key && p.key !== '__base_node__') {
        initialProps[p.key] = p.value !== undefined && p.value !== '' ? p.value : (p.default ?? '');
        initialScopes[p.key] = 'system';
      }
    });
    userProps.forEach((p) => {
      if (p.key && p.key !== '__base_node__') {
        initialProps[p.key] = p.value !== undefined && p.value !== '' ? p.value : (p.default ?? initialProps[p.key] ?? '');
        initialScopes[p.key] = 'user';
      }
    });
    const baseLabel = (agent.label || agent.name || 'Node').trim();
    const defaultLabel = `${baseLabel} - Copy`;
    const defaultSlug = `${agent.name}_copy`.toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
    setCloneModal({
      isOpen: true,
      baseAgent: agent,
      label: defaultLabel,
      name: defaultSlug,
      description: agent.description || '',
      properties: initialProps,
      propertyScopes: initialScopes,
      saving: false,
    });
  };

  const handleCloneNode = async () => {
    if (!cloneModal.baseAgent || !cloneModal.name.trim() || !cloneModal.label.trim()) {
      alert('Please provide both Display Label and Node Identifier.');
      return;
    }
    setCloneModal((prev) => ({ ...prev, saving: true }));
    try {
      const baseUserProps = propertyEntriesFromValue(cloneModal.baseAgent.user_properties);
      const baseSysProps = propertyEntriesFromValue(cloneModal.baseAgent.system_properties);
      const mergedByKey = new Map<string, PropertyEntry>();
      baseSysProps.forEach((p) => {
        if (p.key && p.key !== '__base_node__') mergedByKey.set(p.key, { ...p });
      });
      baseUserProps.forEach((p) => {
        if (p.key && p.key !== '__base_node__') mergedByKey.set(p.key, { ...mergedByKey.get(p.key), ...p });
      });

      const nextUserProps: PropertyEntry[] = [];
      const nextSysProps: PropertyEntry[] = [];
      mergedByKey.forEach((entry, key) => {
        const val = cloneModal.properties[key] !== undefined ? cloneModal.properties[key] : (entry.value ?? entry.default ?? '');
        const updatedEntry: PropertyEntry = {
          ...entry,
          value: val,
          default: val,
        };
        const scope = cloneModal.propertyScopes[key] || 'user';
        if (scope === 'system') {
          nextSysProps.push(updatedEntry);
        } else {
          nextUserProps.push(updatedEntry);
        }
      });

      await api.cloneCustomerNode(
        {
          base_node_name: cloneModal.baseAgent.name,
          name: cloneModal.name.trim(),
          label: cloneModal.label.trim(),
          description: cloneModal.description,
          properties: cloneModal.properties,
          user_properties: propertyEntriesToJsonStrings(nextUserProps),
          system_properties: propertyEntriesToJsonStrings(nextSysProps),
          input_contract: cloneModal.baseAgent.input_contract,
          output_contract: cloneModal.baseAgent.output_contract,
        },
        customerId || undefined,
      );
      setCloneModal({
        isOpen: false,
        baseAgent: null,
        label: '',
        name: '',
        description: '',
        properties: {},
        propertyScopes: {},
        saving: false,
      });
      fetchData();
    } catch (err: any) {
      alert(err?.message || 'Failed to clone node.');
      setCloneModal((prev) => ({ ...prev, saving: false }));
    }
  };

  const [deleteWarning, setDeleteWarning] = useState<{
    isOpen: boolean;
    nodeName: string;
    workflows: { id: string; name: string }[];
  }>({
    isOpen: false,
    nodeName: '',
    workflows: [],
  });

  const isProtectedNode = (agent: Pick<AgentNode, 'name' | 'is_protected' | 'available_for_end_user'>) =>
    Boolean(agent.is_protected || agent.name === 'base_node' || agent.available_for_end_user === false);

  const handleDeleteNode = async (nodeName: string, force: boolean = false) => {
    const targetNode = agents.find((a) => a.name === nodeName);
    if (targetNode && isProtectedNode(targetNode)) {
      alert(`Node "${nodeName}" is protected and cannot be deleted.`);
      return;
    }
    if (
      !force &&
      !confirm(
        `Are you sure you want to delete the node "${nodeName}"? This action cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      await api.deleteNode(nodeName, force);
      alert(`Node "${nodeName}" deleted successfully.`);
      fetchData();
    } catch (error: any) {
      console.error('Failed to delete node:', error);
      if (error.detail && error.detail.error_code === 'NODE_IN_USE') {
        setDeleteWarning({
          isOpen: true,
          nodeName,
          workflows: error.detail.workflows || [],
        });
      } else {
        alert(error.message || 'Failed to delete node.');
      }
    }
  };

  const renderValueInput = (field: PropertyRow, value: any, forceDisabled = false) => {
    const handleValChange = (v: any) => updateProperty(field, v);
    const commonClasses =
      'w-full bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 text-sm text-black';

    // Preserve explicit empty string "" when admin clears a field so the input never snaps back to field.default.
    // Only fall back to field.default when value is undefined or null.
    const displayValue = value !== undefined && value !== null ? value : field.default;
    const fieldTypeLc = String(field.type || '').toLowerCase();
    const isDisabled = forceDisabled;

    if (field.type === 'password' || field.type?.toLowerCase().includes('secret')) {
      return (
        <input
          type="password"
          className={`${commonClasses} text-black`}
          value={String(displayValue ?? '')}
          placeholder="••••••••"
          autoComplete="new-password"
          onChange={(e) => handleValChange(e.target.value)}
          disabled={isDisabled}
        />
      );
    }

    if (field.type === 'source') {
      return (
        <AdminSourceSelect
          sourceUrl={field.source || ''}
          value={String(displayValue ?? '')}
          disabled={isDisabled}
          placeholder={`Select ${field.label || field.key}...`}
          onChange={handleValChange}
        />
      );
    }

    if (field.type === 'boolean') {
      return (
        <select
          className={`${commonClasses} text-black`}
          value={String(displayValue ?? false)}
          onChange={(e) => handleValChange(e.target.value === 'true')}
          disabled={isDisabled}
        >
          <option value="true">True</option>
          <option value="false">False</option>
        </select>
      );
    }

    if (field.type === 'number') {
      return (
        <input
          type="number"
          className={`${commonClasses} text-black`}
          value={displayValue ?? 0}
          onChange={(e) => handleValChange(Number(e.target.value))}
          disabled={isDisabled}
        />
      );
    }

    if (TEXTAREA_FIELD_TYPES.includes(fieldTypeLc)) {
      return (
        <textarea
          className={`${commonClasses} text-black min-h-[60px] resize-y font-mono text-xs`}
          value={String(displayValue ?? '')}
          placeholder={field.placeholder || 'Multiline content...'}
          autoComplete="off"
          onChange={(e) => handleValChange(e.target.value)}
          disabled={isDisabled}
        />
      );
    }

    // EPIC-NODE-PROPS-UI-001: choice/select -> <select> (single) or inline checkbox list (multi)
    if (CHOICE_FIELD_TYPES.includes(fieldTypeLc)) {
      const opts = parseChoiceOptions(field.options);
      if (field.multiple) {
        return (
          <div className="w-full font-sans">
            <ChoiceCheckboxList
              accent="purple"
              options={opts}
              selected={toSelectedList(displayValue)}
              disabled={isDisabled}
              onChange={(next) => handleValChange(next)}
            />
          </div>
        );
      }
      const strVal = isEmptyVal(displayValue) ? '' : String(displayValue);
      const selectOpts = strVal && !opts.includes(strVal) ? [strVal, ...opts] : opts;
      return (
        <select
          className={`${commonClasses} text-black cursor-pointer`}
          value={strVal || selectOpts[0] || ''}
          onChange={(e) => handleValChange(e.target.value)}
          disabled={isDisabled}
        >
          {selectOpts.length === 0 && <option value="">No options configured</option>}
          {selectOpts.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (field.multiple || field.type === 'list') {
      return (
        <input
          className={`${commonClasses} text-black`}
          value={Array.isArray(displayValue) ? displayValue.join(', ') : String(displayValue ?? '')}
          placeholder="val1, val2, val3..."
          onChange={(e) =>
            handleValChange(
              e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            )
          }
          disabled={isDisabled}
        />
      );
    }

    return (
      <input
        className={`${commonClasses} text-black`}
        value={
          typeof displayValue === 'object'
            ? JSON.stringify(displayValue)
            : String(displayValue ?? '')
        }
        placeholder="Enter value..."
        autoComplete="off"
        onChange={(e) => handleValChange(e.target.value)}
        disabled={isDisabled}
      />
    );
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-gray-400 text-sm font-medium">
        Loading nodes catalog...
      </div>
    );
  }

  return (
    <>
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Box className="h-5 w-5 text-gray-400" />
              <h2 className="text-xl font-semibold text-black">Nodes Catalog Registry</h2>
            </div>
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('base')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  activeTab === 'base'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-gray-600 hover:text-black'
                }`}
              >
                Base Nodes ({agents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('configs')}
                className={`rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  activeTab === 'configs'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-gray-600 hover:text-black'
                }`}
              >
                Node Configs ({tenantConfigs.length})
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Search Bar */}
            <div className="relative flex items-center">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search nodes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-8 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-black placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm w-48 sm:w-64"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Base-node filter when viewing Node Configs */}
            {activeTab === 'configs' ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-500 uppercase">Base Node:</span>
                  <select
                    value={configBaseNodeFilter}
                    onChange={(e) => setConfigBaseNodeFilter(e.target.value)}
                    className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-black focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
                  >
                    <option value="all">All Base Nodes</option>
                    {Array.from(new Set(tenantConfigs.map((c) => c.base_node_name))).map((bn) => (
                      <option key={`cfg-bn-${bn}`} value={bn}>
                        {bn}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCreateConfigDrawer(
                      configBaseNodeFilter !== 'all' ? configBaseNodeFilter : null,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Tier-1 Config
                </button>
              </>
            ) : (
              <>
                {/* Category Dropdown Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-500 uppercase">Category:</span>
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-black focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((cat, idx) => (
                      <option
                        key={`filter-cat-${cat.id ?? ''}-${cat.name ?? ''}-${idx}`}
                        value={cat.id ? String(cat.id) : cat.name}
                      >
                        {cat.label || cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Type Dropdown Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-500 uppercase">Type:</span>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-black focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
                  >
                    <option value="all">All Types</option>
                    <option value="default">Default</option>
                    <option value="trigger">Trigger</option>
                    <option value="tool">Tool</option>
                    <option value="node">Node</option>
                    {nodeTypes
                      .filter((t) => !['DEFAULT', 'TRIGGER', 'TOOL', 'NODE'].includes(t))
                      .map((t) => (
                        <option key={`filter-type-${t}`} value={t.toLowerCase()}>
                          {t}
                        </option>
                      ))}
                  </select>
                </div>
              </>
            )}

            {/* ==============================================================
                BLOCK COMMENT: DISABLED "+ ADD NEW NODE" BUTTON
                Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                Description:
                    Node creation is strictly governed by manifest.json files
                    in built-in or shared plugin directories.
               ============================================================== */}
            {/* {!customerId && (
              <button onClick={() => setEditingAgent(...)}>+ Add New Node</button>
            )} */}
          </div>
        </div>

        {activeTab === 'configs' ? (
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Name / Slug
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Base Node
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Mode
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">
                    Tools
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">
                    Status
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tenantConfigsQuery.isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-gray-500">
                      Loading Node Configs...
                    </td>
                  </tr>
                ) : filteredTenantConfigs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">
                      No Tier-1 Node Configs found. Use &quot;+ Create Tier-1 Config&quot; or the
                      &quot;+&quot; icon on any Base Node row.
                    </td>
                  </tr>
                ) : (
                  filteredTenantConfigs.map((cfg) => (
                    <tr key={cfg.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex flex-col text-xs">
                          <span className="font-bold text-black">{cfg.name}</span>
                          <span className="font-mono text-gray-500">{cfg.slug}</span>
                          {cfg.description && (
                            <span className="text-gray-600 line-clamp-1 mt-0.5">
                              {cfg.description}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-gray-700">
                        {cfg.base_node_name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            cfg.resource_mode === 'RUNNABLE'
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}
                        >
                          {cfg.resource_mode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-gray-700">
                        {cfg.child_tool_count ?? 0}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            cfg.is_enabled
                              ? 'bg-green-50 text-green-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {cfg.is_enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditConfigDrawer(cfg.id)}
                          className="p-1 rounded text-primary hover:bg-blue-50 cursor-pointer"
                          title="Edit Tier-1 Config"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Label
                </th>
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Name (ID) / Version
                </th>
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  JSON Definition
                </th>
                {userRole === 'system_admin' && (
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">
                    Tenant Admin
                  </th>
                )}
                {userRole === 'system_admin' && (
                  <th
                    className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center"
                    title="Global flag: whether this node is available to designers in Workflow Builder and Studio Tools"
                  >
                    End User
                  </th>
                )}
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">
                  User
                </th>
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">
                  Allow Testing
                </th>
                <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredAgents.map((agent, idx) => {
                const agentKey = agent.id?.toString() || agent.name;

                return (
                  <tr
                    key={agent.id ? `node-${agent.id}` : `node-${agent.name}-${idx}`}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border shadow-sm"
                          style={{
                            borderColor:
                              agent.color && agent.color.length === 7
                                ? `${agent.color}40`
                                : '#e5e7eb',
                            backgroundColor:
                              agent.color && agent.color.length === 7
                                ? `${agent.color}10`
                                : '#f9fafb',
                            color: agent.color || '#6b7280',
                          }}
                        >
                          {renderNodeIcon(agent.icon, agent.color || '#6b7280', {
                            className: 'h-4 w-4',
                            fallbackIcon: IconMap.box || IconMap.bot,
                          })}
                        </div>
                        <div className="flex flex-col text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-black">
                              {agent.label || agent.name}
                            </span>
                            {(configCountByBaseNode[agent.name] ?? 0) > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfigBaseNodeFilter(agent.name);
                                  setActiveTab('configs');
                                }}
                                className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer"
                                title={`View ${configCountByBaseNode[agent.name]} Tier-1 config(s) for ${agent.name}`}
                              >
                                {configCountByBaseNode[agent.name]}{' '}
                                {configCountByBaseNode[agent.name] === 1 ? 'config' : 'configs'}
                              </button>
                            )}
                            {isProtectedNode(agent) && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant border border-outline-variant"
                                title="Protected from deletion"
                              >
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                Protected
                              </span>
                            )}
                          </div>
                          {agent.sub_label && (
                            <span className="text-xs text-primary font-medium mt-0.5">
                              {agent.sub_label}
                            </span>
                          )}
                          <p className="text-xs text-gray-900 line-clamp-2 mt-0.5">
                            {agent.description || 'No description.'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <span className="text-xs text-gray-700 font-mono">{agent.name}</span>
                        <span className="text-[10px] text-gray-400 font-mono mt-0.5">
                          v{agent.version}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-bold uppercase ${
                          agent.node_type.toLowerCase() === 'trigger'
                            ? 'bg-success-container-50 text-green-700 border border-green-100'
                            : 'bg-amber-50 text-amber-700 border border-amber-100'
                        }`}
                      >
                        {agent.node_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleJsonExpanded(agent)}
                        className="inline-flex items-center gap-1 text-primary hover:text-blue-800 font-medium text-xs whitespace-nowrap cursor-pointer"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                        {jsonExpandedState[agentKey] ? 'Hide Definition' : 'Show Definition'}
                      </button>
                      <div
                        className={`w-full max-w-xs overflow-hidden rounded-lg bg-gray-950 font-mono text-emerald-400 shadow-inner transition-all duration-300 ${
                          jsonExpandedState[agentKey]
                            ? 'max-h-64 p-3 mt-2 overflow-auto opacity-100'
                            : 'max-h-0 p-0 opacity-0'
                        }`}
                      >
                        <pre className="text-[10px]">
                          {JSON.stringify(
                            {
                              properties: agent.user_properties,
                              system_properties: agent.system_properties,
                              input_contract: agent.input_contract,
                              output_contract: agent.output_contract,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </div>
                    </td>
                    {/* EPIC-PROPS-CONTRACT-001: Tenant Admin (is_enabled) and User (show_in_palette) visibility columns */}
                    {userRole === 'system_admin' && (
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={agent.is_enabled !== false}
                          onChange={async (e) => {
                            try {
                              const nextVal = e.target.checked;
                              await api.configureCustomerNode(
                                agent.name,
                                { fieldname: 'is_enabled', value: nextVal },
                                customerId || undefined,
                              );
                              fetchData();
                            } catch (err: any) {
                              alert('Failed to update Tenant Admin visibility: ' + err.message);
                            }
                          }}
                          className="rounded border-gray-300 text-blue-600 h-4 w-4 cursor-pointer"
                          title="Visible / Allowed for Tenant Admin"
                        />
                      </td>
                    )}
                    {/* STORY-NODE-VISIBILITY-001: System Admin global end-user/designer availability toggle */}
                    {userRole === 'system_admin' && (
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Available for end users: ${agent.label || agent.name}`}
                          checked={agent.available_for_end_user !== false}
                          onChange={async (e) => {
                            try {
                              const nextVal = e.target.checked;
                              await api.configureCustomerNode(
                                agent.name,
                                { fieldname: 'available_for_end_user', value: nextVal },
                                customerId || undefined,
                              );
                              fetchData();
                            } catch (err: any) {
                              alert('Failed to update End User availability: ' + err.message);
                            }
                          }}
                          className="rounded border-gray-300 text-primary h-4 w-4 cursor-pointer"
                          title="Available for end users / designers in Workflow Builder and Studio Tools"
                        />
                      </td>
                    )}
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={agent.show_in_palette !== false}
                        onChange={async (e) => {
                          try {
                            const nextVal = e.target.checked;
                            await api.configureCustomerNode(
                              agent.name,
                              { fieldname: 'show_in_palette', value: nextVal },
                              customerId || undefined,
                            );
                            fetchData();
                          } catch (err: any) {
                            alert('Failed to update User palette visibility: ' + err.message);
                          }
                        }}
                        className="rounded border-gray-300 text-blue-600 h-4 w-4 cursor-pointer"
                        title="Visible to Workflow Designer / User in Canvas Palette"
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={agent.allow_node_testing === true}
                        onChange={async (e) => {
                          try {
                            const nextVal = e.target.checked;
                            await api.configureCustomerNode(
                              agent.name,
                              { fieldname: 'allow_node_testing', value: nextVal },
                              customerId || undefined,
                            );
                            fetchData();
                          } catch (err: any) {
                            alert('Failed to toggle node testing: ' + err.message);
                          }
                        }}
                        className="rounded border-gray-300 text-primary h-4 w-4 cursor-pointer"
                        title="Toggle Isolated Node Testing (Debug Mode)"
                      />
                    </td>
                    <td className="px-4 py-3 text-right min-w-[100px]">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (agent.is_enabled === false) return;
                            openCreateConfigDrawer(agent.name);
                          }}
                          disabled={agent.is_enabled === false}
                          className={`p-1 rounded transition-colors ${
                            agent.is_enabled === false
                              ? 'text-gray-300 cursor-not-allowed'
                              : 'text-primary hover:bg-primary/5 cursor-pointer'
                          }`}
                          title="Create Tier-1 Config from this Base Node"
                          aria-label={`Create Tier-1 Config for ${agent.label || agent.name}`}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (agent.is_enabled === false) return;
                            setTestingAgent({ ...agent });
                          }}
                          disabled={agent.is_enabled === false}
                          className={`p-1 rounded transition-colors ${
                            agent.is_enabled === false
                              ? 'text-gray-300 cursor-not-allowed'
                              : 'text-primary hover:bg-primary/5 cursor-pointer'
                          }`}
                          title="Test Node directly"
                        >
                          <FlaskRound className="h-4 w-4" />
                        </button>
                        {/* ======================================================
                            BLOCK COMMENT: DISABLED COPY / CLONE NODE BUTTON
                            Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                            Description:
                                Node cloning/copying from Admin Panel is parked in
                                favor of shared plugin directories + manifest.json.
                           ====================================================== */}
                        {/* <button
                          onClick={() => {
                            if (agent.is_enabled === false) return;
                            openCloneModal(agent);
                          }}
                          title="Clone / Create Named Node Configuration"
                        >
                          <Copy className="h-4 w-4" />
                        </button> */}
                        <button
                          onClick={() => {
                            if (agent.is_enabled === false) return;
                            setEditingAgent({ ...agent });
                          }}
                          disabled={agent.is_enabled === false}
                          className={`p-1 rounded transition-colors ${
                            agent.is_enabled === false
                              ? 'text-gray-300 cursor-not-allowed'
                              : 'text-primary hover:bg-blue-50 cursor-pointer'
                          }`}
                          title="Configure Node Property Values"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {/* ======================================================
                            BLOCK COMMENT: DISABLED DELETE NODE BUTTON ON NODE LIST
                            Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                            Description:
                                Node lifecycle is governed by manifest.json files;
                                UI node deletion from catalog list is disabled.
                           ====================================================== */}
                        {/* <button onClick={() => handleDeleteNode(agent.name)}>
                          <Trash2 className="h-4 w-4" />
                        </button> */}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredAgents.length === 0 && (
                <tr>
                  <td
                    colSpan={userRole === 'system_admin' ? 9 : 7}
                    className="px-4 py-8 text-center text-sm text-gray-500"
                  >
                    No nodes found matching search filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        )}
      </section>

      <StudioResourceDrawer
        open={configDrawerOpen}
        onClose={() => {
          setConfigDrawerOpen(false);
          setConfigDrawerResourceId(null);
          setConfigDrawerBaseNode(null);
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'resources'] });
        }}
        resourceId={configDrawerResourceId}
        initialBaseNodeName={configDrawerBaseNode}
        baseTools={studioBaseTools}
        categories={studioCategories}
        customerId={customerId ? String(customerId) : null}
      />

      {/* Edit Agent/Node Modal */}
      {editingAgent && (
        <div className="fixed max-w-full inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="flex h-[90vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b bg-gray-50 px-4 py-3">
              <div className="flex flex-col">
                <h3 className="text-xl font-bold font-mono text-black">
                  {customerId
                    ? `${editingAgent.name}`
                    : editingAgent.id
                      ? 'Edit Node Registry'
                      : 'Create New Node Type'}
                </h3>
                <p className="text-xs text-gray-500 font-mono uppercase mt-0.5">
                  {editingAgent.id
                    ? `${editingAgent.name} v${editingAgent.version || '1.0.0'}`
                    : 'New Registry Entry'}
                </p>
              </div>
              <button
                onClick={() => setEditingAgent(null)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-8 space-y-10">
              {/* ==============================================================
                  BLOCK COMMENT: READ-ONLY MANIFEST METADATA HEADER FIELDS
                  Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                  Description:
                      Node metadata, property schemas, and contracts are locked
                      to manifest.json for all users. Only property values are
                      editable below.
                 ============================================================== */}
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    Display Label
                  </label>
                  <input
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.label || ''}
                    disabled={true}
                    readOnly
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    Node Category
                  </label>
                  <select
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.category || ''}
                    disabled={true}
                  >
                    {categories.map((cat, idx) => (
                      <option key={`opt-${cat.id ?? ''}-${cat.name ?? ''}-${idx}`} value={cat.id}>
                        {cat.label || cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    Sub Label
                  </label>
                  <input
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.sub_label || ''}
                    disabled={true}
                    readOnly
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    Node Type
                  </label>
                  <input
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.node_type || ''}
                    disabled={true}
                    readOnly
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    UI Group
                  </label>
                  <input
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.group || ''}
                    disabled={true}
                    readOnly
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    Icon Name (Lucide)
                  </label>
                  <input
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.icon || ''}
                    disabled={true}
                    readOnly
                  />
                </div>
                <div className="col-span-2 space-y-2">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-tight">
                    Description
                  </label>
                  <textarea
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 h-20 text-sm text-gray-600 bg-gray-50 cursor-not-allowed"
                    value={editingAgent.description || ''}
                    disabled={true}
                    readOnly
                  />
                </div>
              </div>

              {/* Property Registry — Value-Only Configuration */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <div>
                    <h4 className="font-bold text-black flex items-center gap-2">
                      Property Registry
                      <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-gray-600 border border-gray-200">
                        <Lock className="h-3 w-3" /> Schema Locked to manifest.json
                      </span>
                    </h4>
                    <p className="text-xs text-gray-500">
                      Configure values for existing User and System properties. Adding, deleting, or changing property definitions requires a manifest.json version update.
                    </p>
                  </div>
                  {/* ==========================================================
                      BLOCK COMMENT: DISABLED "+ ADD PROPERTY" BUTTON
                      Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                      Description:
                          Adding new properties from UI is disabled for all users;
                          new properties arrive strictly via manifest.json updates.
                     ========================================================== */}
                  {/* {userRole === 'system_admin' && (
                    <button onClick={() => openPropModal()}>+ Add Property</button>
                  )} */}
                </div>

                <div className="overflow-hidden rounded-xl border border-gray-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Property Name (Key)</th>
                        <th className="px-4 py-3">UI Label</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Value</th>
                        {/* Disabled: Delete property Actions column removed (EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001) */}
                        {/* {userRole === 'system_admin' && <th className="px-4 py-3 text-right">Actions</th>} */}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {(() => {
                        const userProps = propertyEntriesFromValue(editingAgent.user_properties);
                        const sysProps = propertyEntriesFromValue(editingAgent.system_properties);
                        const userKeySet = new Set(userProps.map((p) => p.key));

                        const visibleSysProps = sysProps
                          .map((prop, sourceIndex) => ({
                            ...prop,
                            label: prop.label || prop.key,
                            type: prop.type || 'string',
                            category: 'system' as const,
                            sourceIndex,
                          }))
                          .filter(
                            (row) =>
                              (userRole === 'system_admin' || !row.secret_to_non_admin) &&
                              (userRole === 'system_admin' || !userKeySet.has(row.key)),
                          );

                        const rows: PropertyRow[] = [
                          ...userProps.map((prop, sourceIndex) => ({
                            ...prop,
                            label: prop.label || prop.key,
                            type: prop.type || 'string',
                            category: 'user' as const,
                            sourceIndex,
                          })),
                          ...visibleSysProps,
                        ];

                        return rows.map((row, idx) => (
                          <tr
                            key={`unified-row-${idx}`}
                            className="group hover:bg-gray-50 transition-colors"
                            /* Disabled: Row click property schema modal removed (EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001) */
                          >
                            <td className="px-4 py-3">
                              {/* Disabled: USER <-> SYSTEM scope toggle removed; manifest.json owns scope (EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001) */}
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                  row.category === 'user'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {row.category === 'user' ? 'USER' : 'SYSTEM'}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-black">{row.key}</td>
                            <td className="px-4 py-3 text-gray-600">
                              <div className="font-semibold text-sm flex items-center gap-1.5">
                                <span>{row.label}</span>
                                {row.required && (
                                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-200">
                                    Required *
                                  </span>
                                )}
                              </div>
                              {row.description && (
                                <div className="text-xs text-gray-405 italic mt-0.5">
                                  {row.description}
                                </div>
                              )}
                              {row.key === 'system_prompt' &&
                                !String(row.value !== undefined && row.value !== null ? row.value : (row.default ?? '')).trim() && (
                                  <div className="text-xs text-amber-700 font-medium mt-1">
                                    Please provide a System Prompt describing what the role of this node is.
                                  </div>
                                )}
                              {row.key === 'user_prompt' &&
                                !String(row.value !== undefined && row.value !== null ? row.value : (row.default ?? '')).trim() && (
                                  <div className="text-xs text-amber-700 font-medium mt-1">
                                    User Prompt is compulsory when configuring this node.
                                  </div>
                                )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[10px] font-mono text-gray-400">
                                {row.type}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {renderValueInput(
                                row,
                                row.value,
                                row.key === '__base_node__' ||
                                  (row.category === 'system' &&
                                    userRole !== 'system_admin' &&
                                    !row.tenant_editable),
                              )}
                            </td>
                            {/* ==================================================
                                BLOCK COMMENT: DISABLED DELETE PROPERTY BUTTON
                                Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                                Description:
                                    Deleting properties from Node Properties Panel
                                    is disabled; users can only set property values.
                               ================================================== */}
                            {/* {userRole === 'system_admin' && (
                              <td className="px-4 py-3 text-right">
                                <button><Trash2 className="h-4 w-4" /></button>
                              </td>
                            )} */}
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ==============================================================
                  BLOCK COMMENT: READ-ONLY INPUT & OUTPUT CONTRACTS (MANIFEST SOT)
                  Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
                  Description:
                      Changing input_contract or output_contract is disabled for
                      all users (including system_admin and tenant_admin).
                      Contracts are displayed strictly read-only from manifest.json.
                 ============================================================== */}
              <div className="grid grid-cols-2 gap-6 pt-4 border-t">
                <div className="col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-black flex items-center gap-2">
                        Input Contract
                        <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-gray-600 border border-gray-200">
                          <Lock className="h-3 w-3" /> Read-Only
                        </span>
                      </h4>
                      <p className="text-xs text-gray-500">
                        Execution input parameters defined by node manifest.json.
                      </p>
                    </div>
                    {/* Disabled: "+ Add Rule" and "Generate from JSON" buttons removed (EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001) */}
                  </div>

                  {(() => {
                    const currentInputContract = contractFromValue(editingAgent.input_contract);
                    return currentInputContract.rules.length > 0 ? (
                      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-50/50">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 font-bold text-gray-600 border-b">
                            <tr>
                              <th className="px-3 py-2">Field Name</th>
                              <th className="px-3 py-2">Type</th>
                              <th className="px-3 py-2 text-center">Req</th>
                              <th className="px-3 py-2">Allowed Values</th>
                              <th className="px-3 py-2">Default Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {currentInputContract.rules.map((rule, ruleIdx) => (
                              <tr key={ruleIdx}>
                                <td className="px-3 py-2 font-mono text-xs text-black">
                                  {rule.field_name || '-'}
                                </td>
                                <td className="px-3 py-2 font-mono text-xs text-gray-600">
                                  {rule.field_type || 'string'}
                                </td>
                                <td className="px-3 py-2 text-center text-xs font-semibold text-gray-700">
                                  {rule.required ? 'Yes' : 'No'}
                                </td>
                                <td className="px-3 py-2 font-mono text-xs text-gray-600">
                                  {Array.isArray(rule.allowed_values) && rule.allowed_values.length > 0
                                    ? rule.allowed_values.join(', ')
                                    : '-'}
                                </td>
                                <td className="px-3 py-2 font-mono text-xs text-gray-600">
                                  {rule.default !== undefined && rule.default !== null && rule.default !== ''
                                    ? String(rule.default)
                                    : '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null;
                  })()}

                  <div className="flex gap-3 items-start">
                    <details className="flex-1 rounded-xl border border-gray-200 bg-gray-50">
                      <summary className="cursor-pointer px-4 py-3 text-xs font-bold uppercase text-gray-500 select-none">
                        JSON Preview
                      </summary>
                      <pre className="max-h-64 overflow-auto border-t border-gray-200 p-4 text-xs text-gray-700">
                        {JSON.stringify(
                          cleanInputContract(contractFromValue(editingAgent.input_contract)),
                          null,
                          2,
                        )}
                      </pre>
                    </details>
                    {/* Disabled: "Save Input Contract" button removed (EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001) */}
                  </div>
                </div>

                <div className="col-span-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-black flex items-center gap-2">
                        Output Contract
                        <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-gray-600 border border-gray-200">
                          <Lock className="h-3 w-3" /> Read-Only
                        </span>
                      </h4>
                      <p className="text-xs text-gray-500">
                        Execution output JSON schema defined by node manifest.json.
                      </p>
                    </div>
                    {/* Disabled: "Generate from JSON" button removed (EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001) */}
                  </div>
                  <div className="flex gap-3 items-start">
                    <details className="flex-1 rounded-xl border border-gray-200 bg-gray-50">
                      <summary className="cursor-pointer px-4 py-3 text-xs font-bold uppercase text-gray-500 select-none">
                        JSON Preview
                      </summary>
                      <pre className="max-h-64 overflow-auto border-t border-gray-200 p-4 text-xs text-gray-700">
                        {JSON.stringify(editingAgent.output_contract, null, 2)}
                      </pre>
                    </details>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t bg-gray-50 px-8 py-4 flex justify-end gap-3">
              <button
                onClick={() => setEditingAgent(null)}
                className="rounded-lg px-6 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveNode}
                className="flex items-center gap-2 rounded-lg bg-primary px-8 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/90 shadow-md transition-all cursor-pointer"
              >
                Save Property Values
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          BLOCK COMMENT: DISABLED CLONE / CONTRACT GENERATOR / ADD PROPERTY MODALS
          Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
          Description:
              Clone modal, Contract Generator modal, and Add/Edit Property schema
              modal are disabled because manifest.json is single SOT for node
              property definitions and contracts. Users can only set property values.
          Disabled blocks:
            - Clone / Create Named Node Configuration Modal (`cloneModal`)
            - Contract Generator Modal (`contractGenerator`)
            - Add / Edit Property Schema Modal (`propModal`)
         ===================================================================== */}
      {/* Test Node / Playground Modal */}
      {testingAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden border border-gray-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b bg-gray-50 px-4 py-3">
              <div className="flex flex-col">
                <h3 className="text-lg font-bold text-black flex items-center gap-2">
                  <FlaskRound className="h-5 w-5 text-primary" />
                  Test Node
                </h3>
                <p className="text-xs text-gray-505 font-mono">
                  {testingAgent.label || testingAgent.name} (v{testingAgent.version})
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 bg-primary/5 border border-primary/20 px-3 py-1.5 rounded-xl">
                  <span className="text-xs font-bold text-primary">Isolated Node Testing</span>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={testingAgent.allow_node_testing === true}
                      onChange={async () => {
                        const nextVal = !(testingAgent.allow_node_testing === true);
                        try {
                          await api.configureCustomerNode(
                            testingAgent.name,
                            { fieldname: 'properties.allow_node_testing', value: nextVal },
                            customerId || undefined,
                          );
                          setTestingAgent({
                            ...testingAgent,
                            allow_node_testing: nextVal,
                          });
                          fetchData();
                        } catch (err: any) {
                          alert('Failed to update testing switch: ' + err.message);
                        }
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:translate-x-full peer-checked:bg-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                  </label>
                </div>
                <button
                  onClick={() => setTestingAgent(null)}
                  className="text-gray-400 hover:text-on-surface-variant cursor-pointer"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex flex-1 flex-col overflow-hidden">
              {/* Top Form Section (70%) */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white">
                {/* Testing switch disabled warning banner */}
                {testingAgent.allow_node_testing !== true && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Info className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>
                        Isolated node testing is currently <strong>disabled</strong> for this node.
                        Flip the switch above to enable testing.
                      </span>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          await api.configureCustomerNode(
                            testingAgent.name,
                            { fieldname: 'properties.allow_node_testing', value: true },
                            customerId || undefined,
                          );
                          setTestingAgent({
                            ...testingAgent,
                            allow_node_testing: true,
                          });
                          fetchData();
                        } catch (err: any) {
                          alert('Failed to enable testing: ' + err.message);
                        }
                      }}
                      className="px-2.5 py-1 bg-primary text-primary-foreground rounded-lg font-bold hover:bg-primary/90 transition-colors shrink-0"
                    >
                      Enable Testing Now
                    </button>
                  </div>
                )}
                {/* Expected Input Contract Schema Details */}
                {testingAgent.input_contract && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/30 p-4">
                    <h4 className="text-xs font-bold text-blue-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Info className="h-4 w-4" /> Expected Input Contract Schema
                    </h4>
                    <pre className="text-[11px] text-blue-900 font-mono overflow-auto max-h-32 p-2 bg-white/70 rounded-lg border border-blue-100">
                      {JSON.stringify(testingAgent.input_contract, null, 2)}
                    </pre>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-6">
                  {/* Left Column: Properties / Configuration */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider border-b pb-1">
                      Properties Configuration
                    </h4>

                    {/* User & System properties mapped to inputs */}
                    {(() => {
                      const userProps = Array.isArray(testingAgent.user_properties)
                        ? testingAgent.user_properties
                        : [];
                      const sysProps = Array.isArray(testingAgent.system_properties)
                        ? testingAgent.system_properties
                        : [];
                      const allProps = [...userProps, ...sysProps];

                      if (allProps.length === 0) {
                        return (
                          <p className="text-xs text-gray-500 italic">
                            No configuration properties defined for this node.
                          </p>
                        );
                      }

                      return allProps.map((prop: any) => {
                        if (!prop || !prop.key) return null;
                        const label = prop.label || prop.key;
                        const value =
                          testingConfig[prop.key] !== undefined ? testingConfig[prop.key] : '';

                        // --- SOURCE-driven: render select from API or source property ---
                        if (prop.source || prop.type === 'source') {
                          const srcState = testingSourceData[prop.key];
                          const opts = srcState?.options ?? [];
                          const isLoadingSrc = srcState?.loading ?? true;
                          const isMultiple = !!prop.multiple;

                          if (isMultiple) {
                            // value is array of ids
                            const selectedIds: any[] = Array.isArray(value)
                              ? value
                              : value !== '' && value !== undefined && value !== null
                                ? String(value)
                                    .split(',')
                                    .map((v: string) => v.trim())
                                    .filter(Boolean)
                                : [];

                            const toggleId = (id: any) => {
                              const idStr = String(id);
                              const already = selectedIds.map(String).includes(idStr);
                              const next = already
                                ? selectedIds.filter((x) => String(x) !== idStr)
                                : [...selectedIds, id];
                              handlePropConfigChange(prop.key, next);
                            };

                            return (
                              <div key={prop.key} className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">
                                  {label}{' '}
                                  <span className="font-mono text-gray-400 font-normal">
                                    ({prop.key})
                                  </span>
                                  <span className="ml-1 text-primary font-mono">
                                    multi-select
                                  </span>
                                </label>
                                {isLoadingSrc ? (
                                  <p className="text-[11px] text-gray-400 italic animate-pulse">
                                    Loading options...
                                  </p>
                                ) : opts.length === 0 ? (
                                  <p className="text-[11px] text-red-400 italic">
                                    No options available from source.
                                  </p>
                                ) : (
                                  <div className="rounded-lg border border-gray-200 bg-white divide-y divide-gray-100 max-h-40 overflow-y-auto">
                                    {opts.map((opt) => {
                                      const checked = selectedIds
                                        .map(String)
                                        .includes(String(opt.id));
                                      return (
                                        <label
                                          key={String(opt.id)}
                                          className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-primary/5 transition-colors"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleId(opt.id)}
                                            className="accent-primary h-3 w-3"
                                          />
                                          <span className="text-xs text-black">{opt.name}</span>
                                          {opt.name !== String(opt.id) && (
                                            <span className="text-[10px] text-gray-400 font-mono ml-auto">
                                              #{opt.id}
                                            </span>
                                          )}
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                                {selectedIds.length > 0 && (
                                  <p className="text-[10px] text-primary font-mono">
                                    Selected: [{selectedIds.join(', ')}]
                                  </p>
                                )}
                                {prop.description && (
                                  <p className="text-[10px] text-gray-400 italic mt-0.5">
                                    {prop.description}
                                  </p>
                                )}
                              </div>
                            );
                          } else {
                            // Single select
                            return (
                              <div key={prop.key} className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">
                                  {label}{' '}
                                  <span className="font-mono text-gray-400 font-normal">
                                    ({prop.key})
                                  </span>
                                </label>
                                {isLoadingSrc ? (
                                  <p className="text-[11px] text-gray-400 italic animate-pulse">
                                    Loading options...
                                  </p>
                                ) : (
                                  <select
                                    className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-black bg-white focus:ring-2 focus:ring-primary/35 outline-none cursor-pointer"
                                    value={
                                      value !== '' && value !== undefined && value !== null
                                        ? String(value)
                                        : ''
                                    }
                                    onChange={(e) =>
                                      handlePropConfigChange(prop.key, e.target.value)
                                    }
                                  >
                                    <option value="">— Select —</option>
                                    {opts.map((opt) => (
                                      <option key={String(opt.id)} value={String(opt.id)}>
                                        {opt.name}{' '}
                                        {opt.name !== String(opt.id) ? `(#${opt.id})` : ''}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {opts.length === 0 && !isLoadingSrc && (
                                  <p className="text-[11px] text-red-400 italic">
                                    No options available from source.
                                  </p>
                                )}
                                {prop.description && (
                                  <p className="text-[10px] text-gray-400 italic mt-0.5">
                                    {prop.description}
                                  </p>
                                )}
                              </div>
                            );
                          }
                        }

                        /* BLOCK COMMENT: Choice field resolution supporting field_type choice, values, allowed_values, options, enum */
                        const rawOpts =
                          prop.options ||
                          prop.choices ||
                          prop.values ||
                          prop.allowed_values ||
                          prop.allowedValues ||
                          prop.configured_values ||
                          prop.configuredValues ||
                          prop.enum ||
                          (prop.items
                            ? prop.items.options ||
                              prop.items.values ||
                              prop.items.allowed_values ||
                              prop.items
                            : undefined) ||
                          (Array.isArray(prop.value) ? prop.value : undefined) ||
                          (typeof prop.value === 'string' &&
                          (prop.value.includes(',') || prop.value.startsWith('['))
                            ? prop.value
                            : undefined) ||
                          (Array.isArray(prop.default) ? prop.default : undefined) ||
                          (typeof prop.default === 'string' &&
                          (prop.default.includes(',') || prop.default.startsWith('['))
                            ? prop.default
                            : undefined);

                        const parsedOpts = parseChoiceOptions(rawOpts);
                        const propType = String(prop.type || prop.field_type || '').toLowerCase();
                        const isChoiceType =
                          propType === 'choice' ||
                          propType === 'select' ||
                          propType === 'dropdown' ||
                          parsedOpts.length > 0;

                        if (isChoiceType) {
                          const isMultiple = !!prop.multiple;
                          if (isMultiple) {
                            const selectedVals: string[] = Array.isArray(value)
                              ? value.map(String)
                              : value !== '' && value !== undefined && value !== null
                                ? String(value)
                                    .split(',')
                                    .map((v: string) => v.trim())
                                    .filter(Boolean)
                                : [];

                            const toggleVal = (optVal: string) => {
                              const already = selectedVals.includes(optVal);
                              const next = already
                                ? selectedVals.filter((x) => x !== optVal)
                                : [...selectedVals, optVal];
                              handlePropConfigChange(prop.key, next);
                            };

                            return (
                              <div key={prop.key} className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">
                                  {label}{' '}
                                  <span className="font-mono text-gray-400 font-normal">
                                    ({prop.key})
                                  </span>
                                  <span className="ml-1 text-primary font-mono">
                                    multi-select
                                  </span>
                                </label>
                                {parsedOpts.length === 0 ? (
                                  <input
                                    type="text"
                                    placeholder="Enter comma-separated values"
                                    className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-black bg-white focus:ring-2 focus:ring-primary/35 outline-none"
                                    value={Array.isArray(value) ? value.join(', ') : value}
                                    onChange={(e) =>
                                      handlePropConfigChange(
                                        prop.key,
                                        e.target.value
                                          .split(',')
                                          .map((v) => v.trim())
                                          .filter(Boolean),
                                      )
                                    }
                                  />
                                ) : (
                                  <div className="rounded-lg border border-gray-200 bg-white divide-y divide-gray-100 max-h-40 overflow-y-auto">
                                    {parsedOpts.map((opt) => {
                                      const checked = selectedVals.includes(opt);
                                      return (
                                        <label
                                          key={opt}
                                          className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-primary/5 transition-colors"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => toggleVal(opt)}
                                            className="accent-primary h-3 w-3"
                                          />
                                          <span className="text-xs text-black">{opt}</span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                                {selectedVals.length > 0 && (
                                  <p className="text-[10px] text-primary font-mono">
                                    Selected: [{selectedVals.join(', ')}]
                                  </p>
                                )}
                                {prop.description && (
                                  <p className="text-[10px] text-gray-400 italic mt-0.5">
                                    {prop.description}
                                  </p>
                                )}
                              </div>
                            );
                          } else {
                            // Single select dropdown
                            return (
                              <div key={prop.key} className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">
                                  {label}{' '}
                                  <span className="font-mono text-gray-400 font-normal">
                                    ({prop.key})
                                  </span>
                                </label>
                                <select
                                  className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-black bg-white focus:ring-2 focus:ring-primary/35 outline-none cursor-pointer"
                                  value={value !== undefined && value !== null ? String(value) : ''}
                                  onChange={(e) => handlePropConfigChange(prop.key, e.target.value)}
                                >
                                  <option value="">— Select —</option>
                                  {parsedOpts.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                                {prop.description && (
                                  <p className="text-[10px] text-gray-400 italic mt-0.5">
                                    {prop.description}
                                  </p>
                                )}
                              </div>
                            );
                          }
                        }

                        return (
                          <div key={prop.key} className="space-y-1">
                            <label className="block text-[11px] font-bold text-gray-500 uppercase">
                              {label}{' '}
                              <span className="font-mono text-gray-400 font-normal">
                                ({prop.key})
                              </span>
                            </label>
                            {prop.type === 'textarea' ? (
                              <textarea
                                className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-black bg-white focus:ring-2 focus:ring-primary/35 outline-none"
                                value={value}
                                onChange={(e) => handlePropConfigChange(prop.key, e.target.value)}
                                rows={2}
                              />
                            ) : prop.type === 'boolean' ? (
                              <select
                                className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-black bg-white focus:ring-2 focus:ring-primary/35 outline-none cursor-pointer"
                                value={value === true ? 'true' : 'false'}
                                onChange={(e) =>
                                  handlePropConfigChange(prop.key, e.target.value === 'true')
                                }
                              >
                                <option value="false">False</option>
                                <option value="true">True</option>
                              </select>
                            ) : (
                              <input
                                type={prop.type === 'password' ? 'password' : 'text'}
                                className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-black bg-white focus:ring-2 focus:ring-primary/35 outline-none"
                                value={value}
                                onChange={(e) => handlePropConfigChange(prop.key, e.target.value)}
                              />
                            )}
                            {prop.description && (
                              <p className="text-[10px] text-gray-400 italic mt-0.5">
                                {prop.description}
                              </p>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>

                  {/* Right Column: Run-time input data payload */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b pb-1">
                      <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Input Data Payload (Run-time `data`)
                      </h4>
                      {/* BLOCK COMMENT: Real-time JSON validation status badge */}
                      {(() => {
                        const { isValid, message } = getJsonValidationStatus(testingInputData);
                        if (!testingInputData.trim()) {
                          return (
                            <span className="text-[10px] text-gray-400 font-mono px-2 py-0.5 rounded bg-gray-100 border border-gray-200">
                              Empty Payload
                            </span>
                          );
                        }
                        return isValid ? (
                          <span className="text-xs text-on-success-container font-semibold font-mono px-2 py-0.5 rounded-chip bg-success-container border border-success/25 flex items-center gap-1">
                            <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Valid JSON
                          </span>
                        ) : (
                          <span className="text-xs text-on-error-container font-semibold font-mono px-2 py-0.5 rounded-chip bg-error-container border border-destructive/25 flex items-center gap-1">
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            {message}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="space-y-1 h-full flex flex-col">
                      <label className="block text-[11px] font-bold text-gray-505 uppercase">
                        Run-Time Input (JSON or Plaintext)
                      </label>
                      <textarea
                        className={`w-full flex-1 min-h-[220px] rounded-lg border p-3 text-xs font-mono text-black outline-none overflow-auto transition-colors ${
                          !getJsonValidationStatus(testingInputData).isValid &&
                          testingInputData.trim()
                            ? 'border-red-400 bg-red-50/20 focus:ring-2 focus:ring-red-400'
                            : 'border-gray-200 bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/35'
                        }`}
                        value={testingInputData}
                        onChange={(e) => setTestingInputData(e.target.value)}
                        placeholder='e.g. { "text": "value" } or "raw string"'
                        style={{ fontFamily: "'Consolas', 'Courier New', monospace" }}
                      />
                      {!getJsonValidationStatus(testingInputData).isValid &&
                        testingInputData.trim() && (
                          <p className="text-[10px] text-red-600 font-mono italic">
                            JSON Syntax Error: {getJsonValidationStatus(testingInputData).message}
                          </p>
                        )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom 30% Console Logs Panel */}
              <div className="h-[30%] border-t border-gray-800 bg-gray-950 flex flex-col overflow-hidden">
                <div className="bg-gray-900 px-4 py-2 border-b border-gray-800 flex items-center justify-between text-xs text-gray-400">
                  <span className="flex items-center gap-1.5 font-bold font-mono">
                    <Terminal className="h-3.5 w-3.5 text-success animate-pulse" />
                    EXECUTION CONSOLE & LOGS
                  </span>
                  <div className="flex items-center gap-4">
                    {testingOutput && (
                      <span
                        className={`font-mono font-bold ${testingOutput.status === 'success' ? 'text-green-400' : 'text-red-400'}`}
                      >
                        STATUS: {testingOutput.status?.toUpperCase()}
                      </span>
                    )}
                    {testingOutput?.latency_ms !== undefined && (
                      <span className="font-mono text-gray-400">
                        LATENCY: {testingOutput.latency_ms}ms
                      </span>
                    )}
                  </div>
                </div>
                {/* Scrollable logs view */}
                <div
                  className="flex-1 overflow-auto p-4 font-mono text-xs text-emerald-400 selection:bg-emerald-800 selection:text-white"
                  style={{ fontFamily: "'Consolas', 'Courier New', monospace" }}
                >
                  <pre className="whitespace-pre-wrap">{testingConsoleLogs}</pre>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="border-t bg-gray-50 px-6 py-3 flex justify-end gap-3">
              <button
                onClick={() => setTestingAgent(null)}
                className="rounded-lg px-5 py-1.5 text-xs font-semibold text-on-surface-variant hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={handleExecuteTest}
                disabled={
                  testingLoading ||
                  (!getJsonValidationStatus(testingInputData).isValid &&
                    testingInputData.trim().length > 0)
                }
                className="flex items-center gap-1.5 rounded-lg bg-primary px-6 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 shadow-md disabled:bg-primary/80 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                {testingLoading ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Executing...
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Run Test
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          BLOCK COMMENT: DISABLED DELETE WARNING MODAL ON NODE LIST
          Reference: EPIC-NODE-SOT-001 / STORY-MANIFEST-LOCK-001
          Description:
              Delete button is removed from Node List page; node lifecycle is
              managed via manifest.json files.
         ===================================================================== */}
    </>
  );
}

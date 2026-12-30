'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Node, Edge } from '@xyflow/react';
import {
  X,
  Settings,
  Save,
  Loader2,
  ArrowRightLeft,
  Wand2,
  Info,
  Trash2,
  Lock,
  Copy,
  Check,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FileCode,
  Share2,
  Upload,
  FileText,
  XCircle,
  Pencil,
} from 'lucide-react';
import { api, BACKEND_URL, getHeaders } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import StudioResourceDrawer from '@/app/studio/components/StudioResourceDrawer';
import { formatIdentifierToTitleCase } from '@/lib/utils';
import { NodePropertyDefinition, PropertyValue, resolveSchemaEntryValue } from './component-categoriees';
import JsonSchemaGeneratorModal from './JsonSchemaGeneratorModal';
import ScheduleGeneratorModal from './ScheduleGeneratorModal';
import ChoiceCheckboxList, { toSelectedList } from './ChoiceCheckboxList';
import {
  buildNodeScopedPath,
  formatNodeRefExpression,
  type UpstreamAncestorNode,
} from '../workflow-builder/utils/upstreamAncestors';

/** Accessible hover/focus tooltip popover using fixed viewport positioning (no overflow clipping). */
const InfoTooltip = ({ text }: { text?: string }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; flipUp: boolean } | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = React.useId();

  const updateCoords = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 240;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const flipUp = rect.bottom + 120 > window.innerHeight && rect.top > 120;
    setCoords({
      top: flipUp ? rect.top - 6 : rect.bottom + 6,
      left,
      flipUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => updateCoords();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  if (!text) return null;
  const show = () => {
    updateCoords();
    setOpen(true);
  };
  const hide = () => setOpen(false);

  return (
    <span
      className="relative inline-flex items-center shrink-0"
      onMouseEnter={show}
      onMouseLeave={hide}
      onClick={(e) => e.stopPropagation()}
    >
      <span
        ref={triggerRef}
        tabIndex={0}
        aria-describedby={open ? tooltipId : undefined}
        onFocus={show}
        onBlur={hide}
        className="inline-flex items-center justify-center w-4 h-4 text-[12px] text-blue-600 font-bold bg-blue-50 border border-blue-200 rounded-full leading-none shadow-sm cursor-help focus:outline-none focus:ring-2 focus:ring-primary/30"
      >
        i
      </span>
      {open && coords && (
        <span
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            width: 240,
            transform: coords.flipUp ? 'translateY(-100%)' : undefined,
          }}
          className="z-[9999] max-w-[calc(100vw-24px)] rounded-lg bg-slate-900 text-slate-50 px-2.5 py-2 text-[11px] font-normal normal-case tracking-normal leading-snug shadow-lg whitespace-normal break-words"
        >
          {text}
        </span>
      )}
    </span>
  );
};

/* Robust choice options parser supporting arrays, objects, comma-separated strings, and nested schemas */
const parseChoiceOptions = (rawOptions: any): string[] => {
  if (!rawOptions) return [];
  if (Array.isArray(rawOptions)) {
    const result: string[] = [];
    rawOptions.forEach((item) => {
      if (typeof item === 'string') {
        if (item.includes(',')) {
          item.split(',').forEach((s) => {
            const trimmed = s.trim();
            if (trimmed && !result.includes(trimmed)) result.push(trimmed);
          });
        } else {
          const trimmed = item.trim();
          if (trimmed && !result.includes(trimmed)) result.push(trimmed);
        }
      } else if (typeof item === 'number' || typeof item === 'boolean') {
        const str = String(item);
        if (!result.includes(str)) result.push(str);
      } else if (typeof item === 'object' && item !== null) {
        const val = item.key ?? item.value ?? item.id ?? item.name ?? item.label ?? '';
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
      } catch {
        // ignore non-JSON
      }
    }
    return trimmed
      .split(',')
      .map((s: string) => s.trim())
      .filter((s: string) => s.length > 0);
  }
  return [];
};

/** Safely parses stringified JSON arrays or handles array/object inputs */
const ensureArray = (val: any): any[] => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val.trim());
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
};

/* Extracts raw choice options supporting options, choices, values, allowed_values, enum */
const getRawChoiceOptions = (schema: any, key: string, sysProps: any, usrVal: any): any => {
  if (schema) {
    if (schema.options) return schema.options;
    if (schema.choices) return schema.choices;
    if (schema.configured_values) return schema.configured_values;
    if (schema.configuredValues) return schema.configuredValues;
    if (schema.allowed_values) return schema.allowed_values;
    if (schema.allowedValues) return schema.allowedValues;
    if (schema.enum) return schema.enum;
    if (schema.values) return schema.values;
    if (Array.isArray(schema.value)) return schema.value;
    if (
      typeof schema.value === 'string' &&
      (schema.value.includes(',') || schema.value.startsWith('['))
    ) {
      return schema.value;
    }
    if (Array.isArray(schema.default)) return schema.default;
    if (
      typeof schema.default === 'string' &&
      (schema.default.includes(',') || schema.default.startsWith('['))
    ) {
      return schema.default;
    }
  }

  const sysVal = sysProps?.[key];
  if (sysVal) {
    if (Array.isArray(sysVal)) return sysVal;
    if (typeof sysVal === 'string' && (sysVal.includes(',') || sysVal.startsWith('['))) {
      return sysVal;
    }
  }

  if (usrVal) {
    if (Array.isArray(usrVal)) return usrVal;
    if (typeof usrVal === 'string' && (usrVal.includes(',') || usrVal.startsWith('['))) {
      return usrVal;
    }
  }

  return undefined;
};

/** Compact dropdown with checkboxes for multi-select. Replaces tall <select multiple>. */
const MultiSelectDropdown = ({
  options,
  selected,
  onChange,
  disabled,
  placeholder = 'Select options...',
  className = '',
}: {
  options: { key: string; label: string }[];
  selected: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as HTMLElement))
        setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = (key: string) => {
    if (disabled) return;
    const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
    onChange(next);
  };

  const selectedLabels = options.filter((o) => selected.includes(o.key)).map((o) => o.label);

  return (
    <div ref={dropdownRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(!open)}
        className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-sm text-left transition-all ${
          open ? 'border-blue-500 ring-1 ring-blue-100' : 'border-gray-300 hover:border-gray-400'
        } ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'bg-white cursor-pointer'}`}
      >
        <span className={`truncate ${selectedLabels.length ? 'text-gray-800' : 'text-gray-400'}`}>
          {selectedLabels.length ? selectedLabels.join(', ') : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-gray-400 ml-2 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-full max-h-48 overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400 italic">No options</div>
          ) : (
            options.map((opt, idx) => (
              <label
                key={`${opt.key}-${idx}`}
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-700 hover:bg-blue-50 cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(opt.key)}
                  onChange={() => toggle(opt.key)}
                  className="h-3.5 w-3.5 rounded accent-bg-primary"
                />
                <span className="truncate">{opt.label}</span>
              </label>
            ))
          )}
        </div>
      )}
      {selected.length > 0 && (
        <div className="text-[10px] text-gray-400 mt-1">{selected.length} selected</div>
      )}
    </div>
  );
};

// ─── PathPropertyField ───────────────────────────────────────────────────────
/** Renders a styled file-picker for property type='path'.
 *  Stores comma-delimited absolute file paths as the property value.
 *  At execution time the node runtime resolves and reads each path.
 */
interface PathPropertyFieldProps {
  field: NodePropertyDefinition;
  isDisabled: boolean;
  value: string; // comma-delimited list of paths
  handlePropertyChange: (key: string, value: string) => void;
}

const PathPropertyField = ({
  field,
  isDisabled,
  value,
  handlePropertyChange,
}: PathPropertyFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  // Derive the current list of selected paths from the stored string
  const selectedPaths: string[] = value
    ? value
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || isDisabled) return;
    const incoming = Array.from(e.target.files).map((f) => f.name);
    const merged = field.multiple
      ? [...new Set([...selectedPaths, ...incoming])]
      : incoming.slice(0, 1);
    handlePropertyChange(field.key, merged.join(','));
    // Reset so the same file can be re-selected
    e.target.value = '';
  };

  const removePath = (path: string) => {
    if (isDisabled) return;
    const next = selectedPaths.filter((p) => p !== path);
    handlePropertyChange(field.key, next.join(','));
  };

  return (
    <div key={field.key} className="space-y-1.5">
      <label
        className="block text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5 cursor-help"
        title={field.description}
      >
        {field.label}
        <InfoTooltip text={field.description} />
      </label>

      {/* Hidden native file input */}
      <input
        ref={inputRef}
        type="file"
        accept={field.accept}
        multiple={field.multiple}
        disabled={isDisabled}
        className="hidden"
        onChange={handleFiles}
      />

      {/* Trigger button */}
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => !isDisabled && inputRef.current?.click()}
        className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm transition-all
          ${
            isDisabled
              ? 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed opacity-60'
              : 'bg-white border-gray-300 hover:border-blue-400 hover:bg-blue-50 text-gray-600 cursor-pointer'
          }`}
      >
        <Upload className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate text-xs">
          {field.multiple ? 'Choose file(s)…' : 'Choose file…'}
        </span>
        {field.accept && (
          <span className="ml-auto text-[9px] text-gray-400 font-mono shrink-0">
            {field.accept}
          </span>
        )}
      </button>

      {/* Selected file chips */}
      {selectedPaths.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {selectedPaths.map((p) => (
            <div
              key={p}
              className="flex items-center gap-1 bg-blue-50 border border-blue-100 text-blue-700 rounded-md px-2 py-1 text-[11px] font-medium max-w-full"
              title={p}
            >
              <FileText className="w-3 h-3 shrink-0" />
              <span className="truncate max-w-[160px]">{p}</span>
              {!isDisabled && (
                <button
                  type="button"
                  onClick={() => removePath(p)}
                  className="ml-0.5 text-blue-400 hover:text-red-500 transition-colors cursor-pointer"
                  title="Remove"
                >
                  <XCircle className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Hint */}
      {!isDisabled && selectedPaths.length === 0 && (
        <p className="text-[10px] text-gray-400 italic">
          {field.multiple ? 'No files selected.' : 'No file selected.'}
          {field.accept && ` Accepted: ${field.accept}`}
        </p>
      )}
    </div>
  );
};
// ─────────────────────────────────────────────────────────────────────────────

interface JsonObjectPropertyFieldProps {
  label: string;
  fieldKey: string;
  value: any;
  defaultValue?: any;
  isDisabled?: boolean;
  description?: string;
  handlePropertyChange: (key: string, value: any) => void;
}

const JsonObjectPropertyField = ({
  label,
  fieldKey,
  value,
  defaultValue,
  isDisabled,
  description,
  handlePropertyChange,
}: JsonObjectPropertyFieldProps) => {
  const isArrayField = Array.isArray(value) || Array.isArray(defaultValue);
  const [jsonText, setJsonText] = useState(() => {
    if (value === undefined || value === null) return '';
    if (typeof value === 'string') return value;
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (value === undefined || value === null) {
      setJsonText('');
    } else if (typeof value === 'string') {
      setJsonText(value);
    } else {
      try {
        setJsonText(JSON.stringify(value, null, 2));
      } catch {
        setJsonText(String(value));
      }
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    setJsonText(text);
    if (!text.trim()) {
      setError(null);
      handlePropertyChange(fieldKey, isArrayField ? [] : {});
      return;
    }
    try {
      const parsed = JSON.parse(text);
      setError(null);
      handlePropertyChange(fieldKey, parsed);
    } catch {
      setError('Invalid JSON');
    }
  };

  return (
    <div key={fieldKey} className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label
          className="block text-[10px] font-bold text-slate-455 uppercase tracking-widest flex items-center gap-1.5 cursor-help"
          title={description}
        >
          {label}
          <InfoTooltip text={description} />
        </label>
        <span className="text-[9px] font-mono px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded border border-slate-200">
          {isArrayField ? 'JSON Array' : 'JSON Object'}
        </span>
      </div>
      <textarea
        value={jsonText}
        disabled={isDisabled}
        onChange={handleChange}
        placeholder={isArrayField ? '[]' : '{}'}
        rows={4}
        className={`w-full border rounded-xl px-3 py-2 text-xs font-mono bg-white text-slate-900 outline-none focus:ring-2 transition-all resize-y min-h-20 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-100 ${
          error
            ? 'border-amber-400 focus:ring-amber-100'
            : 'border-slate-200 focus:border-primary focus:ring-primary/20 shadow-inner-sm'
        }`}
      />
      {error && <p className="text-[10px] text-amber-600 font-medium italic mt-0.5">{error}</p>}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────

const PROFILE_READONLY_KEYS = new Set([
  'temperature',
  'max_tokens',
  'top_k',
  'top_n',
  'top_p',
  'context_length',
  'num_ctx',
  'num_predict',
  'timeout_seconds',
  'model',
  'model_name',
  'base_url',
  'url',
  'provider',
]);

const SENSITIVE_PROFILE_KEYS = new Set([
  'api_key',
  'llm_api_key',
  'secret',
  'password',
  'auth_token',
]);

const extractLlmProfileReadOnlyParams = (item: any): Record<string, any> => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return {};
  const settings = item.settings && typeof item.settings === 'object' ? item.settings : {};
  const section =
    (settings.generation && typeof settings.generation === 'object' && settings.generation) ||
    (settings.search && typeof settings.search === 'object' && settings.search) ||
    (settings.embedding && typeof settings.embedding === 'object' && settings.embedding) ||
    (settings.reranking && typeof settings.reranking === 'object' && settings.reranking) ||
    {};
  const payloadCfg =
    section.payload_config && typeof section.payload_config === 'object'
      ? section.payload_config
      : {};

  const flattened: Record<string, any> = {};
  const assignIfPresent = (k: string, v: any) => {
    if (SENSITIVE_PROFILE_KEYS.has(k.toLowerCase())) return;
    if (v === undefined || v === null || v === '') return;
    if (typeof v === 'object') return;
    flattened[k] = v;
  };

  assignIfPresent('provider', section.provider ?? item.provider);
  assignIfPresent('model', section.model ?? section.model_name ?? item.model ?? item.model_name);
  assignIfPresent('url', section.url ?? section.base_url ?? item.url ?? item.base_url);
  assignIfPresent('temperature', section.temperature ?? payloadCfg.temperature);
  assignIfPresent('max_tokens', section.max_tokens ?? payloadCfg.max_tokens);
  assignIfPresent('top_p', section.top_p ?? payloadCfg.top_p);
  assignIfPresent('top_k', section.top_k ?? payloadCfg.top_k);
  assignIfPresent('top_n', section.top_n ?? payloadCfg.top_n);
  assignIfPresent(
    'context_length',
    section.context_length ?? payloadCfg.context_length ?? payloadCfg.num_ctx,
  );
  assignIfPresent('timeout_seconds', section.timeout_seconds ?? payloadCfg.timeout_seconds);

  // Include any remaining scalar generation/payload_config parameters
  for (const [k, v] of Object.entries({ ...payloadCfg, ...section })) {
    if (k in flattened || k === 'enabled' || k === 'endpoint_path' || k === 'system_prompt') continue;
    assignIfPresent(k, v);
  }
  return flattened;
};

interface SourcePropertyFieldProps {
  field: any;
  isDisabled?: boolean;
  propVal: any;
  handlePropertyChange: (key: string, value: any) => void;
  onResolvedItemChange?: (params: Record<string, any> | null) => void;
}

const SourcePropertyField = ({
  field,
  isDisabled,
  propVal,
  handlePropertyChange,
  onResolvedItemChange,
}: SourcePropertyFieldProps) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyText = (copyId: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(copyId);
    setTimeout(() => setCopiedKey((prev) => (prev === copyId ? null : prev)), 1500);
  };

  const effectiveSourceUrl = field.source || '';

  useEffect(() => {
    if (!effectiveSourceUrl || !effectiveSourceUrl.trim()) {
      setData(null);
      return;
    }

    const isUrl = effectiveSourceUrl.startsWith('/') || effectiveSourceUrl.startsWith('http');
    if (!isUrl) {
      try {
        setData(JSON.parse(effectiveSourceUrl));
        setError(null);
      } catch {
        if (effectiveSourceUrl.includes(',')) {
          setData(
            effectiveSourceUrl
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean),
          );
        } else {
          setData(effectiveSourceUrl);
        }
        setError(null);
      }
      return;
    }

    let active = true;
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const fullUrl = effectiveSourceUrl.startsWith('http')
          ? effectiveSourceUrl
          : `${BACKEND_URL}${effectiveSourceUrl.startsWith('/') ? '' : '/'}${effectiveSourceUrl}`;

        /* ==============================================================================
           BLOCK COMMENT: PROPERTY ENUM SOURCE FETCH WITH CREDENTIALS
           ============================================================================== */
        const res = await fetch(fullUrl, {
          credentials: 'include',
          headers: getHeaders({ 'Content-Type': 'application/json' }),
        });
        if (!res.ok) {
          throw new Error(`Fetch failed: ${res.statusText}`);
        }
        const json = await res.json();
        if (active) {
          setData(json);
        }
      } catch (err: any) {
        if (active) {
          setError(err.message || 'Failed to fetch');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchData();
    return () => {
      active = false;
    };
  }, [effectiveSourceUrl]);

  let resolvedData = data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const arrayKey = Object.keys(data).find((k) => Array.isArray(data[k]));
    if (arrayKey) {
      resolvedData = data[arrayKey];
    }
  }

  const isList = Array.isArray(resolvedData);
  const isDict = resolvedData !== null && typeof resolvedData === 'object' && !isList;
  const isMultiple = !!field.multiple;

  const getOptKeyLabel = (opt: any): { key: string; label: string } => {
    if (opt && typeof opt === 'object') {
      const key = String(opt.id ?? opt.key ?? opt.value ?? opt.name ?? '');
      const label = String(opt.name ?? opt.label ?? opt.title ?? opt.key ?? opt.id ?? '');
      return { key, label };
    }
    return { key: String(opt), label: String(opt) };
  };

  const selectValue = isMultiple
    ? Array.isArray(propVal)
      ? propVal.map((v) =>
          typeof v === 'object' && v !== null ? String(v.id ?? v.key ?? v.value ?? '') : String(v),
        )
      : typeof propVal === 'string' && propVal.trim()
        ? propVal.split(',')
        : []
    : typeof propVal === 'object' && propVal !== null
      ? String(propVal.id ?? propVal.key ?? propVal.value ?? propVal.name ?? '')
      : String(propVal ?? '');

  const handleChange = (newVal: any) => {
    if (isDisabled) return;
    handlePropertyChange(field.key, newVal);
  };

  // Extract selected item object to display key-value pair details
  const selectedItem = isList
    ? (resolvedData as any[])?.find((opt: any) => getOptKeyLabel(opt).key === String(selectValue))
    : isDict
      ? (resolvedData as Record<string, any>)?.[String(selectValue)]
      : null;

  const isLlmProfileSource =
    /llm-profiles|\/profiles/i.test(effectiveSourceUrl) ||
    ['llm_profile_id', 'llm_profile', 'profile_name'].includes(String(field.key || ''));

  const resolvedProfileParams =
    isLlmProfileSource && selectedItem ? extractLlmProfileReadOnlyParams(selectedItem) : null;

  useEffect(() => {
    if (!onResolvedItemChange || !isLlmProfileSource) return;
    onResolvedItemChange(resolvedProfileParams);
  }, [isLlmProfileSource, selectValue, resolvedData]);

  const rawSelectedObj =
    selectedItem && typeof selectedItem === 'object' && !Array.isArray(selectedItem)
      ? (selectedItem as Record<string, any>)
      : null;
  const hasToolDetails =
    Array.isArray(rawSelectedObj?.attached_tools_detail) &&
    rawSelectedObj.attached_tools_detail.length > 0;

  const displayKeyValuePairs =
    resolvedProfileParams && Object.keys(resolvedProfileParams).length > 0
      ? Object.entries(resolvedProfileParams)
      : rawSelectedObj
        ? Object.entries(rawSelectedObj).filter(([k]) => {
            const lower = k.toLowerCase();
            if (
              [
                'id',
                'created_at',
                'updated_at',
                'customer_id',
                'tenant_id',
                'created_by',
                'api_key',
                'password',
                'secret',
              ].includes(lower)
            ) {
              return false;
            }
            // Rendered inline alongside `bound_profile_id` and `attached_tools_detail`
            if (lower === 'bound_profile_name' && rawSelectedObj.bound_profile_id) return false;
            if (lower === 'attached_tools' && hasToolDetails) return false;
            if (lower === 'attached_tools_detail' && !hasToolDetails) return false;
            return true;
          })
        : [];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label
          className="block text-xs font-semibold text-gray-500 flex items-center gap-1.5 cursor-help"
          title={field.description}
        >
          {field.label}
          <InfoTooltip text={field.description} />
        </label>
        {loading && <span className="text-[10px] text-blue-500 animate-pulse">Loading...</span>}
        {error && (
          <span className="text-[10px] text-red-500" title={error}>
            Error loading
          </span>
        )}
      </div>

      {/* Element 1: Dropdown / MultiSelect selection */}
      {isList ? (
        isMultiple ? (
          <MultiSelectDropdown
            disabled={isDisabled}
            selected={Array.isArray(selectValue) ? selectValue : []}
            options={resolvedData.map((opt: any) => getOptKeyLabel(opt))}
            onChange={(values) => handleChange(values)}
            placeholder={`Select ${field.label || 'options'}...`}
          />
        ) : (
          <select
            disabled={isDisabled}
            value={selectValue}
            onChange={(e) => handleChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:border-blue-500 bg-white text-black font-medium shadow-sm"
          >
            <option value="">Select {field.label || 'option'}...</option>
            {resolvedData.map((opt: any, idx: number) => {
              const { key, label } = getOptKeyLabel(opt);
              return (
                <option key={`${key}-${idx}`} value={key}>
                  {label}
                </option>
              );
            })}
          </select>
        )
      ) : isDict ? (
        isMultiple ? (
          <MultiSelectDropdown
            disabled={isDisabled}
            selected={Array.isArray(selectValue) ? selectValue : []}
            options={Object.entries(resolvedData).map(([k, v]) => ({ key: k, label: String(v) }))}
            onChange={(values) => handleChange(values)}
            placeholder={`Select ${field.label || 'options'}...`}
          />
        ) : (
          <select
            disabled={isDisabled}
            value={selectValue}
            onChange={(e) => handleChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs focus:outline-none focus:border-blue-500 bg-white text-black font-medium shadow-sm"
          >
            <option value="">Select {field.label || 'option'}...</option>
            {Object.entries(resolvedData).map(([k, v], idx) => (
              <option key={`${k}-${idx}`} value={k}>
                {String(v)}
              </option>
            ))}
          </select>
        )
      ) : !loading && !error ? (
        <input
          type="text"
          disabled={isDisabled}
          value={String(propVal ?? '')}
          onChange={(e) => handleChange(e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white text-black focus:outline-none focus:border-blue-500 shadow-sm"
          placeholder={`Enter ${field.label || 'value'}...`}
        />
      ) : null}

      {/* Element 2: Key-value pair read-only values of the selected option */}
      {displayKeyValuePairs.length > 0 && (
        <div className="mt-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/80 space-y-1.5 shadow-inner">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            Details (Read-Only)
          </div>
          {displayKeyValuePairs.map(([k, v]) => {
            const lower = k.toLowerCase();
            const isBoundProfile = lower === 'bound_profile_id' && v !== null && v !== undefined && String(v).trim() !== '';
            const isToolDetailsRow = lower === 'attached_tools_detail' && Array.isArray(v);
            const isIdField =
              (lower === 'id' || lower.endsWith('_id')) &&
              v !== null &&
              v !== undefined &&
              String(v).trim() !== '';
            const profileName =
              rawSelectedObj?.bound_profile_name || rawSelectedObj?.bound_model || null;

            if (isToolDetailsRow) {
              return (
                <div
                  key={k}
                  className="space-y-1 border-b border-slate-200/50 pb-1.5 last:border-0 last:pb-0"
                >
                  <span className="font-semibold text-slate-600 capitalize text-[11px] block">
                    Attached Tools
                  </span>
                  <div className="space-y-1">
                    {v.map((tool: any, idx: number) => {
                      const tid = String(tool?.id ?? '');
                      const tname = String(tool?.name ?? tid);
                      const ckey = `tool-${tid}-${idx}`;
                      return (
                        <div
                          key={ckey}
                          className="flex items-center justify-between gap-2 bg-white px-2 py-1 rounded border border-slate-200 text-[11px]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-slate-800 truncate" title={tname}>
                              {tname}
                            </div>
                            {tid && (
                              <div className="font-mono text-[10px] text-slate-500 truncate" title={tid}>
                                {tid}
                              </div>
                            )}
                          </div>
                          {tid && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(ckey, tid)}
                              className="shrink-0 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                              title={`Copy tool ID: ${tid}`}
                              aria-label={`Copy ID for ${tname}`}
                            >
                              {copiedKey === ckey ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            }

            if (isBoundProfile) {
              const pid = String(v);
              const ckey = `prop-${k}`;
              return (
                <div
                  key={k}
                  className="flex justify-between items-center gap-2 text-xs border-b border-slate-200/50 pb-1 last:border-0 last:pb-0"
                >
                  <span className="font-semibold text-slate-600 capitalize text-[11px] shrink-0">
                    Bound Profile
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0 max-w-[65%]">
                    <div
                      className="text-right min-w-0 bg-white px-2 py-0.5 rounded border border-slate-200"
                      title={profileName ? `${profileName} (${pid})` : pid}
                    >
                      {profileName && (
                        <div className="text-[11px] font-medium text-slate-800 truncate">
                          {profileName}
                        </div>
                      )}
                      <div className="font-mono text-[10px] text-slate-500 truncate">{pid}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText(ckey, pid)}
                      className="shrink-0 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                      title={`Copy ID: ${pid}`}
                      aria-label="Copy bound profile ID"
                    >
                      {copiedKey === ckey ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>
              );
            }

            const strVal = typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
            const ckey = `prop-${k}`;
            return (
              <div
                key={k}
                className="flex justify-between items-center gap-2 text-xs border-b border-slate-200/50 pb-1 last:border-0 last:pb-0"
              >
                <span className="font-semibold text-slate-600 capitalize text-[11px] shrink-0">
                  {k.replace(/_/g, ' ')}
                </span>
                <div className="flex items-center gap-1 min-w-0 max-w-[65%]">
                  <span
                    className="font-mono text-[11px] text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200 truncate"
                    title={strVal}
                  >
                    {strVal}
                  </span>
                  {isIdField && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(ckey, strVal)}
                      className="shrink-0 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                      title={`Copy ID: ${strVal}`}
                      aria-label={`Copy ${k.replace(/_/g, ' ')}`}
                    >
                      {copiedKey === ckey ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// Helper to normalize and parse system properties from different database formats
const parseSystemProperties = (value: any): Record<string, any> => {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      return parseSystemProperties(JSON.parse(value));
    } catch {
      return {};
    }
  }
  if (Array.isArray(value)) {
    const result: Record<string, any> = {};
    // Flatten single-level nested arrays (e.g. [[{"key": "host"...}]])
    const flatItems: any[] = [];
    value.forEach((item) => {
      if (Array.isArray(item)) {
        item.forEach((sub) => flatItems.push(sub));
      } else {
        flatItems.push(item);
      }
    });
    flatItems.forEach((item) => {
      let entry = item;
      if (typeof item === 'string') {
        try {
          entry = JSON.parse(item);
        } catch {
          return;
        }
      }
      if (entry && typeof entry === 'object' && entry.key) {
        result[entry.key] =
          entry.value !== undefined
            ? entry.value
            : entry.default !== undefined
              ? entry.default
              : '';
      }
    });
    return result;
  }
  if (typeof value === 'object') {
    const result: Record<string, any> = {};
    Object.entries(value).forEach(([k, v]) => {
      if (v && typeof v === 'object' && ('value' in v || 'default' in v)) {
        const obj = v as any;
        result[k] =
          obj.value !== undefined ? obj.value : obj.default !== undefined ? obj.default : '';
      } else {
        result[k] = v;
      }
    });
    return result;
  }
  return {};
};

const SENSITIVE_PROP_KEYS = new Set([
  'password',
  'secret',
  'token',
  'api_key',
  'apikey',
  'auth_token',
  'secret_key',
  'private_key',
  'client_secret',
]);

const isSensitivePropertyField = (key: string, fieldType?: string): boolean => {
  const k = String(key || '').toLowerCase();
  const t = String(fieldType || '').toLowerCase();
  if (t === 'password') return true;
  if (SENSITIVE_PROP_KEYS.has(k)) return true;
  return (
    k.endsWith('_password') ||
    k.endsWith('_secret') ||
    k.endsWith('_token') ||
    k.endsWith('_api_key')
  );
};

interface ContractTreeNode {
  name: string;
  path: string;
  type: string;
  required: boolean;
  stateable: boolean;
  children?: ContractTreeNode[];
  isLeaf: boolean;
}

const normalizeContract = (contract: any): any => {
  if (!contract) return { type: 'object', properties: {} };
  let parsed = contract;
  if (typeof contract === 'string') {
    try {
      parsed = JSON.parse(contract);
    } catch {
      return { type: 'object', properties: {} };
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { type: 'object', properties: {} };
  }

  // Convert rules array to standard schema
  if (Array.isArray(parsed.rules)) {
    const root: any = { type: 'object', properties: {}, required: [] };
    parsed.rules.forEach((rule: any) => {
      if (!rule || typeof rule !== 'object') return;
      const fieldName = rule.field_name || rule.field || rule.name || '';
      if (!fieldName) return;

      const fieldSchema: any = {
        type: rule.field_type || rule.type || 'string',
        required: rule.required || false,
        stateable: rule.stateable || rule.state_required || false,
        description: rule.description || '',
      };

      const parts = fieldName.split('.');
      let current = root;
      parts.forEach((part: string, idx: number) => {
        const isLeaf = idx === parts.length - 1;
        if (!current.properties) current.properties = {};

        const cleanPart = part.replace('[]', '');
        if (isLeaf) {
          const existing = current.properties[cleanPart] || {};
          // Preserve child-required array if nested children were already attached to this object.
          const preservedRequired = Array.isArray(existing.required)
            ? existing.required
            : fieldSchema.required;
          current.properties[cleanPart] = {
            ...existing,
            ...fieldSchema,
            required: preservedRequired,
          };
          if (fieldSchema.required) {
            if (!Array.isArray(current.required)) current.required = [];
            if (!current.required.includes(cleanPart)) {
              current.required.push(cleanPart);
            }
          }
        } else {
          if (!current.properties[cleanPart]) {
            current.properties[cleanPart] = {
              type: 'object',
              properties: {},
              required: [],
            };
          } else if (!Array.isArray(current.properties[cleanPart].required)) {
            // Parent object was previously created as a leaf with boolean `required`; convert to child-key array.
            current.properties[cleanPart] = {
              ...current.properties[cleanPart],
              type: 'object',
              properties: current.properties[cleanPart].properties || {},
              required: [],
            };
          }
          current = current.properties[cleanPart];
        }
      });
    });
    return root;
  }

  // Standard JSON schema
  if (parsed.properties || parsed.type === 'object') {
    return { ...parsed };
  }

  // Legacy flat format (e.g. { symbol: "string" })
  const root: any = { type: 'object', properties: {}, required: [] };
  Object.entries(parsed).forEach(([key, val]: [string, any]) => {
    if (typeof val === 'string') {
      root.properties[key] = { type: val };
    } else if (val && typeof val === 'object') {
      root.properties[key] = {
        type: val.type || 'string',
        required: val.required || false,
        stateable: val.stateable || false,
      };
    }
  });
  return root;
};

const buildTreeFromSchema = (schema: any, prefix = ''): ContractTreeNode[] => {
  if (!schema || typeof schema !== 'object') return [];
  const props = schema.properties;
  if (!props || typeof props !== 'object') return [];
  const parentRequired = Array.isArray(schema.required) ? schema.required : [];

  return Object.keys(props).map((key) => {
    const val = props[key];
    const path = prefix ? `${prefix}.${key}` : key;
    const isLeaf = !(val.properties || val.type === 'object');

    return {
      name: key,
      path,
      type: val.type || 'string',
      required: parentRequired.includes(key) || val.required === true,
      stateable: Boolean(val.stateable || val.state_required),
      isLeaf,
      children: isLeaf ? undefined : buildTreeFromSchema(val, path),
    };
  });
};

const ContractTreeRenderer: React.FC<{
  nodes: ContractTreeNode[];
  depth?: number;
  isOutput?: boolean;
  readOnly?: boolean;
  onToggleRequired?: (path: string, isReq: boolean) => void;
  onToggleStateable?: (path: string, isState: boolean) => void;
}> = ({
  nodes,
  depth = 0,
  isOutput = false,
  readOnly = false,
  onToggleRequired,
  onToggleStateable,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-1 font-mono text-[11px] w-full">
      {nodes.map((node) => {
        const isExpanded = !collapsed[node.path];
        const hasChildren = node.children && node.children.length > 0;

        return (
          <div key={node.path} className="flex flex-col w-full">
            <div
              className="flex items-center justify-between py-1 px-2 rounded hover:bg-slate-100/80 gap-2 transition-colors w-full"
              style={{ paddingLeft: `${depth * 0.75 + 0.25}rem` }}
            >
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                {hasChildren ? (
                  <button
                    onClick={() =>
                      setCollapsed((prev) => ({ ...prev, [node.path]: !prev[node.path] }))
                    }
                    className="p-0.5 hover:bg-slate-200 rounded text-slate-500 transition-colors cursor-pointer shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                  </button>
                ) : (
                  <span className="w-4 shrink-0" />
                )}

                {hasChildren ? (
                  isExpanded ? (
                    <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" />
                  ) : (
                    <Folder className="w-3.5 h-3.5 text-primary/70 shrink-0" />
                  )
                ) : (
                  <FileCode className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}

                <span className="text-slate-700 truncate font-semibold">
                  {node.name}
                  {node.required && (
                    <span className="text-red-500 ml-0.5 font-bold" title="Required">
                      *
                    </span>
                  )}
                </span>

                <span className="text-[8px] font-semibold text-slate-500 bg-slate-100 px-1 rounded border border-outline/70 uppercase shrink-0">
                  {node.type}
                </span>
              </div>

              {/* Status Badges */}
              <div className="flex items-center gap-1.5 shrink-0">
                {isOutput ? (
                  <>
                    <button
                      onClick={() => onToggleRequired?.(node.path, !node.required)}
                      className={`text-[8px] font-bold px-1.5 py-0.5 rounded border transition-colors cursor-pointer shrink-0 uppercase tracking-wider ${
                        node.required
                          ? 'text-amber-600 bg-amber-50 border-warning/30 hover:bg-amber-100/80'
                          : 'text-slate-400 bg-slate-50 border-slate-200 hover:bg-slate-100 hover:text-slate-600'
                      }`}
                      title={node.required ? 'Click to make optional' : 'Click to make required'}
                    >
                      Req
                    </button>
                    <button
                      onClick={() => onToggleStateable?.(node.path, !node.stateable)}
                      className={`flex items-center gap-0.5 text-[8px] font-bold px-1.5 py-0.5 rounded border transition-colors cursor-pointer shrink-0 uppercase tracking-wider ${
                        node.stateable
                          ? 'text-emerald-600 bg-emerald-50 border-success/30 hover:bg-emerald-100/80'
                          : 'text-slate-400 bg-slate-50 border-slate-200 hover:bg-slate-100 hover:text-slate-600'
                      }`}
                      title={
                        node.stateable
                          ? 'Click to stop sharing state'
                          : 'Click to share value to workflow state'
                      }
                    >
                      <Share2
                        className={`w-2 h-2 ${node.stateable ? 'text-emerald-500' : 'text-slate-400'}`}
                      />
                      Shared
                    </button>
                  </>
                ) : (
                  <>
                    {node.required && (
                      <span
                        className="text-[8px] font-bold text-amber-600 bg-amber-50 px-1 py-0.5 rounded border border-warning/30 tracking-wider uppercase shrink-0"
                        title="Required Parameter"
                      >
                        Req
                      </span>
                    )}
                    {node.stateable && (
                      <span
                        className="flex items-center gap-0.5 text-[8px] font-bold text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded border border-success/30 tracking-wider uppercase shrink-0"
                        title="State Shared Variable"
                      >
                        <Share2 className="w-2 h-2 text-emerald-500" />
                        Shared
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>

            {hasChildren && isExpanded && (
              <ContractTreeRenderer
                nodes={node.children!}
                depth={depth + 1}
                isOutput={isOutput}
                readOnly={readOnly}
                onToggleRequired={onToggleRequired}
                onToggleStateable={onToggleStateable}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

// Assuming AgentPropertyDefinition and PropertyValue are defined in component-categoriees.ts
// If not, you would define them here:
// export type PropertyValue = string | number | boolean | string[] | undefined;
// export interface AgentPropertyDefinition {
//   key: string;
//   label: string;
//   type: 'string' | 'number' | 'boolean' | 'choice' | 'textarea' | 'password' | 'credential';
//   placeholder?: string;
//   default?: PropertyValue;
//   options?: string[]; // For 'choice' type
//   multiple?: boolean; // For 'choice' type
//   description?: string;
//   credentialType?: string; // New field for 'credential' type
// }

/** Modal for visual field mapping between source and target nodes */
function FieldMapperModal({
  isOpen,
  onClose,
  sourceContract,
  targetContract,
  currentMapping,
  onSaveMapping,
}: {
  isOpen: boolean;
  onClose: () => void;
  sourceContract: any;
  targetContract: any;
  currentMapping: Record<string, string>;
  onSaveMapping: (mapping: Record<string, string>) => void;
}) {
  const [mapping, setMapping] = useState<Record<string, string>>(currentMapping);

  const sourceFields = useMemo(() => {
    const props = sourceContract?.properties || sourceContract || {};
    return Object.keys(props);
  }, [sourceContract]);

  const targetFields = useMemo(() => {
    const props = targetContract?.properties || targetContract || {};
    return Object.keys(props);
  }, [targetContract]);

  const handleAutoMap = () => {
    const newMapping = { ...mapping };
    targetFields.forEach((target) => {
      // Simple case-insensitive match
      const match = sourceFields.find((s) => s.toLowerCase() === target.toLowerCase());
      if (match) {
        newMapping[target] = `{{ input_data.${match} }}`;
      }
    });
    setMapping(newMapping);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[80vh]">
        <div className="p-4 border-b flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-bold text-gray-800">Field Mapper</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-full">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-4 bg-blue-50 border-b flex items-center justify-between">
          <p className="text-xs text-blue-700 flex items-center gap-2">
            <Info size={14} />
            Map fields from the previous node's output to the next node's input.
          </p>
          <button
            onClick={handleAutoMap}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-lg transition-all"
          >
            <Wand2 size={14} />
            Auto-map Fields
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-400 border-b">
                <th className="pb-2 font-semibold">Target Field (Input)</th>
                <th className="pb-2 font-semibold text-center">→</th>
                <th className="pb-2 font-semibold">Source Data (Jinja2)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {targetFields.map((field) => (
                <tr key={field} className="group">
                  <td className="py-3 font-medium text-gray-700">{field}</td>
                  <td className="py-3 text-center text-gray-300">→</td>
                  <td className="py-3">
                    <input
                      type="text"
                      value={mapping[field] || ''}
                      onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                      placeholder="{{ input_data.field_name }}"
                      className="w-full border rounded-lg px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t bg-gray-50 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800"
          >
            Cancel
          </button>
          <button
            onClick={() => onSaveMapping(mapping)}
            className="px-6 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold rounded-lg"
          >
            Apply Mapping
          </button>
        </div>
      </div>
    </div>
  );
}

/** Type representing agent-specific configuration values */
type NodeProperties = Record<string, PropertyValue>;
/** Type for the generic node data object stored in ReactFlow */
type NodeData = Record<string, PropertyValue | NodeProperties | undefined>;

interface PropertiesPanelProps {
  /** The ReactFlow node currently selected on the canvas */
  selectedNode: Node | null;
  /** The ReactFlow edge currently selected on the canvas */
  selectedEdge?: Edge | null;
  /** Callback fired when the close button is clicked (non-optional) */
  onClose: () => void;
  /** Callback to propagate data changes back to the workflow state (local ReactFlow update only) */
  onUpdateNode: (nodeId: string, newData: NodeData) => void;
  onUpdateEdge?: (edgeId: string, newEdge: Partial<Edge>) => void;
  /** Callback for global save action */
  onSave?: () => void;
  /** The ID of the current workflow (agent) */
  workflowId?: string;
  /** Callback to explicitly save instance-specific properties to the backend */
  onSaveInstanceProperties: (nodeId: string, properties: NodeProperties) => Promise<void>;
  /** Callback to delete node from canvas */
  onDeleteNode?: (nodeId: string) => void;
  onOpenMapper?: () => void;
  hasPredecessor?: boolean;
  userRole?: string;
  sourceContract?: Record<string, any> | null;
  sourceNodeName?: string;
  /** Full upstream ancestor tree with both output_contract & input_contract (PRD-EXEC-001 / FE-9) */
  upstreamAncestors?: UpstreamAncestorNode[];
  workflowVariables?: string[];
  /* ============================================================================
     BLOCK COMMENT: MINIMIZABLE PROPERTIES SIDEBAR PROPS
     Reference: EPIC-PROPS-SIDEBAR-001 / STORY-PROPS-MINIMIZE-001
     Description:
       Controls whether the 340px PropertiesPanel pane is minimized/hidden so
       the workflow design canvas extends to maximum width.
     ============================================================================ */
  isMinimized?: boolean;
  onToggleMinimize?: () => void;
}

/**
 * PropertiesPanel - Sidebar component for editing agent node configurations.
 *
 * It dynamically renders form fields
 * and allows editing basic metadata like name and description.
 */
export default function PropertiesPanel({
  selectedNode,
  selectedEdge,
  onClose,
  onUpdateNode, // Keep original name, but its behavior is now just local state update
  onUpdateEdge,
  onSaveInstanceProperties, // New prop for explicit instance property saving
  onSave,
  workflowId,
  onDeleteNode,
  onOpenMapper,
  hasPredecessor = false,
  userRole,
  sourceContract,
  sourceNodeName = 'Upstream Node',
  upstreamAncestors = [],
  workflowVariables = [],
  isMinimized = false,
  onToggleMinimize,
}: PropertiesPanelProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [credentials, setCredentials] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [showAuthForm, setShowAuthForm] = useState<string | null>(null);
  const [newConn, setNewConn] = useState({ name: '', clientId: '', clientSecret: '' });
  const [activeFieldKey, setActiveFieldKey] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [viewMode, setViewMode] = useState<'config' | 'contract'>('config');
  const [isGeneratorModalOpen, setIsGeneratorModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [tier1DrawerResourceId, setTier1DrawerResourceId] = useState<string | null>(null);
  const canEditTier1 = userRole === 'system_admin' || userRole === 'tenant_admin';
  const tier1MetaQuery = useQuery({
    ...studioQueries.tools({ tab: 'all', taxonomy: 'all', limit: 100 }),
    enabled: Boolean(tier1DrawerResourceId),
  });
  const selectedTier1ResourceId: string | null = (() => {
    const d = (selectedNode?.data as any) || {};
    return d.parent_resource_id || d.node_config_id || d.resource_id || null;
  })();
  const [generatorModalType, setGeneratorModalType] = useState<'input' | 'output'>('input');
  const [activeOutputPickerField, setActiveOutputPickerField] = useState<string | null>(null);
  const [activeApprovalRulePickerIdx, setActiveApprovalRulePickerIdx] = useState<number | null>(null);
  const [activeSetVarPickerIdx, setActiveSetVarPickerIdx] = useState<number | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    inputContractParams: false,
    parameters: false,
    mapping: false,
    system: true,
  });

  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  // Local state for fetched contracts and properties from API
  const [inputContract, setInputContract] = useState<any>({});
  const [outputContract, setOutputContract] = useState<any>({});
  const [properties, setProperties] = useState<NodeProperties>({});
  const [systemProperties, setSystemProperties] = useState<NodeProperties>({});
  const [fetchedPropertySchema, setFetchedPropertySchema] = useState<any[] | null>(null);
  const [selectedProfileParams, setSelectedProfileParams] = useState<Record<string, any>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [kbList, setKbList] = useState<{ id: number; name: string }[]>([]);

  useEffect(() => {
    setSelectedProfileParams({});
    setFetchedPropertySchema(null);
  }, [selectedNode?.id]);

  // Close the modal with Escape unless a nested generator modal is open
  useEffect(() => {
    if (
      isMinimized ||
      (!selectedNode && !selectedEdge) ||
      isGeneratorModalOpen ||
      isScheduleModalOpen
    ) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (onToggleMinimize) {
          onToggleMinimize();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isMinimized,
    selectedNode,
    selectedEdge,
    isGeneratorModalOpen,
    isScheduleModalOpen,
    onToggleMinimize,
    onClose,
  ]);

  useEffect(() => {
    if (!selectedNode) return;
    const propertySchema = (selectedNode.data as any)?.propertySchema || [];
    const hasKbField = propertySchema.some((f: any) => f.key === 'knowledge_base_ids');
    if (hasKbField) {
      api
        .getKnowledgeBases()
        .then((res) => {
          setKbList(res || []);
        })
        .catch((err) => console.error('Failed to load KBs for properties panel:', err));
    }
  }, [selectedNode?.id]);

  const systemKeys = Object.keys(systemProperties);
  const userPropsArray = ensureArray((selectedNode?.data as any)?.user_properties);
  const systemPropsArray = ensureArray((selectedNode?.data as any)?.system_properties);
  const localSchemaArray = ensureArray(
    (selectedNode?.data as any)?.propertySchema || (selectedNode?.data as any)?.property_schema,
  );
  // Prefer authoritative live property_schema fetched from backend (manifest SOT) over stale node JSON
  const schemaArray = fetchedPropertySchema !== null ? fetchedPropertySchema : localSchemaArray;

  /* ============================================================================
     BLOCK COMMENT: STRICT SCHEMA-DRIVEN PROPERTY GENERATOR (MANIFEST SOT)
     Description:
       Only properties defined in the node's `property_schema` (`category !== 'system'`)
       or `user_properties` schema are generated in the Properties panel. Stale or
       undeclared keys present in saved `properties` blobs are never rendered.
     ============================================================================ */
  const userDefinedKeys = new Set(
    fetchedPropertySchema !== null
      ? schemaArray
          .filter((f: any) => f?.category !== 'system')
          .map((f: any) => f?.key)
          .filter(Boolean)
      : [
          ...userPropsArray.map((f: any) => f?.key).filter(Boolean),
          ...schemaArray
            .filter((f: any) => f?.category === 'user')
            .map((f: any) => f?.key)
            .filter(Boolean),
        ],
  );

  const onlySystemSchemaKeys = new Set(
    schemaArray
      .filter((f: any) => f?.category === 'system' && !userDefinedKeys.has(f?.key))
      .map((f: any) => f?.key),
  );
  const onlySystemKeys = new Set(systemKeys.filter((k) => !userDefinedKeys.has(k)));

  const schemaByKey: Record<string, any> = schemaArray.reduce((acc: Record<string, any>, f: any) => {
    if (f?.key) acc[f.key] = f;
    return acc;
  }, {});
  const userSchemaByKey: Record<string, any> = userPropsArray.reduce(
    (acc: Record<string, any>, f: any) => {
      if (f?.key) acc[f.key] = f;
      return acc;
    },
    {},
  );

  const hasDeclaredSchema = schemaArray.length > 0 || userPropsArray.length > 0;
  const allParamKeys = Array.from(
    new Set(
      hasDeclaredSchema
        ? fetchedPropertySchema !== null
          ? schemaArray
              .filter((f: any) => f?.category !== 'system')
              .map((f: any) => f?.key)
              .filter(Boolean)
          : [
              ...schemaArray
                .filter((f: any) => f?.category !== 'system' || userDefinedKeys.has(f?.key))
                .map((f: any) => f?.key)
                .filter(Boolean),
              ...userPropsArray.map((f: any) => f?.key).filter(Boolean),
            ]
        : Object.keys(properties),
    ),
  );

  const IGNORED_METADATA_KEYS = new Set([
    'created_at',
    'updated_at',
    'last_updated',
    'last_updated_at',
    'id',
    'customer_id',
    'node_type',
    'version',
    'created_by',
    'tenant_id',
    '__base_node__',
  ]);

  const entries = allParamKeys
    .filter(
      (key) =>
        key.toLowerCase() !== 'mapping_template' &&
        !onlySystemKeys.has(key) &&
        !onlySystemSchemaKeys.has(key) &&
        !IGNORED_METADATA_KEYS.has(key.toLowerCase()),
    )
    .map((key) => {
      // Preserve explicit empty string "" when user clears an input (do not snap back to schema default).
      if (Object.prototype.hasOwnProperty.call(properties, key)) {
        const raw = properties[key];
        if (raw !== undefined && raw !== null) return [key, raw] as [string, any];
      }
      const uSch = userSchemaByKey[key];
      if (uSch) {
        const uVal = resolveSchemaEntryValue(uSch);
        if (uVal !== undefined && uVal !== null && uVal !== '') return [key, uVal] as [string, any];
      }
      const sch = schemaByKey[key];
      if (sch) {
        const sVal = resolveSchemaEntryValue(sch);
        if (sVal !== undefined && sVal !== null && sVal !== '') return [key, sVal] as [string, any];
      }
      if (systemProperties[key] !== undefined && systemProperties[key] !== null) {
        return [key, systemProperties[key]] as [string, any];
      }
      return [key, ''] as [string, any];
    });

  const systemEntries = Object.entries(systemProperties).filter(
    ([key]) =>
      !IGNORED_METADATA_KEYS.has(key.toLowerCase()) &&
      !userDefinedKeys.has(key) &&
      // EPIC-LLM-001: Never display secret_to_non_admin system properties (e.g. system_prompt) in Workflow Builder.
      !schemaByKey[key]?.secret_to_non_admin &&
      key !== 'system_prompt',
  );

  // Extract input_contract rules for inline Input Parameters configuration (EPIC-PROPS-CONTRACT-001)
  const inputContractRules = useMemo(() => {
    if (!inputContract) return [];
    let parsed = inputContract;
    if (typeof inputContract === 'string') {
      try {
        parsed = JSON.parse(inputContract);
      } catch {
        return [];
      }
    }
    if (Array.isArray(parsed?.rules)) {
      return parsed.rules.filter((r: any) => r && (r.field_name || r.name));
    }
    if (parsed?.properties && typeof parsed.properties === 'object') {
      const reqList = Array.isArray(parsed.required) ? parsed.required : [];
      return Object.entries(parsed.properties).map(([k, v]: [string, any]) => ({
        field_name: k,
        field_type: v?.type || 'string',
        required: Boolean(v?.required || reqList.includes(k)),
        allowed_values: v?.allowed_values || v?.enum || [],
        default: v?.default,
        description: v?.description || '',
      }));
    }
    return [];
  }, [inputContract]);

  // Extract upstream output_contract fields for legacy single-parent fallback
  const upstreamOutputFields = useMemo(() => {
    if (!sourceContract) return [];
    const schema = normalizeContract(sourceContract);
    const tree = buildTreeFromSchema(schema);
    const flat: { path: string; type: string }[] = [];
    const walk = (nodes: ContractTreeNode[]) => {
      nodes.forEach((n) => {
        flat.push({ path: n.path, type: n.type });
        if (n.children && n.children.length > 0) walk(n.children);
      });
    };
    walk(tree);
    return flat;
  }, [sourceContract]);

  // Extract full upstream ancestor tree (Output + Input contracts per ancestor node, PRD-EXEC-001 / FE-9)
  const upstreamAncestorFieldGroups = useMemo(() => {
    const extractFlat = (contract: any): { path: string; type: string }[] => {
      if (!contract) return [];
      const schema = normalizeContract(contract);
      const tree = buildTreeFromSchema(schema);
      const flat: { path: string; type: string }[] = [];
      const walk = (nodesList: ContractTreeNode[]) => {
        nodesList.forEach((n) => {
          flat.push({ path: n.path, type: n.type });
          if (n.children && n.children.length > 0) walk(n.children);
        });
      };
      walk(tree);
      return flat;
    };

    return (upstreamAncestors || []).map((anc) => ({
      ...anc,
      outputFields: extractFlat(anc.outputContract),
      inputFields: extractFlat(anc.inputContract),
    }));
  }, [upstreamAncestors]);

  const currentMappingBag = useMemo<Record<string, any>>(() => {
    const raw = properties.mapping_template;
    if (!raw) return {};
    if (typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, any>) };
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {
        return {};
      }
    }
    return {};
  }, [properties.mapping_template]);

  const handleInputContractParamChange = (fieldName: string, val: any) => {
    const nextBag = { ...currentMappingBag };
    if (val === undefined) {
      delete nextBag[fieldName];
    } else {
      nextBag[fieldName] = val;
    }
    handlePropertyChange('mapping_template', nextBag as any);
  };

  const handleSaveContract = async (type: 'input' | 'output', newSchema: any) => {
    if (!selectedNode) return;

    const nodeData = selectedNode.data as any;
    const isTriggerNode =
      String(nodeData?.node_type || nodeData?.nodeType || '').toUpperCase() === 'TRIGGER';

    // Keep input_contract and output_contract strictly separated: defining a TRIGGER's
    // incoming payload sets `input_contract` only; downstream `{}` mappers read caller fields
    // via `nodes.<trigger_id>.input.<field>` and HTTP metadata via `nodes.<trigger_id>.output.request.*`.
    const nextInputContract = type === 'input' ? newSchema : inputContract;
    const nextOutputContract = type === 'output' ? newSchema : outputContract;

    if (type === 'input') {
      setInputContract(nextInputContract);
    } else {
      setOutputContract(nextOutputContract);
    }

    const updatedData = {
      ...nodeData,
      input_contract: nextInputContract,
      output_contract: nextOutputContract,
    };
    onUpdateNode(selectedNode.id, updatedData);

    // Immediately persist trigger contract updates to workflow_node_properties and hydrate back.
    if (isTriggerNode && onSaveInstanceProperties && workflowId) {
      setIsSaving(true);
      try {
        const payload = {
          ...properties,
          label: nodeData?.label || nodeData?.name || '',
          input_contract: nextInputContract,
          output_contract: nextOutputContract,
        };
        await onSaveInstanceProperties(selectedNode.id, payload);
        const res = await api.getAgentNodeProperties(workflowId, selectedNode.id);
        if (res) {
          const hydratedIn = res?.input_contract || res?.inputContract || nextInputContract;
          const hydratedOut = res?.output_contract || res?.outputContract || nextOutputContract;
          setInputContract(hydratedIn);
          setOutputContract(hydratedOut);
          onUpdateNode(selectedNode.id, {
            ...updatedData,
            input_contract: hydratedIn,
            output_contract: hydratedOut,
          });
        }
      } catch (err) {
        console.error('Failed to persist trigger contract:', err);
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleCopy = (key: string, value: any) => {
    const copyText =
      typeof value === 'object' && value !== null
        ? JSON.stringify(value, null, 2)
        : String(value ?? '');
    navigator.clipboard.writeText(copyText);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  // Edge editor state
  const [edgeCondition, setEdgeCondition] = useState<string>('');
  const [edgeExpression, setEdgeExpression] = useState<string>('');
  const [sourceOutputPreview, setSourceOutputPreview] = useState<any>(null);
  const [allowedConditions, setAllowedConditions] = useState<string[]>([]);

  useEffect(() => {
    const fetchProviders = async () => {
      try {
        const data = await api.getProviders();
        setProviders(data || []);
      } catch (err) {
        console.error('Failed to load OAuth providers', err);
      }
    };
    fetchProviders();
  }, []);

  const handleStartAuth = (provider: string) => {
    const providerKey = provider || selectedProvider;
    /* ==============================================================================
       BLOCK COMMENT: STRIP CLIENT SECRET FROM BROWSER QUERY URL
       Prevents secret leakage to browser history, logs, and referrers.
       ============================================================================== */
    const url = `/auth/${providerKey}/connect/?client_id=${encodeURIComponent(newConn.clientId)}&name=${encodeURIComponent(newConn.name)}`;
    const width = 600;
    const height = 700;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    window.open(url, 'auth-popup', `width=${width},height=${height},left=${left},top=${top}`);
  };

  useEffect(() => {
    // Reset properties if nothing is selected
    if (!selectedNode && !selectedEdge) {
      setInputContract({});
      setOutputContract({});
      setProperties({});
      setSystemProperties({});
      setSourceOutputPreview(null);
      setAllowedConditions(['success', 'failure']);
      setEdgeCondition('');
      setEdgeExpression('');
      return;
    }

    // Load node properties if selected
    if (selectedNode) {
      let cancelled = false;
      const localData = selectedNode.data as NodeData;
      const localProps = (localData.properties || {}) as NodeProperties;
      const localInContract = (localData.input_contract || localData.inputContract || {}) as Record<string, any>;
      const localOutContract = (localData.output_contract || localData.outputContract || {}) as Record<string, any>;

      setInputContract(localInContract);
      setOutputContract(localOutContract);
      setProperties(localProps);
      setSystemProperties(
        parseSystemProperties(localData.system_properties || localData.systemProperties),
      );

      if (workflowId) {
        api
          .getAgentNodeProperties(workflowId, selectedNode.id)
          .then((res) => {
            if (cancelled || !res) return;
            const apiIn = res?.input_contract || res?.inputContract || {};
            const apiOut = res?.output_contract || res?.outputContract || {};
            const apiProps = (res?.properties || {}) as NodeProperties;

            // Preserve unsaved local edits over stale DB snapshot for regular nodes;
            // for v2 configured tools, always prefer the live tool version's exposed_input_schema.
            const isConfiguredTool = Boolean(
              (localData as any)?.tool_id || (localData as any)?.is_configured_tool,
            );
            setInputContract(
              isConfiguredTool && Object.keys(apiIn).length > 0
                ? apiIn
                : Object.keys(localInContract).length > 0
                  ? localInContract
                  : apiIn,
            );
            setOutputContract(Object.keys(localOutContract).length > 0 ? localOutContract : apiOut);
            setProperties({ ...apiProps, ...localProps });
            setSystemProperties(
              parseSystemProperties(res?.system_level_properties || res?.system_properties || {}),
            );
            const apiSchema = res?.property_schema || res?.propertySchema;
            if (Array.isArray(apiSchema)) {
              setFetchedPropertySchema(apiSchema);
            }
          })
          .catch((err) => console.error('Failed to fetch node contracts', err));
      }

      return () => {
        cancelled = true;
      };
    }

    // Load edge properties if selected
    if (selectedEdge && workflowId) {
      const srcId = String((selectedEdge as any).source || '');
      api
        .getAgentNodeProperties(workflowId || '', srcId)
        .then((res) => {
          setSourceOutputPreview(
            res?.output_example || res?.output_contract || res?.outputContract || null,
          );
          const isApprovalSource =
            String(res?.name || '').toLowerCase() === 'approval_gate' ||
            String(res?.group || '').toLowerCase() === 'governance';
          const declared = (
            (res?.properties?.conditions ||
              res?.user_properties?.conditions ||
              res?.userProperties?.conditions ||
              []) as string[]
          ).filter((c) => c !== 'default');
          setAllowedConditions(
            isApprovalSource
              ? ['approved', 'auto_approved', 'rejected', 'hold', 'escalated', 'expired']
              : declared.length
                ? declared
                : ['success', 'failure'],
          );

          const edgeData = (selectedEdge as any).data || {};
          let currentCondition =
            edgeData.condition ||
            (selectedEdge as any).condition ||
            (selectedEdge as any).sourceHandle ||
            '';
          if (currentCondition === 'source-right' || currentCondition === 'source-bottom') {
            currentCondition = 'default';
          }
          const currentExpression = edgeData.expression || (selectedEdge as any).expression || '';

          setEdgeCondition(currentCondition);
          setEdgeExpression(currentExpression);
        })
        .catch((err) =>
          console.error('Failed to fetch source node properties for edge preview', err),
        );
    } else {
      setSourceOutputPreview(null);
      setAllowedConditions(['success', 'failure', 'default']);
      setEdgeCondition('');
      setEdgeExpression('');
    }
  }, [selectedNode?.id, selectedEdge?.id, workflowId]);

  // Sync properties from selectedNode if they change externally (e.g., from mapping controller or other modals)
  const stringifiedNodeProps = JSON.stringify((selectedNode?.data as any)?.properties || {});
  useEffect(() => {
    if (selectedNode) {
      const nodeProps = ((selectedNode.data as any)?.properties || {}) as NodeProperties;
      if (JSON.stringify(properties) !== JSON.stringify(nodeProps)) {
        setProperties(nodeProps);
      }
    }
  }, [stringifiedNodeProps, selectedNode?.id]);

  const stringifiedInputContract = JSON.stringify(
    (selectedNode?.data as any)?.input_contract || (selectedNode?.data as any)?.inputContract || {},
  );
  const stringifiedOutputContract = JSON.stringify(
    (selectedNode?.data as any)?.output_contract ||
      (selectedNode?.data as any)?.outputContract ||
      {},
  );
  useEffect(() => {
    if (selectedNode) {
      const localData = selectedNode.data as any;
      const nodeInput = localData.input_contract || localData.inputContract || {};
      const nodeOutput = localData.output_contract || localData.outputContract || {};

      if (JSON.stringify(inputContract) !== JSON.stringify(nodeInput)) {
        setInputContract(nodeInput);
      }
      if (JSON.stringify(outputContract) !== JSON.stringify(nodeOutput)) {
        setOutputContract(nodeOutput);
      }
    }
  }, [stringifiedInputContract, stringifiedOutputContract, selectedNode?.id]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'CREDENTIAL_CREATED') {
        const { credentialId, credentialName } = event.data;
        setCredentials((prev) => [
          ...prev,
          { id: credentialId, name: credentialName, type: showAuthForm },
        ]);
        if (activeFieldKey) {
          handlePropertyChange(activeFieldKey, credentialId);
        }
        setShowAuthForm(null);
        setSelectedProvider('');
        setNewConn({ name: '', clientId: '', clientSecret: '' });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [showAuthForm, activeFieldKey]);

  /**
   * Updates a nested property inside the 'properties' bag.
   * Used for agent-specific configurations like API keys, URLs, etc.
   */
  const handlePropertyChange = (key: string, value: PropertyValue) => {
    if (!selectedNode || !onUpdateNode) return;

    const updatedProps = {
      ...properties,
      [key]: value,
    };

    setProperties(updatedProps);

    const nodeData = selectedNode.data as NodeData;
    const newData = {
      ...nodeData,
      properties: updatedProps,
    };

    onUpdateNode(selectedNode.id, newData);
  };

  const handleMultiplePropertiesChange = (updates: Record<string, any>) => {
    if (!selectedNode || !onUpdateNode) return;

    const updatedProps = {
      ...properties,
      ...updates,
    };

    setProperties(updatedProps);

    const nodeData = selectedNode.data as NodeData;
    const newData = {
      ...nodeData,
      properties: updatedProps,
    };

    onUpdateNode(selectedNode.id, newData);
  };

  const handleToggleRequiredField = (fieldKey: string, isReq: boolean) => {
    if (!selectedNode || !onUpdateNode) return;

    // Update required in output_contract rules
    const currentContract = { ...(outputContract || {}) };
    const rules = Array.isArray(currentContract.rules) ? [...currentContract.rules] : [];

    const ruleIdx = rules.findIndex(
      (r: any) => r && (r.field_name === fieldKey || r.name === fieldKey),
    );
    if (ruleIdx >= 0) {
      rules[ruleIdx] = {
        ...rules[ruleIdx],
        required: isReq,
      };
    } else {
      rules.push({
        field_name: fieldKey,
        field_type: 'string',
        required: isReq,
        stateable: false,
      });
    }

    const updatedContract = {
      ...currentContract,
      rules,
    };

    setOutputContract(updatedContract);

    const nodeData = selectedNode.data as any;
    const newData = {
      ...nodeData,
      output_contract: updatedContract,
    };

    onUpdateNode(selectedNode.id, newData);
  };

  const handleToggleStateableField = (fieldKey: string, isState: boolean) => {
    if (!selectedNode || !onUpdateNode) return;

    // Update stateable in output_contract rules
    const currentContract = { ...(outputContract || {}) };
    const rules = Array.isArray(currentContract.rules) ? [...currentContract.rules] : [];

    const ruleIdx = rules.findIndex(
      (r: any) => r && (r.field_name === fieldKey || r.name === fieldKey),
    );
    if (ruleIdx >= 0) {
      rules[ruleIdx] = {
        ...rules[ruleIdx],
        stateable: isState,
      };
    } else {
      rules.push({
        field_name: fieldKey,
        field_type: 'string',
        required: false,
        stateable: isState,
      });
    }

    const updatedContract = {
      ...currentContract,
      rules,
    };

    setOutputContract(updatedContract);

    const nodeData = selectedNode.data as any;
    const newData = {
      ...nodeData,
      output_contract: updatedContract,
    };

    onUpdateNode(selectedNode.id, newData);
  };

  /**
   * Saves the current node's configuration to the global registry (catalog).
   * This updates the master definition for this node type in the database.
   */
  const handleSaveToRegistry = async () => {
    if (!selectedNode) return;
    // This function remains for saving the node type definition to the global registry
    setIsSaving(true);
    try {
      const nodeData = selectedNode.data as any;
      const payload = {
        ...nodeData,

        // Ensure properties are included for the registry update
        properties: nodeData.properties,
        input_contract: nodeData.input_contract,
        output_contract: nodeData.output_contract,
        // Also include other top-level fields that might be edited in AdminPage
        name: nodeData.name,
        label: nodeData.label,
        description: nodeData.description,
        node_type: nodeData.node_type,
        version: nodeData.version,
        category: nodeData.category,
        group: nodeData.group,
        icon: nodeData.icon,
        color: nodeData.color,
      };
      await api.updateNode(payload);
      if (onSave) onSave();
    } catch (error) {
      console.error('Failed to update node registry:', error);
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Saves the current node's instance-specific configuration to the backend.
   * This updates the properties for this specific node within the current workflow.
   */
  const handleSaveInstanceProperties = async () => {
    if (!selectedNode || !onSaveInstanceProperties) return;
    setIsSaving(true);
    try {
      const localData = selectedNode.data as any;
      const nodeName = String(localData?.name || '').toLowerCase();
      const isLlmNode = ['ollama_node', 'openai_node', 'gemini_node'].includes(nodeName);
      if (isLlmNode) {
        // EPIC-LLM-001: Compulsory context mapping check for LLM nodes in Workflow Builder.
        const rawMap = properties.mapping_template;
        let mapObj: Record<string, any> = {};
        if (rawMap && typeof rawMap === 'object') {
          mapObj = rawMap as Record<string, any>;
        } else if (typeof rawMap === 'string' && rawMap.trim()) {
          try {
            mapObj = JSON.parse(rawMap);
          } catch {
            mapObj = {};
          }
        }
        const ctxVal = mapObj.context;
        if (ctxVal === undefined || ctxVal === null || String(ctxVal).trim() === '') {
          alert(
            "Context is compulsory for LLM nodes. Please map the 'context' input parameter to an incoming contract field before saving.",
          );
          setIsSaving(false);
          return;
        }
      }

      const userPropsArray = ensureArray(localData.user_properties);
      const systemPropsArray = ensureArray(localData.system_properties);
      const schemaArray = ensureArray(localData.propertySchema || localData.property_schema);

      const sanitizedProps = { ...properties };
      Object.keys(sanitizedProps).forEach((key) => {
        const catalogSchema = schemaArray.find((f: any) => f && f.key === key) || {};
        const userSchema = userPropsArray.find((f: any) => f && f.key === key) || {};
        const systemSchema = systemPropsArray.find((f: any) => f && f.key === key) || {};
        const fieldSchema = {
          ...catalogSchema,
          ...userSchema,
          ...systemSchema,
          options: catalogSchema.options || userSchema.options || systemSchema.options,
          choices: catalogSchema.choices || userSchema.choices || systemSchema.choices,
          configured_values:
            catalogSchema.configured_values ||
            userSchema.configured_values ||
            systemSchema.configured_values,
          values: catalogSchema.values || userSchema.values || systemSchema.values,
        };

        if (fieldSchema && fieldSchema.key) {
          const fieldType = fieldSchema.type || fieldSchema.field_type;
          if (fieldType === 'choice' && !fieldSchema.multiple) {
            const rawOptions = getRawChoiceOptions(
              fieldSchema,
              key,
              systemProperties,
              sanitizedProps[key],
            );
            const options = parseChoiceOptions(rawOptions);
            const valStr = String(sanitizedProps[key] ?? '').trim();
            if (valStr.includes(',')) {
              const opts = options.length > 0 ? options : parseChoiceOptions(valStr);
              if (opts.length > 0) {
                sanitizedProps[key] = opts[0];
              }
            } else if (!valStr && options.length > 0) {
              sanitizedProps[key] = options[0];
            }
          }
        }
      });

      const payload = {
        ...sanitizedProps,
        label: (selectedNode.data as any).label || (selectedNode.data as any).name || '',
        input_contract: inputContract,
        output_contract: outputContract,
      };
      await onSaveInstanceProperties(selectedNode.id, payload);

      // Refresh the panel's data from the backend to ensure consistency and resolve defaults
      const res = await api.getAgentNodeProperties(workflowId || '', selectedNode.id);
      if (res) {
        const mergedProps = { ...sanitizedProps, ...(res?.properties || {}) };
        const mergedIn = res?.input_contract || res?.inputContract || inputContract;
        const mergedOut = res?.output_contract || res?.outputContract || outputContract;
        setInputContract(mergedIn);
        setOutputContract(mergedOut);
        setProperties(mergedProps);
        setSystemProperties(
          parseSystemProperties(res?.system_level_properties || res?.system_properties || {}),
        );

        // Also sync the resolved values back to the canvas/reactflow node data
        const nodeData = selectedNode.data as NodeData;
        const newData = {
          ...nodeData,
          properties: mergedProps,
          input_contract: mergedIn,
          output_contract: mergedOut,
          property_schema:
            res?.property_schema || res?.propertySchema || nodeData.property_schema || [],
          propertySchema:
            res?.property_schema || res?.propertySchema || nodeData.propertySchema || [],
        };
        onUpdateNode(selectedNode.id, newData);
      }
    } catch (error) {
      console.error('Failed to save node instance properties:', error);
    } finally {
      setIsSaving(false);
    }
  };

  /** Helper to safely retrieve current value or appropriate default for the field type */
  const getPropertyValue = (properties: NodeProperties, field: NodePropertyDefinition) => {
    if (properties[field.key] !== undefined) return properties[field.key];
    if (field.default !== undefined && field.default !== null) return field.default;
    // EPIC-NODE-PROPS-UI-001: widen to string so 'select' / 'text area' aliases are accepted
    const fieldType = String(field.type || (field as any).field_type || '').toLowerCase();
    if (fieldType === 'boolean') return false;
    if (field.multiple) return [];
    return '';
  };

  /** Renders the appropriate UI input based on the field definition from the agent schema */
  const renderPropertyField = (
    field: NodePropertyDefinition,
    userProps: NodeProperties,
    systemProps: NodeProperties,
  ) => {
    const hasUserValue = userProps.hasOwnProperty(field.key);
    const isSystem = systemProps.hasOwnProperty(field.key) && !hasUserValue;
    const value = hasUserValue
      ? userProps[field.key]
      : systemProps.hasOwnProperty(field.key)
        ? systemProps[field.key]
        : getPropertyValue(userProps, field);
    const isDisabled = Boolean((field as any).readonly || (field as any).readOnly);
    // EPIC-NODE-PROPS-UI-001: widen to string so 'select' / 'text area' aliases are accepted
    const fieldType = String(field.type || (field as any).field_type || '').toLowerCase();
    const displayValue =
      (isSystem || hasUserValue) && fieldType === 'password' && value
        ? '••••••••'
        : String(value ?? '');

    // Boolean Toggle
    if (fieldType === 'boolean') {
      return (
        <div key={field.key} className="flex flex-col gap-1.5">
          <label
            className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-4 py-3 text-sm text-black cursor-help"
            title={field.description}
          >
            <span className="font-medium flex items-center gap-1.5">
              {field.label}
              <InfoTooltip text={field.description} />
            </span>
            <input
              type="checkbox"
              checked={Boolean(value)}
              disabled={isDisabled}
              onChange={(event) =>
                !isDisabled && handlePropertyChange(field.key, event.target.checked)
              }
              className="h-4 w-4 accent-bg-primary"
            />
          </label>
        </div>
      );
    }

    // OAuth Configuration and Connection Flow
    if (fieldType === 'oauth') {
      const clientIdKey = `${field.key}_client_id`;
      const clientSecretKey = `${field.key}_client_secret`;
      const credentialId = String(value || '');

      const clientId = String(isSystem ? systemProps[clientIdKey] : userProps[clientIdKey] || '');
      const clientSecret = String(
        isSystem ? systemProps[clientSecretKey] : userProps[clientSecretKey] || '',
      );

      return (
        <div
          key={field.key}
          className="space-y-4 p-4 border rounded-xl h-full overflow-hidden bg-slate-50 shadow-sm transition-all"
        >
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              {field.label}
            </label>
            {credentialId && (
              <span className="flex items-center gap-1 text-[10px] font-bold text-green-600 bg-success-container-50 px-2 py-0.5 rounded-full border border-green-200">
                <div className="w-1.5 h-1.5 rounded-full bg-success-container-500" />
                CONNECTED
              </span>
            )}
          </div>

          <div className="space-y-3">
            {providers && Array.isArray(providers) && providers.length > 0 && (
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Provider
                </label>
                <select
                  value={String(
                    selectedProvider ||
                      (isSystem
                        ? systemProps[`${field.key}_provider`]
                        : (userProps[`${field.key}_provider`] as string)) ||
                      '',
                  )}
                  disabled={isDisabled}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all disabled:bg-gray-100"
                >
                  <option value="">Choose OAuth Provider...</option>
                  {providers.map((p: any) => (
                    <option key={p.id} value={p.name}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Client ID
                </label>
                <input
                  type="text"
                  value={clientId}
                  disabled={isDisabled}
                  onChange={(e) => !isDisabled && handlePropertyChange(clientIdKey, e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="e.g. 8234-abc..."
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Client Secret
                </label>
                <input
                  type="password"
                  value={clientSecret}
                  disabled={isDisabled}
                  onChange={(e) =>
                    !isDisabled && handlePropertyChange(clientSecretKey, e.target.value)
                  }
                  className="w-full border rounded-lg px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="••••••••••••"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              disabled={isDisabled || !clientId || !selectedProvider}
              onClick={() => {
                setActiveFieldKey(field.key);
                const providerKey = selectedProvider;
                /* ==============================================================================
                   BLOCK COMMENT: REMOVE CLIENT SECRET FROM BROWSER CONNECT URL
                   ============================================================================== */
                const url = `/api/oauth/google/connect?client_id=${encodeURIComponent(clientId)}&workflow_id=${encodeURIComponent(workflowId || '')}&node_id=${encodeURIComponent(selectedNode?.id || '')}`;

                const width = 600;
                const height = 700;
                const left = window.screenX + (window.outerWidth - width) / 2;
                const top = window.screenY + (window.outerHeight - height) / 2;
                window.open(
                  url,
                  'auth-popup',
                  `width=${width},height=${height},left=${left},top=${top}`,
                );
              }}
              className={`w-full py-2.5 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 ${
                credentialId
                  ? 'bg-white border border-blue-200 text-primary hover:bg-blue-50'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-slate-300 disabled:shadow-none'
              }`}
            >
              {credentialId ? 'Reconnect Account' : 'Authenticate & Connect'}
            </button>
          </div>

          {/* {field.description && (
            <p className="text-[10px] text-slate-400 leading-tight bg-slate-100 p-2 rounded-md border border-slate-200 italic">
              {field.description}
            </p>
          )} */}
        </div>
      );
    }

    // Source Configuration
    if (fieldType === 'source' || Boolean(field.source)) {
      const propVal = value !== undefined && value !== null ? value : '';

      return (
        <SourcePropertyField
          key={field.key}
          field={field}
          isDisabled={isDisabled}
          propVal={propVal}
          handlePropertyChange={handlePropertyChange}
        />
      );
    }

    // Choice Selection
    // EPIC-NODE-PROPS-UI-001: support choice/select; multi-select renders inline checkbox list
    if (fieldType === 'choice' || fieldType === 'select') {
      const isMultiSelect = Boolean(field.multiple || (field as any).multi_select);
      const effVal =
        value !== undefined && value !== null && value !== '' ? value : (field as any).default;
      const rawOptions = getRawChoiceOptions(
        field,
        field.key,
        systemProps,
        isMultiSelect ? undefined : effVal,
      );

      let options = parseChoiceOptions(rawOptions);
      const strVal =
        effVal !== undefined && effVal !== null && !Array.isArray(effVal) ? String(effVal) : '';
      if (!isMultiSelect && strVal && !strVal.includes(',') && !options.includes(strVal)) {
        options = [strVal, ...options];
      }
      const selectedValue = options.includes(strVal) ? strVal : options[0] || '';

      // Multi-select mode
      if (isMultiSelect) {
        return (
          <div key={field.key}>
            <label
              className="block text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5 cursor-help"
              title={field.description}
            >
              {field.label}
              <InfoTooltip text={field.description} />
            </label>
            <ChoiceCheckboxList
              disabled={isDisabled}
              selected={toSelectedList(effVal)}
              options={options}
              onChange={(values) => handlePropertyChange(field.key, values)}
            />
          </div>
        );
      }

      // Single dropdown mode
      return (
        <div key={field.key}>
          <label
            className="block text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5 cursor-help"
            title={field.description}
          >
            {field.label}
            <InfoTooltip text={field.description} />
          </label>
          <select
            disabled={false}
            value={selectedValue}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
              handlePropertyChange(field.key, event.target.value)
            }
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {options.map((option, idx) => (
              <option key={`${option}-${idx}`} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      );
    }

    // File path picker
    if (fieldType === 'path') {
      const propVal = value !== undefined && value !== null ? String(value) : '';
      return (
        <PathPropertyField
          key={field.key}
          field={field}
          isDisabled={isDisabled}
          value={propVal}
          handlePropertyChange={handlePropertyChange}
        />
      );
    }

    // Multiline text area (EPIC-NODE-PROPS-UI-001: accept 'textarea' / 'text area')
    if (fieldType === 'textarea' || fieldType === 'text area' || fieldType === 'text_area') {
      const taVal =
        value !== undefined && value !== null && value !== '' ? value : (field as any).default;
      return (
        <div key={field.key}>
          <label
            className="block text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5 cursor-help"
            title={field.description}
          >
            {field.label}
            <InfoTooltip text={field.description} />
          </label>
          <textarea
            disabled={isDisabled}
            value={String(taVal ?? '')}
            placeholder={field.placeholder}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
              !isDisabled && handlePropertyChange(field.key, event.target.value)
            }
            className="h-28 w-full resize-y rounded-lg border border-gray-300 px-4 py-2.5 font-mono text-sm bg-white text-black focus:outline-none focus:border-blue-500"
          />
        </div>
      );
    }

    // Standard inputs: text, password, number
    return (
      <div key={field.key}>
        <label
          className="block text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5 cursor-help"
          title={field.description}
        >
          {field.label}
          <InfoTooltip text={field.description} />
        </label>
        <input
          type={fieldType === 'password' ? 'password' : fieldType === 'number' ? 'number' : 'text'}
          disabled={isDisabled}
          value={displayValue}
          placeholder={field.placeholder}
          onChange={(event) =>
            !isDisabled &&
            handlePropertyChange(
              field.key,
              fieldType === 'number' ? Number(event.target.value) : event.target.value,
            )
          }
          className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm bg-white text-black focus:outline-none focus:border-blue-500"
        />
      </div>
    );
  };

  /* ============================================================================
     BLOCK COMMENT: WIDE MODAL NODE / EDGE INSPECTOR
     Description:
       When minimized or nothing is selected, returns null so the right-hand
       panel completely disappears and the WorkflowCanvas spans 100% width.
       When open, renders a spacious centered 2-column modal (left: config /
       parameters, right: data contracts / upstream template reference) so
       designers have ample room without constraining the canvas.
     ============================================================================ */
  const handleMinimize = () => {
    if (onToggleMinimize) {
      onToggleMinimize();
    } else {
      onClose();
    }
  };

  if (isMinimized || (!selectedNode && !selectedEdge)) {
    return null;
  }

  // If an edge is selected, render the wide 2-column Edge Editor modal
  if (selectedEdge) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4 sm:p-6"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) handleMinimize();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Connection Settings"
          className="w-full max-w-4xl max-h-[88vh] rounded-2xl border border-properties-border bg-properties-bg text-properties-fg shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-border flex items-center justify-between shrink-0 bg-card">
            <div className="font-bold text-sm text-foreground flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <ArrowRightLeft className="w-4 h-4" />
              </div>
              <div>
                <div className="leading-tight">Connection Settings</div>
                <div className="text-[11px] font-normal text-muted-foreground">
                  Configure branch condition and expression for this edge
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleMinimize}
              title="Close Properties"
              aria-label="Close Properties"
              className="p-2 hover:bg-surface-container rounded-xl text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border overflow-hidden">
            {/* Left column: Source output sample */}
            <div className="lg:col-span-5 p-6 space-y-2 overflow-y-auto custom-scrollbar bg-surface-container/30">
              <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                Source Output Sample
              </label>
              <pre className="p-4 bg-slate-950 text-emerald-400 text-xs rounded-xl overflow-x-auto font-mono border border-slate-800 shadow-inner max-h-[55vh] custom-scrollbar">
                {JSON.stringify(sourceOutputPreview || {}, null, 2)}
              </pre>
            </div>

            {/* Right column: Branch condition & expression */}
            <div className="lg:col-span-7 p-6 space-y-5 overflow-y-auto custom-scrollbar bg-card">
              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                  Branch Condition
                </label>
                <select
                  value={allowedConditions.includes(edgeCondition) ? edgeCondition : 'custom'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') {
                      setEdgeCondition('');
                    } else {
                      setEdgeCondition(val);
                    }
                  }}
                  className="w-full border border-border focus:border-primary rounded-xl px-3 py-2.5 text-sm bg-background text-foreground outline-none transition-all cursor-pointer"
                >
                  {allowedConditions.map((c) => (
                    <option key={c} value={c}>
                      {c.toUpperCase()}
                    </option>
                  ))}
                  <option value="custom">Custom Condition Variable...</option>
                </select>

                {(!allowedConditions.includes(edgeCondition) || edgeCondition === '') && (
                  <input
                    type="text"
                    value={edgeCondition}
                    onChange={(e) => setEdgeCondition(e.target.value)}
                    placeholder="Enter custom condition name (e.g. is_safe)"
                    className="w-full border border-outline focus:border-primary rounded-xl px-3 py-2.5 text-xs font-mono text-foreground bg-background outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                  />
                )}
                <p className="text-xs text-muted-foreground leading-normal">
                  Define when execution traverses this path.
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                  Condition Expression (Optional)
                </label>
                <textarea
                  value={edgeExpression}
                  onChange={(e) => setEdgeExpression(e.target.value)}
                  placeholder={'e.g. output.score > 0.5 or output.intent == "cancel"'}
                  className="w-full border border-border focus:border-primary rounded-xl px-3 py-2.5 text-xs font-mono h-36 bg-background text-foreground outline-none focus:ring-2 focus:ring-primary/20 transition-all resize-y"
                />
                <p className="text-xs text-muted-foreground leading-normal">
                  JavaScript expression evaluated against source node output. Prefix variables with{' '}
                  <code className="bg-surface-container px-1.5 py-0.5 rounded text-[11px] font-mono">
                    output.
                  </code>
                  .
                </p>
              </div>
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-border bg-surface-container/30 shrink-0 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleMinimize}
              className="px-4 py-2 text-xs font-semibold text-on-surface-variant bg-card border border-border hover:bg-surface-container rounded-xl transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (onUpdateEdge && selectedEdge) {
                  const trimmedCondition = (edgeCondition || '').trim();
                  const trimmedExpression = (edgeExpression || '').trim();

                  if (trimmedExpression && !trimmedCondition) {
                    alert(
                      'Please specify a condition name/label for your custom expression (e.g. is_safe, high_profit).',
                    );
                    return;
                  }

                  onUpdateEdge(selectedEdge.id || `${selectedEdge.source}_${selectedEdge.target}`, {
                    condition: trimmedCondition,
                    expression: trimmedExpression,
                  } as any);
                }
              }}
              className="px-5 py-2 text-xs font-bold text-primary-foreground bg-primary hover:bg-primary/90 rounded-xl shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              Save Connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  const inputTree = buildTreeFromSchema(normalizeContract(inputContract));
  const outputTree = buildTreeFromSchema(normalizeContract(outputContract));
  const contractNodeName = String((selectedNode?.data as any)?.name || '');
  // STORY-TRIGGER-CONTRACT-001: Gate custom payload contract editing strictly on TRIGGER nodes.
  const isTriggerNode =
    String(
      (selectedNode?.data as any)?.node_type || (selectedNode?.data as any)?.nodeType || '',
    ).toUpperCase() === 'TRIGGER';
  const isNlpNode = contractNodeName === 'nlp_query_analyzer';
  const canEditOutputContract = userRole !== 'user' || isTriggerNode || isNlpNode;

  const formatLabel = (k: string) => formatIdentifierToTitleCase(k);

  // Preserve intentional mixed-case schema labels (e.g. "Send as HTML"), but normalize raw snake_case/lowercase ones.
  const resolveFieldLabel = (rawLabel: string | undefined, key: string) => {
    const trimmed = typeof rawLabel === 'string' ? rawLabel.trim() : '';
    if (!trimmed) return formatLabel(key);
    if (trimmed.includes('_') || trimmed === trimmed.toLowerCase()) {
      return formatLabel(trimmed);
    }
    return trimmed;
  };

  const isTrigger = isTriggerNode;

  const renderContractsColumn = () => (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex justify-between items-center gap-2">
          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
            Input Structure
          </label>
          {isTriggerNode ? (
            <button
              type="button"
              onClick={() => {
                setGeneratorModalType('input');
                setIsGeneratorModalOpen(true);
              }}
              className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100/80 px-2 py-1 rounded-md transition-colors cursor-pointer border border-emerald-200"
            >
              <Sparkles className="w-2.5 h-2.5" />
              Define from JSON
            </button>
          ) : (
            <span className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground bg-surface-container px-1.5 py-0.5 rounded border border-border tracking-wide uppercase">
              <Lock className="w-2.5 h-2.5" />
              Read-only
            </span>
          )}
        </div>
        <div className="p-3 bg-card rounded-xl border border-border shadow-inner max-h-64 overflow-y-auto custom-scrollbar flex">
          {inputTree.length > 0 ? (
            <ContractTreeRenderer nodes={inputTree} />
          ) : (
            <span className="text-[11px] text-muted-foreground italic">
              No input fields defined.
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between items-center gap-2">
          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
            Output Structure
          </label>
        </div>
        <div className="p-3 bg-card rounded-xl border border-border shadow-inner max-h-64 overflow-y-auto custom-scrollbar flex">
          {outputTree.length > 0 ? (
            <ContractTreeRenderer
              nodes={outputTree}
              isOutput={true}
              readOnly={!canEditOutputContract}
              onToggleRequired={(path, isReq) =>
                canEditOutputContract && handleToggleRequiredField(path, isReq)
              }
              onToggleStateable={(path, isState) =>
                canEditOutputContract && handleToggleStateableField(path, isState)
              }
            />
          ) : (
            <span className="text-[11px] text-muted-foreground italic">
              No output fields defined.
            </span>
          )}
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground leading-relaxed italic bg-primary/5 p-3 rounded-xl border border-primary/15">
        Inject data values dynamically from upstream nodes using
        <code className="bg-card px-1.5 py-0.5 rounded text-[10px] font-mono text-primary mx-1 font-bold border border-border">
          {'{{ node_id.output_key }}'}
        </code>
        syntax in text parameters.
      </p>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleMinimize();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Configure Node"
        className="w-full max-w-6xl h-[88vh] rounded-2xl border border-properties-border bg-card text-properties-fg shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header with inline Node Label input */}
        <div className="px-6 py-3.5 border-b border-border flex items-center justify-between gap-4 shrink-0 bg-card">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 max-w-md">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                  Configure Node
                </span>
                {contractNodeName && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container text-muted-foreground border border-border truncate">
                    {contractNodeName}
                  </span>
                )}
              </div>
              <input
                type="text"
                aria-label="Node Label / Display Name"
                value={String(
                  selectedNode
                    ? (selectedNode.data as any).label || (selectedNode.data as any).name || ''
                    : '',
                )}
                onChange={(e) => {
                  if (!selectedNode) return;
                  const val = e.target.value;
                  onUpdateNode(selectedNode.id, {
                    ...(selectedNode.data as any),
                    label: val,
                  });
                }}
                placeholder="e.g. LLM Node"
                className="w-full border border-border focus:border-primary rounded-lg px-2.5 py-1 text-sm bg-background text-foreground outline-none focus:ring-2 focus:ring-primary/20 transition-all font-semibold"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleMinimize}
            title="Close Properties"
            aria-label="Close Properties"
            className="p-2 hover:bg-surface-container rounded-xl text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile/tablet Tab Switcher (both columns show side-by-side on lg+) */}
        <div
          role="tablist"
          aria-label="Node inspector views"
          className="flex lg:hidden border-b border-border text-xs font-semibold text-muted-foreground shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'config'}
            onClick={() => setViewMode('config')}
            className={`flex-1 py-2.5 text-center transition-colors cursor-pointer border-b-2 ${
              viewMode === 'config'
                ? 'bg-card text-primary border-primary'
                : 'bg-surface-container/60 border-transparent hover:bg-surface-container hover:text-foreground'
            }`}
          >
            Properties
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'contract'}
            onClick={() => setViewMode('contract')}
            className={`flex-1 py-2.5 text-center transition-colors cursor-pointer border-b-2 ${
              viewMode === 'contract'
                ? 'bg-card text-primary border-primary'
                : 'bg-surface-container/60 border-transparent hover:bg-surface-container hover:text-foreground'
            }`}
          >
            Data Contracts
          </button>
        </div>

        {/* 2-Column Body: Left = Properties/Config, Right = Data Contracts */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div
            className={`${
              viewMode === 'config' ? 'block' : 'hidden lg:block'
            } lg:col-span-7 xl:col-span-8 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-5 bg-card`}
          >
            {(() => {
              return (
                <div className="space-y-4">
              {/* ====================================================================
                  BLOCK COMMENT: INLINE INPUT PARAMETERS (input_contract) SECTION
                  Reference: EPIC-PROPS-CONTRACT-001 / STORY-CONTRACT-003
                  Description:
                    Renders execution input parameters from `input_contract` on the
                    workflow canvas. Workflow designers can assign Fixed (static)
                    values (dropdown for `allowed_values`, boolean, number, text,
                    SQL/JSON textarea) OR click `{}` to map a field from the
                    upstream node's `output_contract` or workflow `state`.
                 ==================================================================== */}
              {!isTrigger && inputContractRules.length > 0 && (
                <div className="border border-primary/20 rounded-xl overflow-hidden shadow-sm bg-white">
                  <button
                    type="button"
                    onClick={() => toggleSection('inputContractParams')}
                    className="w-full flex items-center justify-between p-3.5 bg-primary/5 hover:bg-primary/5 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
                      <span className="text-[10px] font-bold text-slate-800 uppercase tracking-widest">
                        Input Contract
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[8px] font-bold text-primary bg-primary/5 px-1.5 py-0.5 rounded border border-primary/20 tracking-wide uppercase">
                        FIXED / MAP
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                          collapsedSections.inputContractParams ? '-rotate-90' : 'rotate-0'
                        }`}
                      />
                    </div>
                  </button>

                  {!collapsedSections.inputContractParams && (
                    <div className="p-4 space-y-3.5 border-t border-primary/20 bg-white">
                      {inputContractRules.map((rule: any) => {
                        const fieldName = String(rule.field_name || rule.name || '');
                        const fieldType = String(rule.field_type || rule.type || 'string').toLowerCase();
                        const isReq = Boolean(rule.required);
                        const allowedValues = Array.isArray(rule.allowed_values)
                          ? rule.allowed_values.map((v: any) => String(v))
                          : [];
                        const defaultVal = rule.default;
                        const rawCurrent = currentMappingBag[fieldName];
                        const currentVal =
                          rawCurrent !== undefined && rawCurrent !== null
                            ? rawCurrent
                            : defaultVal !== undefined && defaultVal !== null
                              ? defaultVal
                              : '';
                        const strCurrent =
                          typeof currentVal === 'object' && currentVal !== null
                            ? JSON.stringify(currentVal)
                            : String(currentVal ?? '');
                        const isMappedExpr =
                          typeof currentVal === 'string' &&
                          currentVal.includes('{{') &&
                          currentVal.includes('}}');
                        const isPickerOpen = activeOutputPickerField === fieldName;
                        const isMultilineInput =
                          fieldName.toLowerCase().includes('query') ||
                          fieldName.toLowerCase().includes('prompt') ||
                          fieldName.toLowerCase().includes('condition') ||
                          fieldType === 'object' ||
                          fieldType === 'array' ||
                          fieldType === 'json';

                        return (
                          <div
                            key={fieldName}
                            className="space-y-1.5 rounded-xl border border-border bg-slate-50/40 p-2.5"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1 min-w-0">
                                <span
                                  className="font-mono text-[11px] font-bold text-slate-800 truncate"
                                  title={rule.description || fieldName}
                                >
                                  {fieldName}
                                </span>
                                {isReq && (
                                  <span className="text-rose-500 font-bold text-xs" title="Required">
                                    *
                                  </span>
                                )}
                                <span className="text-[8px] font-semibold uppercase px-1 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
                                  {fieldType}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isMappedExpr) {
                                      handleInputContractParamChange(
                                        fieldName,
                                        defaultVal !== undefined
                                          ? defaultVal
                                          : allowedValues[0] || '',
                                      );
                                    }
                                    setActiveOutputPickerField(null);
                                  }}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors cursor-pointer ${
                                    !isMappedExpr
                                      ? 'bg-primary text-primary-foreground'
                                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                  }`}
                                  title="Set Fixed static value"
                                >
                                  Fixed
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveOutputPickerField(isPickerOpen ? null : fieldName)
                                  }
                                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold transition-colors cursor-pointer ${
                                    isMappedExpr || isPickerOpen
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                                  }`}
                                  title="Map from upstream output_contract or workflow state"
                                >
                                  {'{}'} Map
                                </button>
                              </div>
                            </div>

                            {rule.description && (
                              <p className="text-[9px] text-muted-foreground leading-tight">
                                {rule.description}
                              </p>
                            )}

                            {/* Value Input: Dropdown (allowed_values), Boolean, Number, Multiline, or Text */}
                            {!isMappedExpr && allowedValues.length > 0 ? (
                              <select
                                value={strCurrent || allowedValues[0] || ''}
                                onChange={(e) =>
                                  handleInputContractParamChange(fieldName, e.target.value)
                                }
                                className="w-full border border-slate-200 focus:border-primary rounded-lg px-2.5 py-1.5 text-xs bg-white text-slate-900 outline-none cursor-pointer font-medium"
                              >
                                <option value="">-- Select {fieldName} --</option>
                                {allowedValues.map((opt: string) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : !isMappedExpr && fieldType === 'boolean' ? (
                              <select
                                value={
                                  strCurrent === 'true' || currentVal === true
                                    ? 'true'
                                    : strCurrent === 'false' || currentVal === false
                                      ? 'false'
                                      : ''
                                }
                                onChange={(e) => {
                                  const v = e.target.value;
                                  handleInputContractParamChange(
                                    fieldName,
                                    v === 'true' ? true : v === 'false' ? false : '',
                                  );
                                }}
                                className="w-full border border-slate-200 focus:border-primary rounded-lg px-2.5 py-1.5 text-xs bg-white text-slate-900 outline-none cursor-pointer"
                              >
                                <option value="">-- Select boolean --</option>
                                <option value="true">true</option>
                                <option value="false">false</option>
                              </select>
                            ) : isMultilineInput && !isMappedExpr ? (
                              <textarea
                                value={strCurrent}
                                onChange={(e) =>
                                  handleInputContractParamChange(fieldName, e.target.value)
                                }
                                rows={2}
                                placeholder={
                                  rule.placeholder ||
                                  (fieldType === 'object' || fieldType === 'json'
                                    ? 'e.g. {"id": 1} or click {} Map'
                                    : `Enter ${fieldName} or {{ upstream_field }}...`)
                                }
                                className="w-full border border-slate-200 focus:border-primary rounded-lg px-2.5 py-1.5 text-xs font-mono bg-white text-slate-900 outline-none resize-y"
                              />
                            ) : (
                              <input
                                type={
                                  !isMappedExpr &&
                                  (fieldType === 'number' || fieldType === 'integer')
                                    ? 'number'
                                    : 'text'
                                }
                                value={strCurrent}
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  if (
                                    !isMappedExpr &&
                                    (fieldType === 'number' || fieldType === 'integer') &&
                                    rawVal !== ''
                                  ) {
                                    handleInputContractParamChange(fieldName, Number(rawVal));
                                  } else {
                                    handleInputContractParamChange(fieldName, rawVal);
                                  }
                                }}
                                placeholder={
                                  rule.placeholder ||
                                  (defaultVal !== undefined
                                    ? `Default: ${defaultVal}`
                                    : `Enter ${fieldName} or {{ field }}...`)
                                }
                                className={`w-full border rounded-lg px-2.5 py-1.5 text-xs font-mono outline-none ${
                                  isMappedExpr
                                    ? 'border-emerald-300 bg-emerald-50/40 text-emerald-900 font-semibold'
                                    : 'border-slate-200 focus:border-primary bg-white text-slate-900'
                                }`}
                              />
                            )}

                            {/* Upstream Ancestor Tree (Output + Input) & Shared State Picker Popover (PRD-EXEC-001 / FE-9) */}
                            {isPickerOpen && (
                              <div className="mt-1.5 rounded-lg border border-emerald-200 bg-white p-2 shadow-md space-y-2">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                  <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                    Map from Upstream Nodes ({upstreamAncestorFieldGroups.length || (hasPredecessor ? 1 : 0)})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setActiveOutputPickerField(null)}
                                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>

                                {upstreamAncestorFieldGroups.length > 0 ? (
                                  <div className="max-h-56 overflow-y-auto space-y-2 custom-scrollbar pr-0.5">
                                    {upstreamAncestorFieldGroups.map((anc) => {
                                      const hasAny = anc.outputFields.length > 0 || anc.inputFields.length > 0;
                                      return (
                                        <div
                                          key={anc.id}
                                          className="rounded-md border border-slate-100 bg-slate-50/50 p-1.5 space-y-1"
                                        >
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="text-[10px] font-bold text-slate-800 truncate">
                                              {anc.label}
                                            </span>
                                            <span className="text-[8px] font-mono text-slate-400 truncate max-w-[110px]" title={anc.id}>
                                              {anc.id}
                                            </span>
                                          </div>

                                          {anc.outputFields.length > 0 && (
                                            <div className="space-y-0.5">
                                              <span className="block text-[8px] font-bold uppercase tracking-wider text-emerald-600 px-1">
                                                Output
                                              </span>
                                              {anc.outputFields.map((f) => (
                                                <button
                                                  key={`${anc.id}-out-${f.path}`}
                                                  type="button"
                                                  onClick={() => {
                                                    handleInputContractParamChange(
                                                      fieldName,
                                                      formatNodeRefExpression(anc.id, 'output', f.path),
                                                    );
                                                    setActiveOutputPickerField(null);
                                                  }}
                                                  className="w-full flex items-center justify-between px-2 py-0.5 rounded text-left text-[10px] font-mono hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 transition-colors cursor-pointer"
                                                >
                                                  <span className="truncate font-semibold">{f.path}</span>
                                                  <span className="text-[8px] uppercase text-slate-400 ml-2 shrink-0">
                                                    {f.type}
                                                  </span>
                                                </button>
                                              ))}
                                            </div>
                                          )}

                                          {anc.inputFields.length > 0 && (
                                            <div className="space-y-0.5 pt-0.5 border-t border-slate-100">
                                              <span className="block text-[8px] font-bold uppercase tracking-wider text-blue-600 px-1">
                                                Input
                                              </span>
                                              {anc.inputFields.map((f) => (
                                                <button
                                                  key={`${anc.id}-in-${f.path}`}
                                                  type="button"
                                                  onClick={() => {
                                                    handleInputContractParamChange(
                                                      fieldName,
                                                      formatNodeRefExpression(anc.id, 'input', f.path),
                                                    );
                                                    setActiveOutputPickerField(null);
                                                  }}
                                                  className="w-full flex items-center justify-between px-2 py-0.5 rounded text-left text-[10px] font-mono hover:bg-blue-50 text-slate-700 hover:text-blue-800 transition-colors cursor-pointer"
                                                >
                                                  <span className="truncate font-semibold">{f.path}</span>
                                                  <span className="text-[8px] uppercase text-slate-400 ml-2 shrink-0">
                                                    {f.type}
                                                  </span>
                                                </button>
                                              ))}
                                            </div>
                                          )}

                                          {!hasAny && (
                                            <p className="text-[9px] text-slate-400 italic px-1">
                                              No input/output contract fields defined.
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : upstreamOutputFields.length > 0 ? (
                                  <div className="max-h-32 overflow-y-auto space-y-1 custom-scrollbar">
                                    {upstreamOutputFields.map((f) => (
                                      <button
                                        key={f.path}
                                        type="button"
                                        onClick={() => {
                                          handleInputContractParamChange(
                                            fieldName,
                                            `{{ ${f.path} }}`,
                                          );
                                          setActiveOutputPickerField(null);
                                        }}
                                        className="w-full flex items-center justify-between px-2 py-1 rounded text-left text-[10px] font-mono hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 transition-colors cursor-pointer"
                                      >
                                        <span className="truncate font-semibold">{f.path}</span>
                                        <span className="text-[8px] uppercase text-slate-400 ml-2 shrink-0">
                                          {f.type}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-[10px] text-slate-400 italic py-1">
                                    {hasPredecessor
                                      ? 'No contract fields defined on upstream nodes.'
                                      : 'Connect an upstream node to pick fields.'}
                                  </p>
                                )}

                                {workflowVariables.length > 0 && (
                                  <div className="border-t border-slate-100 pt-1.5 space-y-1">
                                    <span className="block text-[8px] font-bold uppercase tracking-wider text-primary">
                                      Shared Workflow State
                                    </span>
                                    <div className="flex flex-wrap gap-1">
                                      {workflowVariables.map((v) => (
                                        <button
                                          key={v}
                                          type="button"
                                          onClick={() => {
                                            handleInputContractParamChange(
                                              fieldName,
                                              `{{ state.${v} }}`,
                                            );
                                            setActiveOutputPickerField(null);
                                          }}
                                          className="px-1.5 py-0.5 rounded bg-primary/5 hover:bg-primary/15 text-primary font-mono text-[9px] border border-primary/20 cursor-pointer"
                                        >
                                          state.{v}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ====================================================================
                  BLOCK COMMENT: EDITABLE NODE CONFIGURATION (user_properties)
                  Reference: EPIC-NODE-PROPS-UI-001 / EPIC-PROPS-CONTRACT-001
                  Description:
                    `user_properties` are editable by the Workflow Designer on the
                    workflow canvas (e.g. prompts, temperature, filter actions,
                    LLM profile, chunking strategy, etc.), while `system_properties`
                    (`Runtime System` below) remain strictly read-only.
                 ==================================================================== */}
              <div className="border border-border rounded-xl overflow-hidden shadow-sm bg-white">
                <button
                  type="button"
                  onClick={() => toggleSection('parameters')}
                  className="w-full flex items-center justify-between p-3.5 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Settings className="w-3.5 h-3.5 text-primary" />
                    <span className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">
                      Properties
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                      collapsedSections.parameters ? '-rotate-90' : 'rotate-0'
                    }`}
                  />
                </button>
                {!collapsedSections.parameters && (
                  <div className="p-4 space-y-4 border-t border-slate-100 bg-white">
                    {entries.length > 0 ? (
                      <div className="space-y-4">
                        {entries.map(([key, value]) => {
                          const valueType =
                            typeof value === 'boolean'
                              ? 'boolean'
                              : typeof value === 'number'
                                ? 'number'
                                : typeof value === 'object' && value !== null
                                  ? 'object'
                                  : 'string';

                          const catalogSchema =
                            schemaArray.find((f: any) => f && f.key === key) || {};
                          const userSchema =
                            userPropsArray.find((f: any) => f && f.key === key) || {};
                          const systemSchema =
                            systemPropsArray.find((f: any) => f && f.key === key) || {};

                          const fieldSchema = {
                            ...systemSchema,
                            ...catalogSchema,
                            ...userSchema,
                            options:
                              catalogSchema.options || userSchema.options || systemSchema.options,
                            choices:
                              catalogSchema.choices || userSchema.choices || systemSchema.choices,
                            configured_values:
                              catalogSchema.configured_values ||
                              userSchema.configured_values ||
                              systemSchema.configured_values,
                            values:
                              catalogSchema.values || userSchema.values || systemSchema.values,
                          };
                          const fieldType = String(
                            fieldSchema?.type || fieldSchema?.field_type || valueType,
                          ).toLowerCase();
                          const label = resolveFieldLabel(fieldSchema?.label, key);
                          const isSensitive = isSensitivePropertyField(key, fieldType);

                          // Source type: show label, save key
                          if (fieldType === 'source' || Boolean(fieldSchema?.source)) {
                            const propVal = value !== undefined && value !== null ? value : '';
                            return (
                              <SourcePropertyField
                                key={key}
                                field={{
                                  key,
                                  label,
                                  type: 'source',
                                  source: fieldSchema?.source || '',
                                  multiple: fieldSchema?.multiple,
                                  description: fieldSchema?.description,
                                }}
                                isDisabled={false}
                                propVal={propVal}
                                handlePropertyChange={handlePropertyChange}
                                onResolvedItemChange={(params) =>
                                  setSelectedProfileParams(params || {})
                                }
                              />
                            );
                          }

                          // Path picker type
                          if (fieldType === 'path') {
                            const propVal = value !== undefined && value !== null ? String(value) : '';
                            return (
                              <PathPropertyField
                                key={key}
                                field={{
                                  key,
                                  label,
                                  type: 'path',
                                  accept: fieldSchema?.accept,
                                  multiple: fieldSchema?.multiple,
                                  description: fieldSchema?.description,
                                } as any}
                                isDisabled={false}
                                value={propVal}
                                handlePropertyChange={handlePropertyChange}
                              />
                            );
                          }

                          // STORY-HITL-WF-001: Dedicated Approval Rules builder (first match wins)
                          if (key === 'approval_rules') {
                            const rulesList: Array<Record<string, any>> = Array.isArray(value)
                              ? value
                              : typeof value === 'string' && value.trim()
                                ? (() => {
                                    try {
                                      const parsed = JSON.parse(value);
                                      return Array.isArray(parsed) ? parsed : [];
                                    } catch {
                                      return [];
                                    }
                                  })()
                                : [];

                            const updateRules = (next: Array<Record<string, any>>) => {
                              handlePropertyChange(
                                key,
                                next.map((r, i) => ({ ...r, priority: i + 1 })) as any,
                              );
                            };

                            const allKnownPaths = new Set<string>();
                            upstreamAncestorFieldGroups.forEach((g) => {
                              g.outputFields.forEach((f) =>
                                allKnownPaths.add(buildNodeScopedPath(g.id, 'output', f.path)),
                              );
                              g.inputFields.forEach((f) =>
                                allKnownPaths.add(buildNodeScopedPath(g.id, 'input', f.path)),
                              );
                            });

                            const CONDITION_OPERATORS = ['>', '>=', '<', '<=', '==', '!=', 'in', 'not in'] as const;

                            const formatRuleValue = (rawVal: string): string => {
                              const t = rawVal.trim();
                              if (!t) return '""';
                              if (/^-?\d+(\.\d+)?$/.test(t)) return t;
                              if (t === 'true' || t === 'false' || t === 'null' || t === 'None') return t;
                              if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) || t.startsWith('[')) return t;
                              return JSON.stringify(t);
                            };

                            const parseRuleCondition = (
                              cond: string,
                            ): { mode: 'default' | 'builder' | 'custom'; field: string; op: string; val: string } => {
                              const trimmed = (cond || '').trim();
                              if (!trimmed || trimmed.toLowerCase() === 'default' || trimmed.toLowerCase() === 'else') {
                                return { mode: 'default', field: '', op: '>', val: '' };
                              }
                              const m = trimmed.match(/^([A-Za-z0-9_.\[\]"']+)\s*(not in|>=|<=|==|!=|>|<|in)\s*(.+)$/);
                              if (m) {
                                const f = m[1].trim();
                                const o = m[2].trim();
                                let v = m[3].trim();
                                if (v.startsWith('"') && v.endsWith('"')) {
                                  try {
                                    v = JSON.parse(v);
                                  } catch {
                                    v = v.slice(1, -1);
                                  }
                                }
                                return {
                                  mode: allKnownPaths.has(f) || f.startsWith('nodes.') || f.startsWith('nodes[') ? 'builder' : 'custom',
                                  field: f,
                                  op: o,
                                  val: v,
                                };
                              }
                              return { mode: 'custom', field: '', op: '>', val: '' };
                            };

                            const applyBuilderPart = (
                              idx: number,
                              nextField: string,
                              nextOp: string,
                              nextVal: string,
                            ) => {
                              if (nextField === '__default__') {
                                updateRuleField(idx, 'condition', '');
                                return;
                              }
                              const composed = nextField
                                ? `${nextField} ${nextOp} ${formatRuleValue(nextVal)}`
                                : '';
                              updateRuleField(idx, 'condition', composed);
                            };

                            const addRule = () => {
                              const firstGroup = upstreamAncestorFieldGroups[0];
                              const defaultPath = firstGroup?.outputFields[0]
                                ? buildNodeScopedPath(firstGroup.id, 'output', firstGroup.outputFields[0].path)
                                : firstGroup?.inputFields[0]
                                  ? buildNodeScopedPath(firstGroup.id, 'input', firstGroup.inputFields[0].path)
                                  : '';
                              updateRules([
                                ...rulesList,
                                {
                                  priority: rulesList.length + 1,
                                  label: `Tier ${rulesList.length + 1}`,
                                  condition: defaultPath ? `${defaultPath} > 1000` : '',
                                  action: 'require_approval',
                                  approver_type: 'role',
                                  approver_role: 'supervisor',
                                  approver_user_id: '',
                                  approver_expression: '',
                                  sla_seconds: 1800,
                                  escalation_role: 'tenant_admin',
                                },
                              ]);
                            };

                            const updateRuleField = (idx: number, field: string, val: any) => {
                              const next = rulesList.map((r, i) =>
                                i === idx ? { ...r, [field]: val } : r,
                              );
                              updateRules(next);
                            };

                            const removeRule = (idx: number) => {
                              updateRules(rulesList.filter((_, i) => i !== idx));
                            };

                            return (
                              <div key={key} className="space-y-2 rounded-xl border border-border bg-slate-50/50 p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <div className="text-[11px] font-bold text-slate-800">{label}</div>
                                    <div className="text-[10px] text-slate-500">
                                      Evaluated top-to-bottom. First match wins. Unmatched rules never auto-approve. Outcome paths (`OK`, `Rej`, `Hold`, `Esc`, `Exp`) are optional — unwired outcomes stop gracefully.
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={addRule}
                                    className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-[10px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                                  >
                                    + Add Rule
                                  </button>
                                </div>

                                {rulesList.length === 0 ? (
                                  <div className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3 text-center text-[10px] text-slate-500">
                                    No tiered rules yet. Click <strong>+ Add Rule</strong> (e.g.{' '}
                                    <code>amount &gt; 20000</code> → <code>manager</code>). Otherwise uses Default Approver Role below.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {rulesList.map((rule, idx) => (
                                      <div
                                        key={idx}
                                        className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2 text-[10px]"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-bold text-slate-700">
                                            Rule #{idx + 1}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => removeRule(idx)}
                                            className="text-rose-600 hover:underline font-medium cursor-pointer"
                                          >
                                            Remove
                                          </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5">
                                          <input
                                            type="text"
                                            value={String(rule.label || '')}
                                            onChange={(e) => updateRuleField(idx, 'label', e.target.value)}
                                            placeholder="Label (e.g. Manager)"
                                            className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                          />
                                          <select
                                            value={String(rule.action || 'require_approval')}
                                            onChange={(e) => updateRuleField(idx, 'action', e.target.value)}
                                            className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                          >
                                            <option value="require_approval">Require Approval</option>
                                            <option value="auto_approve">Auto-Approve (explicit)</option>
                                          </select>
                                        </div>
                                        {(() => {
                                          const rawCond = String(rule.condition || '');
                                          const parsedCond = parseRuleCondition(rawCond);
                                          const isRulePickerOpen = activeApprovalRulePickerIdx === idx;
                                          return (
                                            <div className="space-y-1.5 rounded-md border border-slate-100 bg-slate-50/60 p-2">
                                              <div className="flex items-center justify-between gap-1.5">
                                                <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                                                  Condition
                                                </span>
                                                <div className="flex items-center gap-1">
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      updateRuleField(idx, 'condition', '');
                                                      setActiveApprovalRulePickerIdx(null);
                                                    }}
                                                    className={`px-1.5 py-0.5 rounded text-[8px] font-bold transition-colors cursor-pointer ${
                                                      parsedCond.mode === 'default'
                                                        ? 'bg-primary text-primary-foreground'
                                                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                                    }`}
                                                    title="Fallback / always match"
                                                  >
                                                    Default
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setActiveApprovalRulePickerIdx(
                                                        isRulePickerOpen ? null : idx,
                                                      )
                                                    }
                                                    className={`px-1.5 py-0.5 rounded font-mono text-[8px] font-bold transition-colors cursor-pointer ${
                                                      parsedCond.mode === 'builder' || isRulePickerOpen
                                                        ? 'bg-emerald-600 text-white'
                                                        : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                                                    }`}
                                                    title="Pick field from upstream node input/output contracts"
                                                  >
                                                    {'{}'} Map
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      if (parsedCond.mode !== 'custom') {
                                                        updateRuleField(idx, 'condition', rawCond || 'amount > 1000');
                                                      }
                                                      setActiveApprovalRulePickerIdx(null);
                                                    }}
                                                    className={`px-1.5 py-0.5 rounded text-[8px] font-bold transition-colors cursor-pointer ${
                                                      parsedCond.mode === 'custom'
                                                        ? 'bg-slate-700 text-white'
                                                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                                    }`}
                                                    title="Enter custom expression manually"
                                                  >
                                                    Custom
                                                  </button>
                                                </div>
                                              </div>

                                              {parsedCond.mode === 'builder' && (
                                                <div className="space-y-1.5">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      setActiveApprovalRulePickerIdx(
                                                        isRulePickerOpen ? null : idx,
                                                      )
                                                    }
                                                    className="w-full text-left rounded-md border border-emerald-300 bg-emerald-50/40 px-2 py-1 text-[10px] font-mono font-semibold text-emerald-900 truncate cursor-pointer"
                                                    title={parsedCond.field}
                                                  >
                                                    {parsedCond.field || 'Select upstream field…'}
                                                  </button>
                                                  <div className="grid grid-cols-[76px_1fr] gap-1.5">
                                                    <select
                                                      value={parsedCond.op}
                                                      onChange={(e) =>
                                                        applyBuilderPart(idx, parsedCond.field, e.target.value, parsedCond.val)
                                                      }
                                                      className="rounded-md border border-slate-200 px-1.5 py-1 text-[10px] font-mono text-slate-800 bg-white"
                                                    >
                                                      {CONDITION_OPERATORS.map((op) => (
                                                        <option key={op} value={op}>
                                                          {op}
                                                        </option>
                                                      ))}
                                                    </select>
                                                    <input
                                                      type="text"
                                                      value={parsedCond.val}
                                                      onChange={(e) =>
                                                        applyBuilderPart(idx, parsedCond.field, parsedCond.op, e.target.value)
                                                      }
                                                      placeholder="Value (e.g. 20000 or approved)"
                                                      className="w-full rounded-md border border-slate-200 px-2 py-1 text-[10px] font-mono text-slate-800 bg-white"
                                                    />
                                                  </div>
                                                </div>
                                              )}

                                              {parsedCond.mode === 'custom' && (
                                                <input
                                                  type="text"
                                                  value={rawCond}
                                                  onChange={(e) => updateRuleField(idx, 'condition', e.target.value)}
                                                  placeholder="e.g. amount > 20000"
                                                  className="w-full rounded-md border border-slate-200 px-2 py-1 text-[10px] font-mono text-slate-800 bg-white"
                                                />
                                              )}

                                              {parsedCond.mode === 'default' && (
                                                <div className="text-[9px] text-slate-500 italic">
                                                  Matches when no earlier rule matches (never auto-approves unless Action is Auto-Approve).
                                                </div>
                                              )}

                                              {/* Reused Upstream Ancestor Node & Contract Field Picker (same as Contract Mapping) */}
                                              {isRulePickerOpen && (
                                                <div className="mt-1 rounded-lg border border-emerald-200 bg-white p-2 shadow-md space-y-2">
                                                  <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                                    <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                                      Pick from Upstream Nodes ({upstreamAncestorFieldGroups.length})
                                                    </span>
                                                    <button
                                                      type="button"
                                                      onClick={() => setActiveApprovalRulePickerIdx(null)}
                                                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                                    >
                                                      <X className="w-3 h-3" />
                                                    </button>
                                                  </div>

                                                  {upstreamAncestorFieldGroups.length > 0 ? (
                                                    <div className="max-h-52 overflow-y-auto space-y-2 custom-scrollbar pr-0.5">
                                                      {upstreamAncestorFieldGroups.map((anc) => {
                                                        const hasAny = anc.outputFields.length > 0 || anc.inputFields.length > 0;
                                                        return (
                                                          <div
                                                            key={anc.id}
                                                            className="rounded-md border border-slate-100 bg-slate-50/50 p-1.5 space-y-1"
                                                          >
                                                            <div className="flex items-center justify-between gap-1">
                                                              <span className="text-[10px] font-bold text-slate-800 truncate">
                                                                {anc.label}
                                                              </span>
                                                              <span
                                                                className="text-[8px] font-mono text-slate-400 truncate max-w-[110px]"
                                                                title={anc.id}
                                                              >
                                                                {anc.id}
                                                              </span>
                                                            </div>

                                                            {anc.outputFields.length > 0 && (
                                                              <div className="space-y-0.5">
                                                                <span className="block text-[8px] font-bold uppercase tracking-wider text-emerald-600 px-1">
                                                                  Output
                                                                </span>
                                                                {anc.outputFields.map((f) => {
                                                                  const targetPath = buildNodeScopedPath(anc.id, 'output', f.path);
                                                                  return (
                                                                    <button
                                                                      key={`${anc.id}-rule-out-${f.path}`}
                                                                      type="button"
                                                                      onClick={() => {
                                                                        applyBuilderPart(
                                                                          idx,
                                                                          targetPath,
                                                                          parsedCond.op || '>',
                                                                          parsedCond.val || '0',
                                                                        );
                                                                        setActiveApprovalRulePickerIdx(null);
                                                                      }}
                                                                      className="w-full text-left px-1.5 py-1 rounded text-[10px] font-mono hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 flex items-center justify-between gap-1 cursor-pointer"
                                                                    >
                                                                      <span className="truncate">{f.path}</span>
                                                                      <span className="text-[8px] text-slate-400 shrink-0">{f.type}</span>
                                                                    </button>
                                                                  );
                                                                })}
                                                              </div>
                                                            )}

                                                            {anc.inputFields.length > 0 && (
                                                              <div className="space-y-0.5 pt-0.5">
                                                                <span className="block text-[8px] font-bold uppercase tracking-wider text-blue-600 px-1">
                                                                  Input
                                                                </span>
                                                                {anc.inputFields.map((f) => {
                                                                  const targetPath = buildNodeScopedPath(anc.id, 'input', f.path);
                                                                  return (
                                                                    <button
                                                                      key={`${anc.id}-rule-in-${f.path}`}
                                                                      type="button"
                                                                      onClick={() => {
                                                                        applyBuilderPart(
                                                                          idx,
                                                                          targetPath,
                                                                          parsedCond.op || '>',
                                                                          parsedCond.val || '0',
                                                                        );
                                                                        setActiveApprovalRulePickerIdx(null);
                                                                      }}
                                                                      className="w-full text-left px-1.5 py-1 rounded text-[10px] font-mono hover:bg-blue-50 text-slate-700 hover:text-blue-800 flex items-center justify-between gap-1 cursor-pointer"
                                                                    >
                                                                      <span className="truncate">{f.path}</span>
                                                                      <span className="text-[8px] text-slate-400 shrink-0">{f.type}</span>
                                                                    </button>
                                                                  );
                                                                })}
                                                              </div>
                                                            )}

                                                            {!hasAny && (
                                                              <div className="text-[9px] text-slate-400 italic px-1">
                                                                No contract fields defined on this node.
                                                              </div>
                                                            )}
                                                          </div>
                                                        );
                                                      })}
                                                    </div>
                                                  ) : (
                                                    <div className="text-[10px] text-slate-500 italic py-1">
                                                      No upstream nodes connected yet. Connect a node into this Approval Gate to pick its fields.
                                                    </div>
                                                  )}

                                                  {workflowVariables.length > 0 && (
                                                    <div className="border-t border-slate-100 pt-1.5 space-y-1">
                                                      <span className="block text-[8px] font-bold uppercase tracking-wider text-primary">
                                                        Shared Workflow State / Variables
                                                      </span>
                                                      <div className="flex flex-wrap gap-1">
                                                        {workflowVariables.map((v) => (
                                                          <button
                                                            key={v}
                                                            type="button"
                                                            onClick={() => {
                                                              applyBuilderPart(
                                                                idx,
                                                                v,
                                                                parsedCond.op || '>',
                                                                parsedCond.val || '0',
                                                              );
                                                              setActiveApprovalRulePickerIdx(null);
                                                            }}
                                                            className="px-1.5 py-0.5 rounded bg-primary/10 hover:bg-primary/20 text-primary text-[9px] font-mono font-semibold cursor-pointer"
                                                          >
                                                            {v}
                                                          </button>
                                                        ))}
                                                      </div>
                                                    </div>
                                                  )}
                                                </div>
                                              )}

                                              {rawCond && (
                                                <div className="text-[9px] font-mono text-slate-500 truncate" title={rawCond}>
                                                  Rule: <span className="text-slate-700">{rawCond}</span>
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })()}
                                        {String(rule.action || 'require_approval') !== 'auto_approve' && (
                                          <div className="grid grid-cols-2 gap-1.5">
                                            <select
                                              value={String(rule.approver_type || 'role')}
                                              onChange={(e) => updateRuleField(idx, 'approver_type', e.target.value)}
                                              className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                            >
                                              <option value="role">Role</option>
                                              <option value="user">Specific User ID</option>
                                              <option value="expression">Dynamic Expression</option>
                                            </select>
                                            {String(rule.approver_type || 'role') === 'user' ? (
                                              <input
                                                type="text"
                                                value={String(rule.approver_user_id || '')}
                                                onChange={(e) => updateRuleField(idx, 'approver_user_id', e.target.value)}
                                                placeholder="User ID"
                                                className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                              />
                                            ) : String(rule.approver_type || 'role') === 'expression' ? (
                                              <input
                                                type="text"
                                                value={String(rule.approver_expression || '')}
                                                onChange={(e) => updateRuleField(idx, 'approver_expression', e.target.value)}
                                                placeholder="{{manager_id}}"
                                                className="rounded-md border border-slate-200 px-2 py-1 text-[10px] font-mono text-slate-800 bg-white"
                                              />
                                            ) : (
                                              <input
                                                type="text"
                                                value={String(rule.approver_role || '')}
                                                onChange={(e) => updateRuleField(idx, 'approver_role', e.target.value)}
                                                placeholder="Role (e.g. manager)"
                                                className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                              />
                                            )}
                                          </div>
                                        )}
                                        <div className="grid grid-cols-2 gap-1.5">
                                          <input
                                            type="number"
                                            min={1}
                                            value={Number(rule.sla_seconds || 1800)}
                                            onChange={(e) => updateRuleField(idx, 'sla_seconds', Number(e.target.value || 1800))}
                                            placeholder="SLA (sec)"
                                            className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                          />
                                          <input
                                            type="text"
                                            value={String(rule.escalation_role || '')}
                                            onChange={(e) => updateRuleField(idx, 'escalation_role', e.target.value)}
                                            placeholder="Escalate role"
                                            className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-800 bg-white"
                                          />
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          }

                          // Dedicated Set Variables row builder (always persists a JSON array)
                          if (
                            key === 'variables' &&
                            String(selectedNode?.data?.name || selectedNode?.data?.agent_name || '').toLowerCase() === 'set_variable'
                          ) {
                            const varsList: Array<Record<string, any>> = Array.isArray(value)
                              ? value
                              : typeof value === 'string' && value.trim()
                                ? (() => {
                                    try {
                                      const parsed = JSON.parse(value);
                                      return Array.isArray(parsed) ? parsed : [];
                                    } catch {
                                      return [];
                                    }
                                  })()
                                : [];

                            const updateVars = (next: Array<Record<string, any>>) => {
                              handlePropertyChange(key, next as any);
                            };

                            const updateVarField = (idx: number, field: string, fieldVal: any) => {
                              updateVars(varsList.map((row, i) => (i === idx ? { ...row, [field]: fieldVal } : row)));
                            };

                            const addVariableRow = () => {
                              updateVars([
                                ...varsList,
                                {
                                  name: '',
                                  type: 'string',
                                  source_mode: 'node_ref',
                                  value: '',
                                  scope: 'output',
                                },
                              ]);
                            };

                            const removeVariableRow = (idx: number) => {
                              if (activeSetVarPickerIdx === idx) setActiveSetVarPickerIdx(null);
                              updateVars(varsList.filter((_, i) => i !== idx));
                            };

                            return (
                              <div key={key} className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    className="text-[10px] font-bold text-slate-455 uppercase tracking-widest flex items-center gap-1.5 cursor-help"
                                    title={fieldSchema?.description}
                                  >
                                    {label}
                                    <InfoTooltip text={fieldSchema?.description} />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={addVariableRow}
                                    className="px-2 py-0.5 rounded-md bg-primary text-primary-foreground text-[10px] font-bold hover:opacity-90 cursor-pointer"
                                  >
                                    + Add Variable
                                  </button>
                                </div>

                                {varsList.length === 0 ? (
                                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-[10px] text-slate-500">
                                    No variables defined yet (<code className="font-mono">[]</code>). Click{' '}
                                    <strong>+ Add Variable</strong> to configure one.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {varsList.map((row, idx) => {
                                      const sourceMode = String(row.source_mode || 'static');
                                      const isPickerOpen = activeSetVarPickerIdx === idx;
                                      const applyPickedPath = (rawPath: string) => {
                                        const formatted = sourceMode === 'node_ref' ? `{{ ${rawPath} }}` : rawPath;
                                        updateVarField(idx, 'value', formatted);
                                        setActiveSetVarPickerIdx(null);
                                      };

                                      return (
                                        <div
                                          key={`set-var-${idx}`}
                                          className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5"
                                        >
                                          <div className="flex items-center justify-between gap-1.5">
                                            <input
                                              type="text"
                                              value={String(row.name || '')}
                                              onChange={(e) => updateVarField(idx, 'name', e.target.value)}
                                              placeholder="variable_name"
                                              className="flex-1 min-w-0 rounded-md border border-slate-200 px-2 py-1 text-[10px] font-mono text-slate-800 bg-white"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => removeVariableRow(idx)}
                                              className="text-[10px] font-bold text-rose-600 hover:underline px-1 cursor-pointer shrink-0"
                                              title="Remove variable"
                                            >
                                              Remove
                                            </button>
                                          </div>

                                          <div className="grid grid-cols-3 gap-1.5">
                                            <select
                                              value={String(row.type || 'string')}
                                              onChange={(e) => updateVarField(idx, 'type', e.target.value)}
                                              className="rounded-md border border-slate-200 px-1.5 py-1 text-[10px] text-slate-800 bg-white"
                                              title="Variable type"
                                            >
                                              <option value="string">string</option>
                                              <option value="number">number</option>
                                              <option value="boolean">boolean</option>
                                              <option value="list">list</option>
                                              <option value="object">object</option>
                                              <option value="date">date</option>
                                              <option value="null">null</option>
                                            </select>
                                            <select
                                              value={sourceMode}
                                              onChange={(e) => updateVarField(idx, 'source_mode', e.target.value)}
                                              className="rounded-md border border-slate-200 px-1.5 py-1 text-[10px] text-slate-800 bg-white"
                                              title="Value source mode"
                                            >
                                              <option value="static">static</option>
                                              <option value="node_ref">node_ref</option>
                                              <option value="expression">expression</option>
                                            </select>
                                            <select
                                              value={String(row.scope || 'output')}
                                              onChange={(e) => updateVarField(idx, 'scope', e.target.value)}
                                              className="rounded-md border border-slate-200 px-1.5 py-1 text-[10px] text-slate-800 bg-white"
                                              title="Output scope"
                                            >
                                              <option value="output">output</option>
                                              <option value="context">context</option>
                                            </select>
                                          </div>

                                          <div className="flex items-center gap-1">
                                            <input
                                              type="text"
                                              value={
                                                row.value === undefined || row.value === null
                                                  ? ''
                                                  : typeof row.value === 'object'
                                                    ? JSON.stringify(row.value)
                                                    : String(row.value)
                                              }
                                              onChange={(e) => updateVarField(idx, 'value', e.target.value)}
                                              placeholder={
                                                sourceMode === 'node_ref'
                                                  ? '{{ nodes.<id>.output.<field> }}'
                                                  : sourceMode === 'expression'
                                                    ? 'input_data.amount * 1.1'
                                                    : 'Static value'
                                              }
                                              className="flex-1 min-w-0 rounded-md border border-slate-200 px-2 py-1 text-[10px] font-mono text-slate-800 bg-white"
                                            />
                                            {sourceMode !== 'static' && (
                                              <button
                                                type="button"
                                                onClick={() => setActiveSetVarPickerIdx(isPickerOpen ? null : idx)}
                                                className={`px-1.5 py-1 rounded-md font-mono text-[9px] font-bold transition-colors cursor-pointer shrink-0 ${
                                                  isPickerOpen
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                                                }`}
                                                title="Pick field from upstream node input/output contracts"
                                              >
                                                {'{}'} Map
                                              </button>
                                            )}
                                          </div>

                                          {isPickerOpen && (
                                            <div className="rounded-lg border border-emerald-200 bg-white p-2 shadow-sm space-y-1.5">
                                              <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                                                <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                                  Pick from Upstream Nodes ({upstreamAncestorFieldGroups.length})
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() => setActiveSetVarPickerIdx(null)}
                                                  className="text-[9px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                                                >
                                                  Close
                                                </button>
                                              </div>

                                              {upstreamAncestorFieldGroups.length > 0 ? (
                                                <div className="max-h-48 overflow-y-auto space-y-1.5 custom-scrollbar pr-0.5">
                                                  {upstreamAncestorFieldGroups.map((anc) => {
                                                    const hasAny =
                                                      anc.outputFields.length > 0 || anc.inputFields.length > 0;
                                                    return (
                                                      <div
                                                        key={`set-var-${idx}-anc-${anc.id}`}
                                                        className="rounded-md border border-slate-100 bg-slate-50/50 p-1.5 space-y-1"
                                                      >
                                                        <div className="flex items-center justify-between gap-1">
                                                          <span className="text-[10px] font-bold text-slate-800 truncate">
                                                            {anc.label}
                                                          </span>
                                                          <span
                                                            className="text-[8px] font-mono text-slate-400 truncate max-w-[110px]"
                                                            title={anc.id}
                                                          >
                                                            {anc.id}
                                                          </span>
                                                        </div>

                                                        {anc.outputFields.length > 0 && (
                                                          <div className="space-y-0.5">
                                                            <span className="block text-[8px] font-bold uppercase tracking-wider text-emerald-600 px-1">
                                                              Output
                                                            </span>
                                                            {anc.outputFields.map((f) => {
                                                              const targetPath = buildNodeScopedPath(
                                                                anc.id,
                                                                'output',
                                                                f.path,
                                                              );
                                                              return (
                                                                <button
                                                                  key={`set-var-${idx}-out-${anc.id}-${f.path}`}
                                                                  type="button"
                                                                  onClick={() => applyPickedPath(targetPath)}
                                                                  className="w-full text-left px-1.5 py-1 rounded text-[10px] font-mono hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 flex items-center justify-between gap-1 cursor-pointer"
                                                                >
                                                                  <span className="truncate">{f.path}</span>
                                                                  <span className="text-[8px] text-slate-400 shrink-0">
                                                                    {f.type}
                                                                  </span>
                                                                </button>
                                                              );
                                                            })}
                                                          </div>
                                                        )}

                                                        {anc.inputFields.length > 0 && (
                                                          <div className="space-y-0.5 pt-0.5">
                                                            <span className="block text-[8px] font-bold uppercase tracking-wider text-blue-600 px-1">
                                                              Input
                                                            </span>
                                                            {anc.inputFields.map((f) => {
                                                              const targetPath = buildNodeScopedPath(
                                                                anc.id,
                                                                'input',
                                                                f.path,
                                                              );
                                                              return (
                                                                <button
                                                                  key={`set-var-${idx}-in-${anc.id}-${f.path}`}
                                                                  type="button"
                                                                  onClick={() => applyPickedPath(targetPath)}
                                                                  className="w-full text-left px-1.5 py-1 rounded text-[10px] font-mono hover:bg-blue-50 text-slate-700 hover:text-blue-800 flex items-center justify-between gap-1 cursor-pointer"
                                                                >
                                                                  <span className="truncate">{f.path}</span>
                                                                  <span className="text-[8px] text-slate-400 shrink-0">
                                                                    {f.type}
                                                                  </span>
                                                                </button>
                                                              );
                                                            })}
                                                          </div>
                                                        )}

                                                        {!hasAny && (
                                                          <div className="text-[9px] text-slate-400 italic px-1">
                                                            No contract fields defined on this node.
                                                          </div>
                                                        )}
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              ) : (
                                                <div className="text-[10px] text-slate-500 italic py-1">
                                                  No upstream nodes connected yet. Connect a node to pick its fields.
                                                </div>
                                              )}

                                              {workflowVariables.length > 0 && (
                                                <div className="border-t border-slate-100 pt-1.5 space-y-1">
                                                  <span className="block text-[8px] font-bold uppercase tracking-wider text-primary">
                                                    Shared Workflow State / Variables
                                                  </span>
                                                  <div className="flex flex-wrap gap-1">
                                                    {workflowVariables.map((v) => (
                                                      <button
                                                        key={`set-var-${idx}-state-${v}`}
                                                        type="button"
                                                        onClick={() => applyPickedPath(`state.${v}`)}
                                                        className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-mono hover:bg-primary/20 cursor-pointer"
                                                      >
                                                        {v}
                                                      </button>
                                                    ))}
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          )}

                                          <input
                                            type="text"
                                            value={
                                              row.default_value === undefined || row.default_value === null
                                                ? ''
                                                : String(row.default_value)
                                            }
                                            onChange={(e) =>
                                              updateVarField(
                                                idx,
                                                'default_value',
                                                e.target.value === '' ? undefined : e.target.value,
                                              )
                                            }
                                            placeholder="default_value (optional fallback on cast error)"
                                            className="w-full rounded-md border border-slate-200 px-2 py-1 text-[9px] font-mono text-slate-700 bg-slate-50/50"
                                          />
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          }

                          // Object / JSON type
                          if (
                            fieldType === 'object' ||
                            fieldType === 'json' ||
                            fieldType === 'dict' ||
                            fieldType === 'record' ||
                            (typeof value === 'object' && value !== null && !Array.isArray(value))
                          ) {
                            return (
                              <JsonObjectPropertyField
                                key={key}
                                label={label}
                                fieldKey={key}
                                value={value}
                                defaultValue={fieldSchema?.default}
                                isDisabled={false}
                                description={fieldSchema?.description}
                                handlePropertyChange={handlePropertyChange}
                              />
                            );
                          }

                          // Choice / Select type
                          if (fieldType === 'choice' || fieldType === 'select') {
                            const isMultiSelect = Boolean(
                              fieldSchema?.multiple ||
                                fieldSchema?.multi_select ||
                                fieldSchema?.multiSelect,
                            );
                            const rawOptions = getRawChoiceOptions(
                              fieldSchema,
                              key,
                              systemProperties,
                              isMultiSelect ? undefined : value,
                            );

                            let options = parseChoiceOptions(rawOptions);
                            const extractValStr = (val: any): string => {
                              if (val === undefined || val === null) return '';
                              if (typeof val === 'object') {
                                return String(
                                  val.key ?? val.value ?? val.id ?? val.name ?? val.label ?? '',
                                );
                              }
                              return String(val);
                            };

                            const rawVal =
                              value !== undefined && value !== null && value !== ''
                                ? value
                                : fieldSchema?.default;
                            const strVal = Array.isArray(rawVal) ? '' : extractValStr(rawVal);
                            if (
                              !isMultiSelect &&
                              strVal &&
                              !strVal.includes(',') &&
                              !options.some((o) => o.toLowerCase() === strVal.toLowerCase())
                            ) {
                              options = [strVal, ...options];
                            }
                            const matchedOption = options.find(
                              (o) => o.toLowerCase() === strVal.toLowerCase(),
                            );
                            const selectedVal =
                              matchedOption || (options.length > 0 ? options[0] : '');

                            if (isMultiSelect) {
                              return (
                                <div key={key} className="space-y-1.5">
                                  <label
                                    className="block text-[10px] font-bold text-slate-455 uppercase tracking-widest flex items-center gap-1.5 cursor-help"
                                    title={fieldSchema?.description}
                                  >
                                    {label}
                                    <InfoTooltip text={fieldSchema?.description} />
                                  </label>
                                  <ChoiceCheckboxList
                                    disabled={false}
                                    selected={toSelectedList(rawVal)}
                                    options={options}
                                    onChange={(values) => handlePropertyChange(key, values)}
                                  />
                                </div>
                              );
                            }

                            return (
                              <div key={key} className="space-y-1.5">
                                <label
                                  className="block text-[10px] font-bold text-slate-455 uppercase tracking-widest flex items-center gap-1.5 cursor-help"
                                  title={fieldSchema?.description}
                                >
                                  {label}
                                  <InfoTooltip text={fieldSchema?.description} />
                                </label>
                                <select
                                  value={selectedVal}
                                  disabled={false}
                                  onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
                                    handlePropertyChange(key, event.target.value)
                                  }
                                  className="w-full border border-slate-200 focus:border-primary rounded-xl px-3 py-2 text-xs bg-white text-slate-900 outline-none focus:ring-2 focus:ring-primary/20 transition-all shadow-inner-sm cursor-pointer"
                                >
                                  {options.map((option) => (
                                    <option
                                      key={option}
                                      value={option}
                                      className="bg-white text-slate-900"
                                    >
                                      {option}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          }

                          if (fieldType === 'boolean') {
                            return (
                              <label
                                key={key}
                                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-slate-50/30 px-3.5 py-2.5 text-xs text-slate-700 cursor-pointer shadow-sm hover:border-outline transition-all hover:bg-slate-50"
                                title={fieldSchema?.description}
                              >
                                <span className="font-semibold text-slate-655 flex items-center gap-1.5">
                                  {label}
                                  <InfoTooltip text={fieldSchema?.description} />
                                </span>
                                <input
                                  type="checkbox"
                                  checked={Boolean(value)}
                                  disabled={false}
                                  onChange={(e) => handlePropertyChange(key, e.target.checked)}
                                  className="h-4 w-4 accent-primary rounded cursor-pointer"
                                />
                              </label>
                            );
                          }

                          const isProfileReadOnly =
                            PROFILE_READONLY_KEYS.has(key.toLowerCase()) ||
                            Boolean(fieldSchema?.readonly || fieldSchema?.readOnly);
                          const effectiveValue =
                            isProfileReadOnly &&
                            selectedProfileParams[key] !== undefined &&
                            selectedProfileParams[key] !== null
                              ? selectedProfileParams[key]
                              : value;

                          if (fieldType === 'number' || fieldType === 'integer') {
                            return (
                              <div key={key} className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <label
                                    className="flex items-center gap-1.5 text-[10px] font-bold text-slate-455 uppercase tracking-widest cursor-help"
                                    title={fieldSchema?.description}
                                  >
                                    {label}
                                    {fieldSchema?.description && (
                                      <span
                                        title={fieldSchema.description}
                                        aria-label={fieldSchema.description}
                                        className="text-[9px] text-blue-500 font-bold bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded-full leading-none shadow-sm"
                                      >
                                        i
                                      </span>
                                    )}
                                  </label>
                                  {isProfileReadOnly && (
                                    <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                      Read-Only
                                    </span>
                                  )}
                                </div>
                                <input
                                  type="number"
                                  value={
                                    effectiveValue !== undefined &&
                                    effectiveValue !== null &&
                                    effectiveValue !== ''
                                      ? Number(effectiveValue)
                                      : ''
                                  }
                                  readOnly={isProfileReadOnly}
                                  disabled={isProfileReadOnly}
                                  onChange={(e) => {
                                    if (isProfileReadOnly) return;
                                    handlePropertyChange(
                                      key,
                                      e.target.value === '' ? '' : Number(e.target.value),
                                    );
                                  }}
                                  placeholder={
                                    fieldSchema?.default !== undefined
                                      ? `Default: ${fieldSchema.default}`
                                      : 'Value'
                                  }
                                  className={`w-full border rounded-xl px-3 py-2 text-xs outline-none transition-all shadow-inner-sm ${
                                    isProfileReadOnly
                                      ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                                      : 'border-slate-200 focus:border-primary bg-white text-slate-900'
                                  }`}
                                />
                              </div>
                            );
                          }

                          const displayStr =
                            typeof value === 'object' && value !== null
                              ? JSON.stringify(value, null, 2)
                              : String(value ?? '');

                          const isTextareaType =
                            fieldType === 'textarea' ||
                            fieldType === 'text area' ||
                            fieldType === 'text_area';
                          const isMultiline =
                            !isSensitive &&
                            (isTextareaType ||
                              displayStr.length > 40 ||
                              key.toLowerCase().includes('prompt') ||
                              key.toLowerCase().includes('query'));

                          const isScheduleCronField =
                            key === 'cron_expression' && contractNodeName === 'scheduler_agent';

                          return (
                            <div key={key} className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  className="flex items-center gap-1.5 text-[10px] font-bold text-slate-455 uppercase tracking-widest cursor-help"
                                  title={fieldSchema?.description}
                                >
                                  <span>{label}</span>
                                  <InfoTooltip text={fieldSchema?.description} />
                                  {fieldSchema?.optional_in_workflow && (
                                    <span className="text-[9px] font-medium normal-case tracking-normal text-slate-400">
                                      (optional — blank uses Admin default)
                                    </span>
                                  )}
                                </label>
                                {isScheduleCronField && (
                                  <button
                                    type="button"
                                    onClick={() => setIsScheduleModalOpen(true)}
                                    data-testid="open-schedule-generator"
                                    className="inline-flex items-center gap-1 rounded-chip border border-primary/25 bg-primary-container/60 px-2.5 py-0.5 text-[10px] font-semibold text-on-primary-container transition-colors hover:bg-primary-container cursor-pointer"
                                  >
                                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                                    Generate
                                  </button>
                                )}
                              </div>
                              {isMultiline ? (
                                <textarea
                                  value={displayStr}
                                  disabled={false}
                                  autoComplete="off"
                                  onChange={(e) => handlePropertyChange(key, e.target.value)}
                                  placeholder={
                                    fieldSchema?.optional_in_workflow
                                      ? 'Optional — leave blank to use the System Admin default prompt (supports {{ context }})'
                                      : fieldSchema?.placeholder || 'Enter text/variables...'
                                  }
                                  rows={isTextareaType ? 4 : 3}
                                  className="w-full border border-slate-200 focus:border-primary rounded-xl px-3 py-2 text-xs font-mono bg-white text-slate-900 outline-none focus:ring-2 focus:ring-primary/20 transition-all resize-y min-h-20"
                                />
                              ) : (
                                <input
                                  type={isSensitive ? 'password' : 'text'}
                                  value={displayStr}
                                  disabled={false}
                                  autoComplete={isSensitive ? 'new-password' : 'off'}
                                  onChange={(e) => handlePropertyChange(key, e.target.value)}
                                  placeholder={fieldSchema?.placeholder || 'Enter value...'}
                                  className="w-full border border-slate-200 focus:border-primary rounded-xl px-3 py-2 text-xs bg-white text-slate-900 outline-none focus:ring-2 focus:ring-primary/20 transition-all shadow-inner-sm"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                        <p className="text-xs italic">No configurable parameters.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Accordion Item: Field Mapping */}
              {!isTrigger && (
                <div className="border border-border rounded-xl overflow-hidden shadow-sm bg-white">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleSection('mapping')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleSection('mapping');
                      }
                    }}
                    className="w-full flex items-center justify-between p-3.5 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left cursor-pointer select-none"
                  >
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
                      <span className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">
                        Field Mapping
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {onOpenMapper && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation(); // prevent collapsing section
                            onOpenMapper();
                          }}
                          className="flex items-center gap-1 text-[11px] font-bold text-primary hover:text-primary/80 transition-colors cursor-pointer bg-transparent border-0 p-0 mr-1"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          Modify Mapping
                        </button>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                          collapsedSections.mapping ? '-rotate-90' : 'rotate-0'
                        }`}
                      />
                    </div>
                  </div>
                  {!collapsedSections.mapping && (
                    <div className="p-4 space-y-4 border-t border-slate-100 bg-white">
                      <div className="text-[10px] text-slate-655 bg-slate-50 border border-border rounded-xl p-3.5 space-y-1.5 font-mono max-h-32 overflow-y-auto custom-scrollbar shadow-inner-sm">
                        {(() => {
                          let currentMapping: Record<string, string> = {};
                          try {
                            const value = properties.mapping_template;
                            currentMapping =
                              typeof value === 'string' ? JSON.parse(value) : value || {};
                          } catch {
                            currentMapping = {};
                          }

                          return Object.keys(currentMapping).length > 0 ? (
                            Object.entries(currentMapping).map(([tgt, src]) => (
                              <div
                                key={tgt}
                                className="truncate flex items-center justify-between gap-1.5 border-b border-slate-100/50 pb-1 last:border-0 last:pb-0"
                              >
                                <span className="text-primary font-semibold">{tgt}</span>
                                <span className="text-muted-foreground font-normal truncate">
                                  &larr; {String(src)}
                                </span>
                              </div>
                            ))
                          ) : (
                            <p className="text-[10px] text-slate-455 italic font-sans py-1 text-center">
                              No input parameters or mappings configured yet.
                            </p>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Accordion Item: Runtime System */}
              {systemEntries.length > 0 && (
                <div className="border border-border rounded-xl overflow-hidden shadow-sm bg-white">
                  <button
                    type="button"
                    onClick={() => toggleSection('system')}
                    className="w-full flex items-center justify-between p-3.5 bg-slate-50/50 hover:bg-slate-50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">
                        Runtime System
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[8px] font-bold text-muted-foreground bg-slate-100 px-1.5 py-0.5 rounded border border-border tracking-wide uppercase shrink-0">
                        READ ONLY
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                          collapsedSections.system ? '-rotate-90' : 'rotate-0'
                        }`}
                      />
                    </div>
                  </button>
                  {!collapsedSections.system && (
                    <div className="p-4 space-y-4 border-t border-slate-100 bg-white">
                      {canEditTier1 && selectedTier1ResourceId && (
                        <button
                          type="button"
                          onClick={() => setTier1DrawerResourceId(selectedTier1ResourceId)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit Tier-1 Config</span>
                        </button>
                      )}
                      <div className="bg-slate-50/75 rounded-xl p-3 border border-border space-y-2.5 shadow-sm">
                        {systemEntries.map(([key, value]) => {
                          // EPIC-NODE-PROPS-UI-001: schema label + read-only textarea for textarea/long values
                          const sysSchema = schemaByKey[key] || {};
                          const label = resolveFieldLabel(sysSchema.label, key);
                          const isCopied = copiedKey === key;
                          const sysType = String(sysSchema.type || '').toLowerCase();
                          const sysStr =
                            typeof value === 'object' && value !== null
                              ? JSON.stringify(value)
                              : String(value ?? '');
                          const isSysTextarea =
                            sysType === 'textarea' || sysType === 'text area' || sysStr.length > 60;
                          if (isSysTextarea) {
                            return (
                              <div key={key} className="space-y-1 py-0.5 group/row">
                                <div className="flex justify-between items-center gap-2">
                                  <span
                                    className="font-semibold text-[10px] text-slate-500 truncate"
                                    title={sysSchema.description}
                                  >
                                    {label}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(key, value)}
                                    className="p-1 hover:bg-surface-container-high rounded transition-colors shrink-0 opacity-0 group-hover/row:opacity-100 focus:opacity-100 text-slate-400 hover:text-slate-655 cursor-pointer"
                                    title="Copy to clipboard"
                                  >
                                    {isCopied ? (
                                      <Check className="w-3 h-3 text-emerald-600 font-bold" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                                <textarea
                                  readOnly
                                  value={sysStr}
                                  rows={3}
                                  className="w-full font-mono text-[10px] text-slate-700 bg-white border border-border px-2 py-1 rounded shadow-inner-sm resize-y outline-none"
                                />
                              </div>
                            );
                          }
                          return (
                            <div
                              key={key}
                              className="flex justify-between items-center gap-2 py-0.5 group/row"
                            >
                              <span className="font-semibold text-[10px] text-slate-500 truncate">
                                {label}
                              </span>
                              <div className="flex items-center gap-1.5 max-w-[70%]">
                                <span
                                  className="font-mono text-[10px] text-slate-700 bg-white border border-border px-2 py-0.5 rounded shadow-inner-sm truncate"
                                  title={
                                    typeof value === 'object' && value !== null
                                      ? JSON.stringify(value)
                                      : String(value ?? '')
                                  }
                                >
                                  {typeof value === 'object' && value !== null
                                    ? JSON.stringify(value)
                                    : String(value ?? '')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(key, value)}
                                  className="p-1 hover:bg-surface-container-high rounded transition-colors shrink-0 opacity-0 group-hover/row:opacity-100 focus:opacity-100 text-slate-400 hover:text-slate-655 cursor-pointer"
                                  title="Copy to clipboard"
                                >
                                  {isCopied ? (
                                    <Check className="w-3 h-3 text-emerald-600 font-bold" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
                </div>
              );
            })()}
          </div>

          {/* Right column: Data Contracts & upstream reference */}
          <div
            className={`${
              viewMode === 'contract' ? 'block' : 'hidden lg:block'
            } lg:col-span-5 xl:col-span-4 border-t lg:border-t-0 lg:border-l border-border bg-surface-container/30 overflow-y-auto custom-scrollbar p-5 sm:p-6`}
          >
            {renderContractsColumn()}
          </div>
        </div>

        {/* Footer - Delete (left) and Close/Save (right) */}
        {(onSave || selectedNode) && (
          <div className="px-6 py-3.5 border-t border-border bg-surface-container/30 shrink-0 flex items-center justify-between gap-3">
            <div>
              {userRole !== 'user' &&
                onDeleteNode &&
                selectedNode &&
                !(selectedNode.data as any)?.is_protected &&
                (selectedNode.data as any)?.name !== 'base_node' && (
                  <button
                    type="button"
                    onClick={() => {
                      const nodeName =
                        (selectedNode.data as any).label ||
                        (selectedNode.data as any).name ||
                        selectedNode.id;
                      if (window.confirm(`Are you sure you want to delete the node "${nodeName}"?`)) {
                        onDeleteNode(selectedNode.id);
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 border border-rose-200 hover:border-rose-300 text-rose-600 hover:bg-rose-50 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Node
                  </button>
                )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleMinimize}
                className="px-4 py-2 text-xs font-semibold text-on-surface-variant bg-card border border-border hover:bg-surface-container rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveInstanceProperties}
                disabled={isSaving}
                className="flex items-center justify-center gap-2 px-5 py-2 bg-primary hover:bg-primary/90 disabled:bg-primary/60 rounded-xl text-xs font-bold text-primary-foreground shadow-sm hover:shadow-md transition-all cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        )}

        {/* Modal for defining input/output contracts from JSON sample */}
        <JsonSchemaGeneratorModal
          isOpen={isGeneratorModalOpen}
          onClose={() => setIsGeneratorModalOpen(false)}
          initialSchema={generatorModalType === 'input' ? inputContract : outputContract}
          onSave={(schema) => handleSaveContract(generatorModalType, schema)}
          reservedTopLevelKeys={
            String(
              (selectedNode?.data as any)?.node_type || (selectedNode?.data as any)?.nodeType || '',
            ).toUpperCase() === 'TRIGGER'
              ? ['request']
              : []
          }
          title={
            generatorModalType === 'input'
              ? `Define Input Contract for ${(selectedNode?.data as any)?.label || 'Node'}`
              : `Define Output Contract for ${(selectedNode?.data as any)?.label || 'Node'}`
          }
        />
        <ScheduleGeneratorModal
          open={isScheduleModalOpen}
          onClose={() => setIsScheduleModalOpen(false)}
          timezone={String(properties?.timezone || systemProperties?.timezone || 'UTC')}
          onApply={(updates) => handleMultiplePropertiesChange(updates)}
        />
        <StudioResourceDrawer
          open={Boolean(tier1DrawerResourceId)}
          onClose={() => {
            setTier1DrawerResourceId(null);
            if (selectedNode && workflowId) {
              api
                .getAgentNodeProperties(workflowId, selectedNode.id)
                .then((res) => {
                  if (!res) return;
                  setSystemProperties(
                    parseSystemProperties(res?.system_level_properties || res?.system_properties || {}),
                  );
                })
                .catch(() => {});
            }
          }}
          resourceId={tier1DrawerResourceId}
          baseTools={tier1MetaQuery.data?.base_tools ?? []}
          categories={tier1MetaQuery.data?.categories ?? []}
        />
      </div>
    </div>
  );
}

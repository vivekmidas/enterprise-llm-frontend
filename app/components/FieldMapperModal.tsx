'use client';
import { useState, useMemo, useEffect } from 'react';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore – @types/react-dom not linked in pnpm virtual store
import { createPortal } from 'react-dom';
import {
  X,
  ArrowRightLeft,
  Wand2,
  Info,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Folder,
  FileCode,
  Search,
  Braces,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  buildNodeScopedPath,
  type UpstreamAncestorNode,
} from '../workflow-builder/utils/upstreamAncestors';

interface FieldMapperModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceContract?: any;
  upstreamAncestors?: UpstreamAncestorNode[];
  targetContract?: any;
  sourceNodeName?: string;
  targetNodeName?: string;
  currentMapping: Record<string, any>;
  onSaveMapping: (mapping: Record<string, any>) => void;
  readOnly?: boolean;
}

interface TreeNode {
  name: string;
  path: string;
  type: string;
  required: boolean;
  description?: string;
  allowedValues?: string[];
  defaultValue?: any;
  children?: TreeNode[];
  isLeaf: boolean;
}

// Convert flat rules contract to JSON schema
const convertRulesToSchema = (parsed: any): any => {
  const root: any = {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: parsed.additional_fields ?? parsed.additionalProperties ?? true,
  };

  const rules = Array.isArray(parsed.rules) ? parsed.rules : [];
  rules.forEach((rule: any) => {
    if (!rule || typeof rule !== 'object') return;
    const fieldName = rule.field_name || rule.name || rule.field || rule.key || '';
    if (!fieldName) return;

    const fieldSchema: any = {
      type: rule.field_type || rule.type || 'string',
      description: rule.description || '',
      required: rule.required || rule.mandatory || false,
    };

    if (rule.allowed_values) fieldSchema.enum = rule.allowed_values;
    else if (rule.enum) fieldSchema.enum = rule.enum;
    if (rule.default !== undefined) fieldSchema.default = rule.default;

    // split dots for nested paths
    const parts = fieldName.split('.');
    let current = root;
    parts.forEach((part: string, idx: number) => {
      const isLeaf = idx === parts.length - 1;
      if (!current.properties) current.properties = {};

      if (isLeaf) {
        const existing = current.properties[part] || {};
        // Preserve child-required array if nested children were already attached to this object.
        const preservedRequired = Array.isArray(existing.required)
          ? existing.required
          : fieldSchema.required;
        current.properties[part] = {
          ...existing,
          ...fieldSchema,
          required: preservedRequired,
        };
        if (fieldSchema.required) {
          if (!Array.isArray(current.required)) current.required = [];
          if (!current.required.includes(part)) {
            current.required.push(part);
          }
        }
      } else {
        if (!current.properties[part]) {
          current.properties[part] = {
            type: 'object',
            properties: {},
            required: [],
          };
        } else if (!Array.isArray(current.properties[part].required)) {
          // Parent object was previously created as a leaf with boolean `required`; convert to child-key array.
          current.properties[part] = {
            ...current.properties[part],
            type: 'object',
            properties: current.properties[part].properties || {},
            required: [],
          };
        }
        current = current.properties[part];
      }
    });
  });

  return root;
};

// Convert legacy format to JSON schema
const convertLegacyToSchema = (parsed: any): any => {
  const root: any = {
    type: 'object',
    properties: {},
    required: [],
  };

  const metadataKeys = [
    'type',
    'properties',
    'required',
    'additionalProperties',
    'additional_fields',
    'version',
    'rules',
  ];

  Object.entries(parsed).forEach(([key, val]: [string, any]) => {
    if (metadataKeys.includes(key)) return;
    if (typeof val === 'string') {
      root.properties[key] = { type: val };
    } else if (val && typeof val === 'object') {
      root.properties[key] = {
        type: val.type || 'string',
        description: val.description || '',
        required: val.required || val.mandatory || false,
        properties: val.properties,
      };
      if (val.required || val.mandatory) {
        root.required.push(key);
      }
    }
  });

  return root;
};

// Ensure standard JSON schema structure has required metadata at leaf property level
const normalizeJsonSchema = (schema: any): any => {
  if (!schema || typeof schema !== 'object') return schema;
  const normalized = { ...schema };

  if (normalized.properties && typeof normalized.properties === 'object') {
    const requiredList = Array.isArray(normalized.required) ? normalized.required : [];
    const newProperties: any = {};
    for (const [key, value] of Object.entries(normalized.properties)) {
      let valSchema = typeof value === 'string' ? { type: value } : { ...(value as any) };
      if (requiredList.includes(key)) {
        valSchema.required = true;
      }
      if (valSchema.properties || valSchema.type === 'object') {
        valSchema = normalizeJsonSchema(valSchema);
      }
      newProperties[key] = valSchema;
    }
    normalized.properties = newProperties;
  }
  return normalized;
};

// Main entry point for contract normalization
const normalizeContract = (contract: any): any => {
  if (!contract) return { type: 'object', properties: {} };
  let parsed = contract;
  if (typeof contract === 'string') {
    try {
      parsed = JSON.parse(contract);
    } catch (e) {
      return { type: 'object', properties: {} };
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { type: 'object', properties: {} };
  }

  if (parsed.input_contract) return normalizeContract(parsed.input_contract);
  if (parsed.output_contract) return normalizeContract(parsed.output_contract);
  if (parsed.inputContract) return normalizeContract(parsed.inputContract);
  if (parsed.outputContract) return normalizeContract(parsed.outputContract);

  if (Array.isArray(parsed.rules)) {
    return normalizeJsonSchema(convertRulesToSchema(parsed));
  }

  if (parsed.properties || parsed.type === 'object') {
    return normalizeJsonSchema(parsed);
  }

  return normalizeJsonSchema(convertLegacyToSchema(parsed));
};

// Build tree from schema
const buildTreeFromSchema = (schema: any, prefix = ''): TreeNode[] => {
  if (!schema || typeof schema !== 'object') return [];
  const props = schema.properties;
  if (!props || typeof props !== 'object') return [];

  const requiredList = Array.isArray(schema.required) ? schema.required : [];

  return Object.keys(props).map((key) => {
    const val = props[key];
    const path = prefix ? `${prefix}.${key}` : key;
    const isRequired = requiredList.includes(key) || val.required === true;

    const children =
      val.type === 'object' || val.properties ? buildTreeFromSchema(val, path) : undefined;

    return {
      name: key,
      path,
      type: val.type || 'any',
      required: isRequired,
      description: val.description,
      allowedValues: Array.isArray(val.enum)
        ? val.enum.map((v: any) => String(v))
        : Array.isArray(val.allowed_values)
          ? val.allowed_values.map((v: any) => String(v))
          : undefined,
      defaultValue: val.default,
      children,
      isLeaf: !children || children.length === 0,
    };
  });
};

const formatMappingExpression = (paths: string | string[]): string | string[] => {
  const pathList = Array.isArray(paths) ? paths : [paths];
  if (pathList.length === 0) return '';

  // Produce standard Jinja2 variable syntax: {{path}}
  // The backend resolves these against the predecessor node's output data.
  const formatted = pathList.map((p) => `{{${p}}}`);
  if (pathList.length === 1) {
    return formatted[0];
  }
  return formatted;
};

const extractPathsFromExpression = (expr: any): string[] => {
  if (!expr) return [];
  if (Array.isArray(expr)) {
    return expr.flatMap(extractPathsFromExpression);
  }
  if (typeof expr !== 'string') return [];

  const trimmed = expr.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.flatMap(extractPathsFromExpression);
      }
    } catch {}
  }

  // Support node-scoped expressions including bracketed node IDs like {{ nodes["node-a"].output.field }}
  const matches = [...trimmed.matchAll(/\{\{\s*(.*?)\s*\}\}/g)];
  if (matches.length > 0) {
    return matches.map((m) => {
      const inner = m[1].trim();
      if (
        (inner.startsWith("'") && inner.endsWith("'")) ||
        (inner.startsWith('"') && inner.endsWith('"'))
      ) {
        return inner.slice(1, -1).trim();
      }
      return inner;
    });
  }

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed
      .slice(1, -1)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  return [trimmed];
};

interface SourceTreePopoverProps {
  sourceTree: TreeNode[];
  targetPath: string;
  onSelect: (path: string | string[]) => void;
  onClose: () => void;
  currentValue?: any;
}

function SourceTreePopover({
  sourceTree,
  targetPath,
  onSelect,
  onClose,
  currentValue,
}: SourceTreePopoverProps) {
  const [search, setSearch] = useState('');
  const [popoverExpanded, setPopoverExpanded] = useState<Record<string, boolean>>({});
  const [selectedPaths, setSelectedPaths] = useState<string[]>(() => {
    return Array.from(new Set(extractPathsFromExpression(currentValue)));
  });
  const [fixedPos, setFixedPos] = useState<{ top?: number; bottom?: number; right: number } | null>(
    null,
  );

  // Calculate fixed position from trigger button so the popover escapes overflow containers
  useEffect(() => {
    const triggerEl = document.getElementById(`trigger-${targetPath}`);
    if (triggerEl) {
      const rect = triggerEl.getBoundingClientRect();
      const popoverHeight = 280;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < popoverHeight) {
        setFixedPos({
          bottom: window.innerHeight - rect.top + 4,
          right: window.innerWidth - rect.right,
        });
      } else {
        setFixedPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
      }
    }
  }, [targetPath]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const popoverEl = document.getElementById(`popover-${targetPath}`);
      const triggerEl = document.getElementById(`trigger-${targetPath}`);
      if (
        popoverEl &&
        !popoverEl.contains(e.target as Node) &&
        triggerEl &&
        !triggerEl.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [targetPath, onClose]);

  const filterTree = (nodes: TreeNode[], query: string): TreeNode[] => {
    if (!query) return nodes;
    const lowerQuery = query.toLowerCase();

    return nodes
      .map((node) => {
        if (node.isLeaf) {
          return node.name.toLowerCase().includes(lowerQuery) ||
            node.path.toLowerCase().includes(lowerQuery)
            ? node
            : null;
        }
        const filteredChildren = node.children ? filterTree(node.children, query) : [];
        if (filteredChildren.length > 0 || node.name.toLowerCase().includes(lowerQuery)) {
          return { ...node, children: filteredChildren };
        }
        return null;
      })
      .filter((n): n is TreeNode => n !== null);
  };

  const filteredSourceTree = useMemo(() => {
    return filterTree(sourceTree, search);
  }, [sourceTree, search]);

  const toggleExpand = (path: string) => {
    setPopoverExpanded((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const renderSourceTree = (nodes: TreeNode[], depth = 0) => {
    return nodes.map((node) => {
      const isLeaf = node.isLeaf;
      const isExpanded = popoverExpanded[node.path] !== false;
      const isChecked = selectedPaths.includes(node.path);

      return (
        <div key={node.path} className="flex flex-col">
          <div
            onClick={() => {
              if (isLeaf) {
                setSelectedPaths((prev) => {
                  const unique = new Set(prev);
                  if (isChecked) {
                    unique.delete(node.path);
                  } else {
                    unique.add(node.path);
                  }
                  return Array.from(unique);
                });
              } else {
                toggleExpand(node.path);
              }
            }}
            className={`flex items-center gap-1.5 py-1 px-2 text-[11px] rounded-md cursor-pointer transition-colors ${
              isLeaf
                ? 'hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-mono pl-4'
                : 'hover:bg-slate-100 text-slate-600 font-medium'
            }`}
            style={{ paddingLeft: `${depth * 0.75 + (isLeaf ? 1.25 : 0.25)}rem` }}
          >
            {!isLeaf && (
              <span className="text-slate-400">
                {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </span>
            )}
            {isLeaf && (
              <input
                type="checkbox"
                checked={isChecked}
                readOnly
                className="w-3.5 h-3.5 rounded border-slate-300 text-primary focus:ring-blue-500 mr-1 cursor-pointer flex-shrink-0"
              />
            )}
            {!isLeaf ? (
              <Folder size={11} className="text-blue-500 fill-blue-500/10 flex-shrink-0" />
            ) : (
              <FileCode size={11} className="text-slate-400 flex-shrink-0" />
            )}
            <span className="flex-1 truncate">{node.name}</span>
            {isLeaf && (
              <span className="text-[9px] px-1 text-slate-400 bg-slate-50 border border-slate-100 rounded font-mono flex-shrink-0">
                {node.type}
              </span>
            )}
          </div>

          {!isLeaf && isExpanded && node.children && (
            <div className="flex flex-col">{renderSourceTree(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  if (!fixedPos) return null;

  return createPortal(
    <div
      id={`popover-${targetPath}`}
      style={{
        position: 'fixed',
        top: fixedPos.top,
        bottom: fixedPos.bottom,
        right: fixedPos.right,
        width: '340px',
        zIndex: 9999,
      }}
      className="bg-white border border-slate-200 rounded-xl shadow-xl flex flex-col max-h-72 animate-in fade-in slide-in-from-top-1 duration-100"
    >
      <div className="p-2 border-b border-slate-100 flex items-center bg-slate-50/50 rounded-t-xl flex-shrink-0">
        <div className="relative w-full">
          <input
            type="text"
            placeholder="Search source fields..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-7 pr-2 py-1 text-xs border border-slate-200 rounded-md outline-none focus:border-blue-500 transition-all bg-white text-slate-800 placeholder:text-slate-400"
            autoFocus
          />
          <Search size={12} className="absolute left-2.5 top-2 text-slate-400" />
        </div>
      </div>
      <div className="p-2 overflow-auto flex-1 flex flex-col gap-0.5 min-h-0">
        {filteredSourceTree.length === 0 ? (
          <span className="text-[11px] text-slate-400 text-center py-4">No matching fields</span>
        ) : (
          renderSourceTree(filteredSourceTree)
        )}
      </div>
      <div className="p-2 border-t border-slate-100 flex items-center justify-between bg-slate-50/80 rounded-b-xl gap-2 flex-shrink-0">
        <span className="text-[10px] text-slate-500 font-semibold pl-1 font-mono">
          {selectedPaths.length} selected
        </span>
        <div className="flex gap-1.5">
          <button
            onClick={() => setSelectedPaths([])}
            disabled={selectedPaths.length === 0}
            className="px-2.5 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-200/50 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Clear
          </button>
          <button
            onClick={() => {
              if (selectedPaths.length > 0) {
                onSelect(formatMappingExpression(selectedPaths));
              }
            }}
            disabled={selectedPaths.length === 0}
            className="px-3 py-1 bg-primary hover:bg-primary/90 text-primary-foreground text-[10px] font-bold rounded shadow-sm transition-all shadow-blue-500/10 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
          >
            Insert
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function FieldMapperModal({
  isOpen,
  onClose,
  sourceContract,
  upstreamAncestors = [],
  targetContract,
  sourceNodeName,
  targetNodeName,
  currentMapping,
  onSaveMapping,
  readOnly = false,
}: FieldMapperModalProps) {
  const [mapping, setMapping] = useState<Record<string, any>>(currentMapping);
  const [localSourceContract, setLocalSourceContract] = useState(sourceContract);
  const [localAncestors, setLocalAncestors] = useState<UpstreamAncestorNode[]>(upstreamAncestors);
  const [localTargetContract, setLocalTargetContract] = useState(targetContract);
  const [showRawContracts, setShowRawContracts] = useState(false);
  const [activePopover, setActivePopover] = useState<string | null>(null);
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({});

  // Sync state with currentMapping when open
  useEffect(() => {
    if (isOpen) {
      setMapping(currentMapping);
    }
  }, [isOpen, currentMapping]);

  // Fetch standard contracts from NodesDB based on node names if provided
  useEffect(() => {
    if (!isOpen) return;

    const syncContracts = async () => {
      try {
        const nodesData = await api.getNodes();
        const nodesList = Array.isArray(nodesData)
          ? nodesData
          : (nodesData as any).nodes || (nodesData as any).agents || [];

        if (upstreamAncestors && upstreamAncestors.length > 0) {
          const hydratedAncestors = upstreamAncestors.map((anc) => {
            const match = nodesList.find((n: any) => n.name === anc.name);
            const hasOut = anc.outputContract && Object.keys(anc.outputContract).length > 0;
            const hasIn = anc.inputContract && Object.keys(anc.inputContract).length > 0;
            return {
              ...anc,
              outputContract: hasOut ? anc.outputContract : match?.output_contract || {},
              inputContract: hasIn ? anc.inputContract : match?.input_contract || {},
            };
          });
          setLocalAncestors(hydratedAncestors);
        } else {
          setLocalAncestors([]);
        }

        if (sourceContract && Object.keys(sourceContract).length > 0) {
          setLocalSourceContract(sourceContract);
        } else if (sourceNodeName) {
          const match = nodesList.find((n: any) => n.name === sourceNodeName);
          if (match) setLocalSourceContract(match.output_contract || {});
        } else {
          setLocalSourceContract(sourceContract || {});
        }

        if (targetContract && Object.keys(targetContract).length > 0) {
          setLocalTargetContract(targetContract);
        } else if (targetNodeName) {
          const match = nodesList.find((n: any) => n.name === targetNodeName);
          if (match) setLocalTargetContract(match.input_contract || {});
        } else {
          setLocalTargetContract(targetContract || {});
        }
      } catch (err) {
        console.error('Failed to sync node contracts from NodesDB:', err);
        setLocalAncestors(upstreamAncestors || []);
      }
    };

    syncContracts();
  }, [isOpen, sourceNodeName, targetNodeName, sourceContract, targetContract, upstreamAncestors]);

  const normalizedSourceContract = useMemo(() => {
    return normalizeContract(localSourceContract);
  }, [localSourceContract]);

  const normalizedTargetContract = useMemo(() => {
    return normalizeContract(localTargetContract);
  }, [localTargetContract]);

  /**
   * Flatten schema is preserved to allow auto-map functions and simple array filtering
   */
  const flattenSchema = (obj: any, prefix = ''): string[] => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
    const props = obj.properties || obj;
    if (typeof props !== 'object' || Array.isArray(props)) return [];

    const metadataKeys = ['mandatory', 'required', 'type', 'values', 'description'];

    return Object.keys(props).reduce((acc: string[], key: string) => {
      if (metadataKeys.includes(key.toLowerCase())) return acc;

      const currentPath = prefix ? `${prefix}.${key}` : key;
      const val = props[key];

      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const isSchema = !!val.properties;
        const hasMetadata = Object.keys(val).some((k) => metadataKeys.includes(k.toLowerCase()));
        const isPlainObject = Object.keys(val).length > 0 && !val.type && !hasMetadata;

        if (isSchema || isPlainObject) {
          return [...acc, ...flattenSchema(val, currentPath)];
        }
      }
      return [...acc, currentPath];
    }, []);
  };

  const getFieldMeta = (obj: any, path: string) => {
    if (!obj) return null;
    const parts = path.split('.');
    let current = obj.properties || obj;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!current || typeof current !== 'object' || Array.isArray(current)) return null;
      const field = current[part];
      if (field === undefined) return null;
      if (i === parts.length - 1) {
        return typeof field === 'string' ? { type: field } : field;
      }
      current = field.properties || field;
    }
    return null;
  };

  const sourceFields = useMemo(() => {
    if (localAncestors.length > 0) {
      const paths: string[] = [];
      localAncestors.forEach((anc) => {
        const outSchema = normalizeContract(anc.outputContract);
        const inSchema = normalizeContract(anc.inputContract);
        flattenSchema(outSchema).forEach((p) => paths.push(buildNodeScopedPath(anc.id, 'output', p)));
        flattenSchema(inSchema).forEach((p) => paths.push(buildNodeScopedPath(anc.id, 'input', p)));
      });
      return paths;
    }
    return flattenSchema(normalizedSourceContract);
  }, [localAncestors, normalizedSourceContract]);

  const targetFields = useMemo(() => {
    return flattenSchema(normalizedTargetContract);
  }, [normalizedTargetContract]);

  // Build ancestor-grouped source tree (Output + Input contracts per upstream node, PRD-EXEC-001 / FE-9)
  const sourceTree = useMemo<TreeNode[]>(() => {
    if (localAncestors.length > 0) {
      const prefixTree = (
        nodesList: TreeNode[],
        nodeId: string,
        section: 'output' | 'input',
      ): TreeNode[] =>
        nodesList.map((n) => ({
          ...n,
          path: buildNodeScopedPath(nodeId, section, n.path),
          children: n.children ? prefixTree(n.children, nodeId, section) : undefined,
        }));

      return localAncestors
        .map((anc): TreeNode | null => {
          const outChildren = prefixTree(
            buildTreeFromSchema(normalizeContract(anc.outputContract)),
            anc.id,
            'output',
          );
          const inChildren = prefixTree(
            buildTreeFromSchema(normalizeContract(anc.inputContract)),
            anc.id,
            'input',
          );
          const sectionFolders: TreeNode[] = [];
          if (outChildren.length > 0) {
            sectionFolders.push({
              name: 'Output',
              path: buildNodeScopedPath(anc.id, 'output', ''),
              type: 'object',
              required: false,
              children: outChildren,
              isLeaf: false,
            });
          }
          if (inChildren.length > 0) {
            sectionFolders.push({
              name: 'Input',
              path: buildNodeScopedPath(anc.id, 'input', ''),
              type: 'object',
              required: false,
              children: inChildren,
              isLeaf: false,
            });
          }
          if (sectionFolders.length === 0) return null;
          return {
            name: `${anc.label} (${anc.id})`,
            path: `nodes.${anc.id}`,
            type: 'node',
            required: false,
            children: sectionFolders,
            isLeaf: false,
          };
        })
        .filter((item): item is TreeNode => item !== null);
    }
    return buildTreeFromSchema(normalizedSourceContract);
  }, [localAncestors, normalizedSourceContract]);

  const targetTree = useMemo(() => {
    return buildTreeFromSchema(normalizedTargetContract);
  }, [normalizedTargetContract]);

  const handleAutoMap = () => {
    const newMapping = { ...mapping };
    if (localAncestors.length > 0) {
      // Prefer direct parent outputs first, then earlier ancestors' outputs
      const orderedAncestors = [
        ...localAncestors.filter((a) => a.isDirectParent),
        ...localAncestors.filter((a) => !a.isDirectParent).reverse(),
      ];
      const candidates: Array<{ leaf: string; fullPath: string }> = [];
      orderedAncestors.forEach((anc) => {
        flattenSchema(normalizeContract(anc.outputContract)).forEach((p) => {
          candidates.push({ leaf: p, fullPath: buildNodeScopedPath(anc.id, 'output', p) });
        });
      });
      targetFields.forEach((target) => {
        const match = candidates.find((c) => c.leaf.toLowerCase() === target.toLowerCase());
        if (match) {
          newMapping[target] = formatMappingExpression(match.fullPath);
        }
      });
    } else {
      targetFields.forEach((target) => {
        const match = sourceFields.find((s) => s.toLowerCase() === target.toLowerCase());
        if (match) {
          newMapping[target] = formatMappingExpression(match);
        }
      });
    }
    setMapping(newMapping);
  };

  const toggleCollapse = (path: string) => {
    setExpandedPaths((prev) => ({
      ...prev,
      [path]: prev[path] === false ? true : false,
    }));
  };

  const castValueToTargetType = (path: string, value: any): any => {
    if (value === undefined || value === null || value === '') {
      return value;
    }

    const meta = getFieldMeta(normalizedTargetContract, path);
    const expectedType = meta?.type;

    if (expectedType === 'array') {
      if (Array.isArray(value)) {
        return value;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.startsWith('{{') && trimmed.endsWith('}}')) {
          return trimmed;
        }
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
              return parsed;
            }
          } catch {
            return trimmed
              .slice(1, -1)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
          }
        }
        if (trimmed.includes(',')) {
          return trimmed
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        }
        return [trimmed];
      }
      return [value];
    }

    if (expectedType === 'object') {
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              return parsed;
            }
          } catch {}
        }
      }
    }

    return value;
  };

  const updateMapping = (path: string, value: any) => {
    const newMapping = { ...mapping };
    if (!value) {
      delete newMapping[path];
    } else {
      newMapping[path] = value;
    }
    setMapping(newMapping);
  };

  if (!isOpen) return null;

  const renderTargetTree = (nodes: TreeNode[], depth = 0) => {
    return nodes.map((node) => {
      const isLeaf = node.isLeaf;
      const isRequired = node.required;
      const isExpanded = expandedPaths[node.path] !== false;

      return (
        <div key={node.path} className="flex flex-col">
          {/* Node Row */}
          <div
            className={`flex items-center justify-between py-2.5 px-3 border-b border-slate-100 hover:bg-slate-50/50 transition-colors gap-4`}
            style={{ paddingLeft: `${depth * 1.5 + 0.75}rem` }}
          >
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {!isLeaf ? (
                <button
                  onClick={() => toggleCollapse(node.path)}
                  className="p-1 hover:bg-slate-200/60 rounded text-slate-500 transition-colors"
                >
                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
              ) : (
                <span className="w-6 flex-shrink-0" />
              )}

              <span
                className={`text-xs font-semibold ${isLeaf ? 'text-slate-800 font-mono' : 'text-slate-600'}`}
              >
                {node.name}
              </span>

              {isLeaf ? (
                <>
                  <span className="text-[10px] text-slate-400 font-mono italic">{node.type}</span>
                  {isRequired && (
                    <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 uppercase tracking-tighter">
                      Required
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-medium">
                  object
                </span>
              )}
            </div>

            {/* Mapping Input (Only for Leaf Nodes) */}
            {isLeaf && (
              <div className="flex items-center gap-1.5 relative w-[380px] flex-shrink-0">
                {(() => {
                  const currentVal = mapping[node.path] !== undefined ? mapping[node.path] : node.defaultValue ?? '';
                  const isMapped =
                    typeof currentVal === 'string' &&
                    currentVal.includes('{{') &&
                    currentVal.includes('}}');
                  const hasAllowed =
                    Array.isArray(node.allowedValues) && node.allowedValues.length > 0;

                  if (hasAllowed && !isMapped) {
                    return (
                      <select
                        value={String(currentVal || '')}
                        onChange={(e) => updateMapping(node.path, e.target.value)}
                        disabled={readOnly}
                        className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-sm cursor-pointer"
                      >
                        <option value="">-- Select {node.name} --</option>
                        {node.allowedValues!.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    );
                  }

                  return (
                    <div className="flex-1 flex items-center bg-white border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 shadow-sm transition-all overflow-hidden">
                      {/* Jinja2 template prefix indicator */}
                      <span className="pl-2 pr-1 text-[10px] font-mono text-blue-400 select-none flex-shrink-0">
                        {isMapped ? '{{ }}' : 'Fixed'}
                      </span>
                      <input
                        type="text"
                        value={
                          Array.isArray(mapping[node.path])
                            ? JSON.stringify(mapping[node.path])
                            : mapping[node.path] !== undefined
                              ? mapping[node.path]
                              : node.defaultValue ?? ''
                        }
                        onChange={(e) => updateMapping(node.path, e.target.value)}
                        placeholder={
                          readOnly
                            ? 'No value configured'
                            : `Fixed value or {{ field_name }}`
                        }
                        className="w-full px-1.5 py-1.5 text-xs font-mono outline-none bg-white text-slate-800 placeholder:text-slate-400 disabled:opacity-75 disabled:cursor-not-allowed"
                        disabled={readOnly}
                      />
                      {mapping[node.path] && !readOnly && (
                        <button
                          onClick={() => updateMapping(node.path, '')}
                          className="p-1 mr-1 hover:bg-slate-100 rounded text-slate-400 hover:text-on-surface-variant transition-colors"
                          title="Clear value"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Popover trigger button */}
                {!readOnly && (
                  <button
                    id={`trigger-${node.path}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePopover(activePopover === node.path ? null : node.path);
                    }}
                    className={`p-1.5 border rounded-lg flex items-center justify-center transition-all ${
                      activePopover === node.path
                        ? 'bg-blue-50 border-blue-300 text-primary shadow-sm'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800'
                    }`}
                    title="Select field from source"
                  >
                    <Braces size={14} />
                  </button>
                )}

                {/* Popover */}
                {activePopover === node.path && (
                  <SourceTreePopover
                    sourceTree={sourceTree}
                    targetPath={node.path}
                    currentValue={mapping[node.path]}
                    onSelect={(selectedValue) => {
                      updateMapping(node.path, selectedValue);
                      setActivePopover(null);
                    }}
                    onClose={() => setActivePopover(null)}
                  />
                )}
              </div>
            )}
          </div>

          {/* Children nodes */}
          {!isLeaf && isExpanded && node.children && (
            <div className="flex flex-col">{renderTargetTree(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-[75vw] min-w-[75vw] max-w-[95vw] h-[80vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-primary" />
            <h2 className="text-sm font-bold text-slate-800">
              Mapping: {sourceNodeName || 'Source'} → {targetNodeName || 'Target'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="p-4 bg-blue-50/50 border-b flex items-center justify-between">
          <p className="text-xs text-blue-700 flex items-center gap-2">
            <Info size={14} />
            Map fields from any upstream node&apos;s output or input contract. Use {'{}'} to browse the ancestor tree.
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowRawContracts(!showRawContracts)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-200 text-primary hover:bg-blue-50 text-xs font-bold rounded-lg transition-all"
            >
              {showRawContracts ? <EyeOff size={14} /> : <Eye size={14} />}
              {showRawContracts ? 'Hide Contracts' : 'View Contracts'}
            </button>
            {!readOnly && (
              <button
                onClick={handleAutoMap}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-lg transition-all shadow-sm shadow-blue-500/20"
              >
                <Wand2 size={14} />
                Auto-map by Name
              </button>
            )}
          </div>
        </div>

        {showRawContracts && (
          <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border-b animate-in fade-in slide-in-from-top-2 duration-200 flex-shrink-0 max-h-[35%] overflow-auto">
            <div>
              <h4 className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">
                {localAncestors.length > 0
                  ? `Upstream Ancestor Contracts (${localAncestors.length} nodes)`
                  : `Source Contract (${sourceNodeName || 'Output'})`}
              </h4>
              <pre className="p-3 bg-slate-900 text-blue-400 text-[10px] rounded-lg border border-slate-800 font-mono max-h-36 overflow-auto shadow-inner">
                {JSON.stringify(
                  localAncestors.length > 0
                    ? localAncestors.map((a) => ({
                        node_id: a.id,
                        label: a.label,
                        output_contract: a.outputContract,
                        input_contract: a.inputContract,
                      }))
                    : localSourceContract || {},
                  null,
                  2,
                )}
              </pre>
            </div>
            <div>
              <h4 className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">
                Target Contract ({targetNodeName || 'Input'})
              </h4>
              <pre className="p-3 bg-slate-900 text-green-400 text-[10px] rounded-lg border border-slate-800 font-mono max-h-36 overflow-auto shadow-inner">
                {JSON.stringify(localTargetContract || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-auto p-4 h-full w-full min-h-0">
          <div className="border border-slate-200 rounded-xl h-full shadow-sm bg-slate-50/20 overflow-auto">
            {/* Headers */}
            <div className="flex justify-between py-2 px-3 bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <span>Target Fields & Structure ({targetNodeName || 'Input'})</span>
              <span className="w-[320px] pl-3">Source Mapping Expression</span>
            </div>
            <div className="flex flex-col bg-white">
              {targetTree.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No input properties defined in contract
                </div>
              ) : (
                renderTargetTree(targetTree)
              )}
            </div>
          </div>
        </div>

        <div className="p-4 border-t bg-slate-50 rounded-b-xl flex justify-end gap-3">
          {readOnly ? (
            <button
              onClick={onClose}
              className="px-5 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-lg transition-colors shadow-sm shadow-blue-500/20"
            >
              Close
            </button>
          ) : (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  // Ensure mapping values are Jinja2 {{ }} templates so the backend
                  // resolves them at runtime. Auto-wrap bare field paths typed manually ONLY if they
                  // map to an upstream node's output contract field.
                  const ensureJinjaTemplate = (val: any): any => {
                    if (Array.isArray(val)) return val.map(ensureJinjaTemplate);
                    if (typeof val !== 'string') return val;
                    const trimmed = val.trim();
                    if (!trimmed || trimmed.includes('{{')) return val;

                    const isUpstreamField = (path: string): boolean => {
                      if (path.startsWith('nodes.')) return true;
                      const cleanPath = path.startsWith('input_data.')
                        ? path.slice(11)
                        : path.startsWith('data.')
                          ? path.slice(5)
                          : path;

                      return sourceFields.some(
                        (field) =>
                          cleanPath === field ||
                          cleanPath.startsWith(field + '.') ||
                          cleanPath.startsWith(field + '['),
                      );
                    };

                    // Bare field path (word chars, dots, brackets, quotes) — wrap it only if it maps from upstream
                    if (/^[\w.[\]"'-]+$/.test(trimmed) && isUpstreamField(trimmed)) {
                      return `{{${trimmed}}}`;
                    }
                    return val;
                  };

                  const cleanedMapping: Record<string, any> = {};
                  for (const [path, val] of Object.entries(mapping)) {
                    if (path === '_required_fields') continue; // skip meta key
                    cleanedMapping[path] = ensureJinjaTemplate(castValueToTargetType(path, val));
                  }
                  onSaveMapping(cleanedMapping);
                }}
                className="px-5 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-lg shadow-sm shadow-blue-500/20"
              >
                Apply Mapping
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

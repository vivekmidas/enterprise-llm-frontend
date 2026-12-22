import type { Edge, Node } from '@xyflow/react';

/**
 * ============================================================================
 * BLOCK COMMENT: UPSTREAM ANCESTOR TRAVERSAL & NODE-SCOPED EXPRESSION HELPERS
 * Reference: PRD-EXEC-001 / FE-9 (Per-Node Isolated I/O & Ancestor Mapping)
 * Description:
 *   Walks workflow edges backwards from the selected node to collect ALL
 *   reachable upstream ancestor nodes in topological order (root/trigger first,
 *   direct parents last). Exposes both output_contract and input_contract per
 *   ancestor so PropertiesPanel and FieldMapperModal can display the full
 *   ancestor tree and emit canonical node-scoped Jinja expressions:
 *     - {{ nodes.<node_id>.output.<field> }}
 *     - {{ nodes.<node_id>.input.<field> }}
 * ============================================================================
 */
export interface UpstreamAncestorNode {
  id: string;
  name: string;
  label: string;
  nodeType: string;
  isDirectParent: boolean;
  outputContract: any;
  inputContract: any;
}

const VALID_JINJA_IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

const SET_VAR_TYPE_TO_SCHEMA: Record<string, string> = {
  string: 'string',
  number: 'number',
  boolean: 'boolean',
  list: 'array',
  object: 'object',
  date: 'string',
  null: 'null',
};

function inferJsonSchemaType(val: any): string {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  const t = typeof val;
  if (t === 'number') return 'number';
  if (t === 'boolean') return 'boolean';
  if (t === 'object') return 'object';
  return 'string';
}

/**
 * Extracts declared variable specs from a Set Variables node's data.
 * Supports:
 * - Array of variable spec objects: `[{ name, type, source_mode, value, scope }]`
 * - Plain key-value object map: `{ amount: 1500 }` (or JSON-stringified versions of either)
 */
export function extractSetVariableDefinitions(
  nodeData: Record<string, any> | null | undefined,
): Array<{ name: string; type: string; scope?: string }> {
  if (!nodeData || typeof nodeData !== 'object') return [];
  const nodeName = String(nodeData.name || '').toLowerCase();
  if (nodeName !== 'set_variable') return [];

  const rawVars =
    nodeData.properties?.variables ??
    nodeData.user_properties?.variables ??
    nodeData.userProperties?.variables;

  let parsed: any = rawVars;
  if (typeof rawVars === 'string' && rawVars.trim()) {
    try {
      parsed = JSON.parse(rawVars.trim());
    } catch {
      return [];
    }
  }

  if (Array.isArray(parsed)) {
    return parsed
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        name: String(item.name || '').trim(),
        type: SET_VAR_TYPE_TO_SCHEMA[String(item.type || 'string').toLowerCase()] || 'string',
        scope: item.scope ? String(item.scope).toLowerCase() : undefined,
      }))
      .filter((v) => v.name.length > 0);
  }

  if (parsed && typeof parsed === 'object') {
    return Object.entries(parsed)
      .map(([key, value]) => ({
        name: key.trim(),
        type: inferJsonSchemaType(value),
        scope: 'output',
      }))
      .filter((v) => v.name.length > 0);
  }

  return [];
}

/**
 * Synthesizes dynamic output_contract properties for Set Variables nodes,
 * whose manifest uses `{ type: "object", additionalProperties: true }`.
 */
function resolveEffectiveOutputContract(nodeData: Record<string, any>): any {
  const baseContract = nodeData.output_contract || nodeData.outputContract || null;
  const declaredVars = extractSetVariableDefinitions(nodeData);
  if (declaredVars.length === 0) return baseContract;

  let parsedBase: Record<string, any> = {};
  if (typeof baseContract === 'string') {
    try {
      const tmp = JSON.parse(baseContract);
      if (tmp && typeof tmp === 'object') parsedBase = tmp;
    } catch {
      parsedBase = {};
    }
  } else if (baseContract && typeof baseContract === 'object') {
    parsedBase = baseContract;
  }

  const existingProps =
    parsedBase.properties && typeof parsedBase.properties === 'object'
      ? parsedBase.properties
      : {};
  const mergedProps: Record<string, any> = { ...existingProps };
  for (const v of declaredVars) {
    if (!mergedProps[v.name]) {
      mergedProps[v.name] = {
        type: v.type,
        description: v.scope === 'context' ? 'Shared workflow variable' : 'Set variable output',
      };
    }
  }

  return {
    ...parsedBase,
    type: 'object',
    properties: mergedProps,
  };
}

/**
 * Builds the node-scoped Jinja path segment (without outer {{ }}), using
 * bracket notation when nodeId contains characters invalid in Jinja identifiers
 * (such as hyphens). Emits direct flat paths without a "data" wrapper envelope.
 */
export function buildNodeScopedPath(
  nodeId: string,
  section: 'output' | 'input',
  fieldPath: string,
): string {
  const nodeRef = VALID_JINJA_IDENT.test(nodeId)
    ? `nodes.${nodeId}`
    : `nodes[${JSON.stringify(nodeId)}]`;
  return fieldPath ? `${nodeRef}.${section}.${fieldPath}` : `${nodeRef}.${section}`;
}

/**
 * Formats a node-scoped Jinja expression string for mapping_template.
 */
export function formatNodeRefExpression(
  nodeId: string,
  section: 'output' | 'input',
  fieldPath: string,
): string {
  return `{{ ${buildNodeScopedPath(nodeId, section, fieldPath)} }}`;
}

/**
 * Collects all upstream ancestor nodes reachable via incoming edges from
 * `selectedNodeId`, ordered topologically (roots first, direct parents last).
 */
export function collectUpstreamAncestors(
  selectedNodeId: string | null | undefined,
  nodes: Node<any>[],
  edges: Edge[],
): UpstreamAncestorNode[] {
  if (!selectedNodeId || !Array.isArray(nodes) || !Array.isArray(edges)) {
    return [];
  }

  const nodeById = new Map<string, Node<any>>();
  nodes.forEach((n) => {
    if (n?.id) nodeById.set(String(n.id), n);
  });

  // Build reverse adjacency map (target -> sources[])
  const incomingByTarget = new Map<string, string[]>();
  const directParents = new Set<string>();
  edges.forEach((e) => {
    const src = String(e.source || '');
    const tgt = String(e.target || '');
    if (!src || !tgt || src === tgt) return;
    if (!incomingByTarget.has(tgt)) incomingByTarget.set(tgt, []);
    incomingByTarget.get(tgt)!.push(src);
    if (tgt === String(selectedNodeId)) {
      directParents.add(src);
    }
  });

  // Reverse BFS to discover all reachable ancestor IDs and their max depth from selectedNode
  const ancestorIds = new Set<string>();
  const distanceFromTarget = new Map<string, number>();
  const queue: Array<{ id: string; dist: number }> = [{ id: String(selectedNodeId), dist: 0 }];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const parents = incomingByTarget.get(curr.id) || [];
    for (const parentId of parents) {
      if (parentId === String(selectedNodeId)) continue; // cycle guard
      const nextDist = curr.dist + 1;
      const prevDist = distanceFromTarget.get(parentId);
      if (prevDist === undefined || nextDist > prevDist) {
        distanceFromTarget.set(parentId, nextDist);
      }
      if (!ancestorIds.has(parentId)) {
        ancestorIds.add(parentId);
        queue.push({ id: parentId, dist: nextDist });
      }
    }
  }

  if (ancestorIds.size === 0) return [];

  // Sort roots (largest distance from selectedNode) first, direct parents (dist 1) last
  const sortedIds = Array.from(ancestorIds).sort((a, b) => {
    const da = distanceFromTarget.get(a) ?? 0;
    const db = distanceFromTarget.get(b) ?? 0;
    if (db !== da) return db - da;
    return a.localeCompare(b);
  });

  return sortedIds
    .map((id) => {
      const n = nodeById.get(id);
      if (!n) return null;
      const data = (n.data || {}) as Record<string, any>;
      const name = String(data.name || n.type || id);
      const label = String(data.label || data.name || id);
      const nodeType = String(data.node_type || n.type || 'NODE');
      const outputContract = resolveEffectiveOutputContract(data);
      const inputContract = data.input_contract || data.inputContract || null;
      return {
        id,
        name,
        label,
        nodeType,
        isDirectParent: directParents.has(id),
        outputContract,
        inputContract,
      };
    })
    .filter((item): item is UpstreamAncestorNode => item !== null);
}

'use client';

import { useCallback, useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { getDemoFlowById } from '@/lib/demo-flows';
import {
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type Connection,
  useReactFlow,
  ReactFlowProvider,
  addEdge,
} from '@xyflow/react';

import '@xyflow/react/dist/style.css';

import { api } from '@/lib/api';
import {
  getRequiredPermissionForPath,
  hasPermissionScope,
  getDefaultRedirectForPermissions,
} from '@/lib/config/route_permissions';
import AgentSidebar from '../components/AgentSidebar';
import PropertiesPanel from '../components/PropertiesPanel';
import { Snackbar, type SnackbarSeverity } from '../components/ui/snackbar';
import { getCategory, normalizeAgent, resolveThemeColor } from '../components/component-categoriees';
import FieldMappingController from './components/FieldMappingController';
import {
  collectUpstreamAncestors,
  extractSetVariableDefinitions,
} from './utils/upstreamAncestors';
import WorkflowCanvas from './components/WorkflowCanvas';
import WorkflowEndpointBar, { type WorkflowInvocationSpec } from './components/WorkflowEndpointBar';
import WorkflowHeader from './components/WorkflowHeader';
import type { ExecutionStatus, NodeProperties, WorkflowNodeData, WorkflowTraceStep } from './types';
import {
  buildExecutionSequence,
  defaultEdgeOptions,
  getWorkflowNodes,
  initialNodes,
  maskSecrets,
  runAgentNode,
  stripNodeExecutionState,
} from './workflow-helpers';

function AgentBuilderContent() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<WorkflowNodeData>>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNode, setSelectedNode] = useState<Node<WorkflowNodeData> | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);
  const [agentId, setAgentId] = useState('');
  const [isAgentEnabled, setIsAgentEnabled] = useState(true);
  const [agentName, setAgentName] = useState('Email Channel');
  const [assetType, setAssetType] = useState<'workflow' | 'agent'>('workflow');
  const [agentCategory, setAgentCategory] = useState('default');
  const [availableCategories, setAvailableCategories] = useState<any[]>(['default']);
  const [agentVersion, setAgentVersion] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: SnackbarSeverity;
  }>({ open: false, message: '', severity: 'info' });
  const showSnackbar = useCallback((message: string, severity: SnackbarSeverity = 'info') => {
    setSnackbar({ open: true, message, severity });
  }, []);
  const [executionTrace, setExecutionTrace] = useState<WorkflowTraceStep[]>([]);
  const [isRunLogOpen, setIsRunLogOpen] = useState(false);
  const [availableAgentNames, setAvailableAgentNames] = useState<string[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [userId, setUserId] = useState<string>('1');
  const [customerId, setCustomerId] = useState<string | number | null>(null);
  const [customersList, setCustomersList] = useState<{ id: string; name: string; domain?: string | null }[]>([]);
  const [invocationSpec, setInvocationSpec] = useState<WorkflowInvocationSpec | null>(null);
  const [userRole, setUserRole] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');
  const [workflowOwnerId, setWorkflowOwnerId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const { screenToFlowPosition, getNodes, fitView } = useReactFlow();
  const [description, setAgentDescription] = useState('');
  const router = useRouter();
  const searchParams = useSearchParams();

  const onCenter = useCallback(() => {
    fitView({ duration: 300 });
  }, [fitView]);

  const [isMapperOpen, setIsMapperOpen] = useState(false);
  const [prevNodeContract, setPrevNodeContract] = useState<any>(null);
  const [nextNodeContract, setNextNodeContract] = useState<any>(null);
  /* ============================================================================
     BLOCK COMMENT: PROPERTIES SIDEBAR MINIMIZE STATE
     Reference: EPIC-PROPS-SIDEBAR-001 / STORY-PROPS-MINIMIZE-001
     Description:
       Starts minimized on initial load (no node/edge selected) so the design
       canvas extends to max width. Automatically expands when a node or edge
       is selected on the canvas, and minimizes completely when the user clicks
       the minimize button in PropertiesPanel.
     ============================================================================ */
  const [isPropertiesMinimized, setIsPropertiesMinimized] = useState(true);

  /* ==============================================================================
     BLOCK COMMENT: REFRESH WORKFLOW INVOCATION SPEC
     Reference: EPIC-WORKFLOW-ENDPOINT-001 / STORY-WF-INVOKE-UI
     Description:
       Fetches latest URL path, headers, entry input_contract, and sample payload
       for a saved workflow from backend /workflows/{id}/invocation-spec.
     ============================================================================== */
  const refreshInvocationSpec = useCallback(async (targetWorkflowId: string) => {
    if (!targetWorkflowId) return;
    try {
      const spec = await api.getWorkflowInvocationSpec(targetWorkflowId);
      if (spec) {
        setInvocationSpec(spec);
        if (spec.customer_id !== undefined && spec.customer_id !== null) {
          setCustomerId(spec.customer_id);
        }
      }
    } catch {
      // Non-fatal: WorkflowEndpointBar derives fallback spec from local canvas state
    }
  }, []);

  /* ==============================================================================
     BLOCK COMMENT: INITIALIZE AUTHENTICATED WORKFLOW BUILDER
     ============================================================================== */
  useEffect(() => {
    setIsMounted(true);
    api
      .getCurrentUser()
      .then((userData) => {
        setUserId(userData.id);
        setUserRole(userData.role || '');
        setUserEmail(userData.email || '');
        const isSys =
          userData.role === 'system_admin' || userData.role_type === 'system_admin';
        const urlCid = searchParams?.get('customer_id');
        if (urlCid) {
          setCustomerId(urlCid);
        } else if (!isSys && userData.customer_id !== undefined && userData.customer_id !== null) {
          setCustomerId(userData.customer_id);
        } else if (!isSys && userData.tenant !== undefined && userData.tenant !== null) {
          setCustomerId(userData.tenant);
        }

        if (isSys) {
          api
            .getCustomers()
            .then((custs) => {
              const safeCusts = Array.isArray(custs) ? custs : [];
              setCustomersList(safeCusts);
              if (!urlCid && safeCusts.length > 0) {
                const nonDefault =
                  safeCusts.find((c: any) => c.name?.toLowerCase() !== 'default customer') ||
                  safeCusts[0];
                setCustomerId((prev) => (prev !== null && prev !== undefined ? prev : nonDefault.id));
              }
            })
            .catch(() => {});
        }

        const perms = userData.permissions || [];
        const requiredPerm = getRequiredPermissionForPath('/workflow-builder') || 'workflow:view';
        const hasAccess = hasPermissionScope(perms, requiredPerm);

        if (!hasAccess) {
          const fallback = getDefaultRedirectForPermissions(perms, userData.role) || '/';
          window.location.href = fallback;
          return;
        }
      })
      .catch((err) => {
        console.error('Failed to fetch user in workflow builder:', err);
        api.logout();
        window.location.href = '/login';
      });

    // ── Demo mode: load pre-built flow from ?demo=<id> ──
    const demoId = searchParams?.get('demo');
    if (demoId) {
      const demo = getDemoFlowById(demoId);
      if (demo) {
        // STORY-OBS-CLEAR-001: Ensure demo flows start with undefined executionStatus on load
        setNodes(stripNodeExecutionState(demo.payload.nodes as any));
        setEdges(demo.payload.edges as any);
        setAgentId(demo.payload.id);
        setAgentName(demo.payload.name);
        setAgentDescription(demo.payload.description);
        setAgentCategory(demo.payload.category);
        setExecutionTrace([]);
        setIsRunLogOpen(false);
        setIsDemoMode(true);
        setStatus(`Demo loaded: ${demo.name}`);
        setTimeout(() => fitView({ duration: 500, padding: 0.15 }), 300);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync all existing nodes on the canvas if the list of available agents refreshes
  useEffect(() => {}, [availableAgentNames, setNodes, isMounted]);

  useEffect(() => {
    api
      .getNodesCategories()
      .then((data) => {
        const cats = Array.isArray(data) ? data : data.categories || [];
        if (cats.length > 0) {
          setAvailableCategories([...cats]);
        }
      })
      .catch(() => console.error('Failed to load categories'));
  }, []);

  const onNodesChangeWrapper = useCallback(
    (changes: any) => {
      onNodesChange(changes);
      const hasModifyingChange = changes.some(
        (c: any) => c.type === 'position' || c.type === 'remove' || c.type === 'add',
      );
      if (hasModifyingChange) {
        setIsDirty(true);
      }
    },
    [onNodesChange],
  );

  const onEdgesChangeWrapper = useCallback(
    (changes: any) => {
      onEdgesChange(changes);
      const hasModifyingChange = changes.some((c: any) => c.type === 'remove' || c.type === 'add');
      if (hasModifyingChange) {
        setIsDirty(true);
      }
    },
    [onEdgesChange],
  );

  const onDeleteNode = useCallback(
    (nodeId: string) => {
      const targetNode = nodes.find((n) => n.id === nodeId);
      const data = targetNode?.data as any;
      if (data?.is_protected === true || data?.name === 'base_node') {
        setStatus('Protected base nodes cannot be deleted.');
        return;
      }
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
      setSelectedNode(null);
      setIsDirty(true);
      setStatus('Node deleted.');
    },
    [nodes, setNodes, setEdges],
  );

  /** Validates connections to prevent cycles and enforce port logic */
  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) => {
        if (params.source === params.target) {
          setStatus('Self-connections are not allowed to prevent loops.');
          return eds;
        }

        const currentNodes = getNodes();
        const source = currentNodes.find((node) => node.id === params.source);
        const target = currentNodes.find((node) => node.id === params.target);
        const isTargetTrigger =
          (target?.data as any)?.properties?.node_type === 'trigger' ||
          (target?.data as any)?.nodeType === 'trigger' ||
          ((target?.data as any)?.category || (target?.data as any)?.group) === 'Trigger';

        const isCondition = (source?.data?.category || source?.data?.group) === 'Condition';

        if (
          (target?.data?.category || target?.data?.group) === 'Start' ||
          isTargetTrigger ||
          (source?.data?.category || source?.data?.group) === 'End'
        ) {
          setStatus(
            'Entry points (Start/Trigger) cannot have incoming edges and End nodes cannot have outgoing edges.',
          );
          return eds;
        }

        // Enforce output connection limits
        const existingSourceEdges = eds.filter((e) => e.source === params.source);

        if (isCondition) {
          // Ensure success/failure branches are unique
          const alreadyConnectedBranch = existingSourceEdges.find(
            (e) => e.sourceHandle === params.sourceHandle,
          );
          if (alreadyConnectedBranch) {
            setStatus(
              `The '${params.sourceHandle}' branch of this Condition is already connected.`,
            );
            return eds;
          }
        }

        setIsDirty(true);
        let initialCondition = params.sourceHandle || 'success';
        if (initialCondition === 'source-right' || initialCondition === 'source-bottom') {
          initialCondition = 'default';
        }
        const edgeParams = {
          ...params,
          ...defaultEdgeOptions,
          condition: initialCondition,
          data: {
            condition: initialCondition,
          },
        };
        return addEdge(edgeParams, eds);
      }),
    [getNodes, setEdges],
  );

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node<WorkflowNodeData>) => {
    setSelectedNode(node);
    setSelectedEdge(null);
    setIsPropertiesMinimized(false);
  }, []);

  const onEdgeClick = useCallback((edge: Edge) => {
    setSelectedEdge(edge);
    setSelectedNode(null);
    setIsPropertiesMinimized(false);
  }, []);

  // Fetch node properties automatically whenever a node is selected
  useEffect(() => {
    if (!selectedNode || !agentId) return;

    const fetchNodeData = async () => {
      try {
        const response = await api.getAgentNodeProperties(agentId, selectedNode.id);
        if (!response) return;

        // Handle cases where response might be the property bag directly or wrapped in an object
        const fetchedProperties = response.properties || response;
        const fetchedInContract = response.input_contract || response.inputContract;
        const fetchedOutContract = response.output_contract || response.outputContract;
        const fetchedSystemProps = response.system_level_properties || response.system_properties;

        setNodes((nds) =>
          nds.map((n: Node<WorkflowNodeData>) => {
            if (n.id === selectedNode.id) {
              const updatedNode = {
                ...n,
                data: {
                  ...n.data,
                  properties: { ...(n.data.properties || {}), ...fetchedProperties },
                  ...(fetchedSystemProps && Object.keys(fetchedSystemProps).length > 0
                    ? { system_properties: fetchedSystemProps }
                    : {}),
                  ...(fetchedInContract && Object.keys(fetchedInContract).length > 0
                    ? { input_contract: fetchedInContract }
                    : {}),
                  ...(fetchedOutContract && Object.keys(fetchedOutContract).length > 0
                    ? { output_contract: fetchedOutContract }
                    : {}),
                  property_schema:
                    response.property_schema ||
                    response.propertySchema ||
                    n.data.property_schema ||
                    [],
                  propertySchema:
                    response.property_schema ||
                    response.propertySchema ||
                    n.data.propertySchema ||
                    [],
                },
              };
              // Sync the selectedNode state with the newly fetched data
              setSelectedNode(updatedNode);
              return updatedNode;
            }
            return n;
          }),
        );
      } catch (err) {
        console.error('Failed to sync node properties:', err);
      }
    };

    fetchNodeData();

    // Fetch neighbor contracts for mapping
    if (selectedNode) {
      const incomingEdge = edges.find((e) => e.target === selectedNode.id);
      const isTransform =
        selectedNode.data?.name === 'transform_node' ||
        String(selectedNode.data?.node_type || '').toUpperCase() === 'TRANSFORM';

      if (isTransform) {
        const outgoingEdge = edges.find((e) => e.source === selectedNode.id);
        if (incomingEdge) {
          api
            .getAgentNodeProperties(agentId, incomingEdge.source)
            .then((res) => setPrevNodeContract(res?.output_contract || {}));
        }
        if (outgoingEdge) {
          api
            .getAgentNodeProperties(agentId, outgoingEdge.target)
            .then((res) => setNextNodeContract(res?.input_contract || {}));
        }
      } else if (incomingEdge) {
        // Direct mapping: source is the incoming node's output, target is selected node's input
        api
          .getAgentNodeProperties(agentId, incomingEdge.source)
          .then((res) => setPrevNodeContract(res?.output_contract || {}));
        api
          .getAgentNodeProperties(agentId, selectedNode.id)
          .then((res) => setNextNodeContract(res?.input_contract || {}));
      }
    }
  }, [selectedNode?.id, agentId, setNodes, edges]);

  const onPaneClick = useCallback(() => setSelectedNode(null), []);
  // Clear selections for both nodes and edges when clicking on the pane
  const onPaneClickWrapper = useCallback(() => {
    setSelectedNode(null);
    setSelectedEdge(null);
  }, []);

  /** React Flow DND: Allow the drop by preventing default browser behavior */
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDragStart = (event: React.DragEvent, agent: any) => {
    event.dataTransfer.setData('application/reactflow-agent', JSON.stringify(agent));
    event.dataTransfer.effectAllowed = 'move';
  };

  const onDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';

      const agentDataStr = event.dataTransfer.getData('application/reactflow-agent');
      if (!agentDataStr) {
        setStatus('No agent data found in drop.');
        return;
      }

      try {
        const agentData = JSON.parse(agentDataStr);
        const position = screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });

        // Better centering (adjust based on your CustomNode size)
        const nodePosition = { x: position.x - 80, y: position.y - 40 };

        const resolveDroppedNode = async () => {
          if (agentData.tool_id) {
            const toolDetail = await api.getStudioV2Tool(String(agentData.tool_id));
            const baseAgent = toolDetail.base_node_name
              ? await normalizeAgent(toolDetail.base_node_name).catch(() => null)
              : null;
            return {
              ...(baseAgent || {}),
              id: `v2tool_${toolDetail.id}`,
              name: toolDetail.slug,
              label: toolDetail.name,
              description: toolDetail.description || baseAgent?.description || '',
              node_type: 'TOOL',
              is_configured_tool: true,
              tool_id: toolDetail.id,
              parent_resource_id: toolDetail.parent_resource_id,
              base_node_name: toolDetail.base_node_name || baseAgent?.name,
              pinned_version_number: toolDetail.active_version_number,
              version: String(toolDetail.active_version_number),
              hitl_policy: toolDetail.hitl_policy,
              risk_level: toolDetail.risk_level,
              category: toolDetail.category_id || baseAgent?.category || 'tools',
              icon: 'Wrench',
              input_contract:
                toolDetail.active_version?.exposed_input_schema || baseAgent?.input_contract,
              output_contract:
                toolDetail.active_version?.output_schema || baseAgent?.output_contract,
              user_properties: baseAgent?.user_properties || {},
              system_properties: baseAgent?.system_properties || {},
            };
          }

          if (agentData.resource_id) {
            const resDetail = await api.getStudioResource(String(agentData.resource_id));
            const baseAgent = resDetail.base_node_name
              ? await normalizeAgent(resDetail.base_node_name).catch(() => null)
              : null;
            return {
              ...(baseAgent || {}),
              id: `res_${resDetail.id}`,
              name: resDetail.slug,
              label: resDetail.name,
              description: resDetail.description || baseAgent?.description || '',
              node_type: 'TOOL',
              is_configured_tool: true,
              resource_id: resDetail.id,
              node_config_id: resDetail.id,
              base_node_name: resDetail.base_node_name,
              resource_mode: resDetail.resource_mode,
              category: resDetail.category_id || baseAgent?.category || 'tools',
              icon: 'Plug',
              input_contract: resDetail.manifest_input_contract || baseAgent?.input_contract,
              output_contract: resDetail.manifest_output_contract || baseAgent?.output_contract,
              user_properties: baseAgent?.user_properties || {},
              system_properties: baseAgent?.system_properties || {},
            };
          }

          return normalizeAgent(agentData.name);
        };

        resolveDroppedNode()
          .then((fullAgent: any) => {
            const newNode: Node<WorkflowNodeData> = {
              id: `${String(fullAgent.name || 'node').replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`,
              type: 'custom',
              position: nodePosition,
              data: {
                ...fullAgent,
                user_properties: fullAgent.user_properties || {},
                system_properties: fullAgent.system_properties || {},
                // STORY-OBS-CLEAR-001: Newly dropped nodes start unexecuted (undefined)
                executionStatus: undefined,
                variant: fullAgent.category?.toString().toLowerCase(),
                subIcon: fullAgent.icon,
                model: ((fullAgent as any).properties?.model as string) || '',
              },
            };

            setNodes((nds) => nds.concat(newNode));
            setIsDirty(true);
            setStatus(`Added ${fullAgent.label || fullAgent.name}`);
          })
          .catch((err) => {
            console.error('resolveDroppedNode failed:', err);
            setStatus(`Failed to load node details: ${err.message}`);
          });
      } catch (err) {
        console.error('Drop parsing error:', err);
        setStatus('Invalid drag data');
      }
    },
    [setNodes, screenToFlowPosition, setStatus],
  );

  /** React Flow equivalent of 'ondragstop' for nodes already on the canvas */
  const onNodeDragStop = useCallback((event: any, node: Node<WorkflowNodeData>) => {
    setStatus(
      `Moved ${node.data?.name || node.id} to [${Math.round(node.position.x)}, ${Math.round(node.position.y)}]`,
    );
  }, []);

  /** Updates node data when edited in the PropertiesPanel */
  const onUpdateNode = useCallback(
    (nodeId: string, newData: any) => {
      setNodes((nds) =>
        nds.map((node) => (node.id === nodeId ? { ...node, data: newData } : node)),
      );
      setSelectedNode((node) => (node?.id === nodeId ? { ...node, data: newData } : node));
      setIsDirty(true);
    },
    [setNodes],
  );

  /** Explicitly saves instance properties to the backend */
  const onSaveInstanceProperties = useCallback(
    async (nodeId: string, properties: NodeProperties) => {
      if (!agentId) {
        setStatus('Save the workflow first before saving node properties.');
        return;
      }
      try {
        await api.updateAgentNodeProperties(agentId, nodeId, properties);
        await refreshInvocationSpec(agentId);
        setStatus('Node instance properties saved.');
      } catch (error) {
        setStatus('Unable to save node instance properties.');
        throw error;
      }
    },
    [agentId, refreshInvocationSpec],
  );

  const validateAgent = useCallback(() => {
    const unconnectedTriggers = nodes.filter(
      (n) =>
        String(n.data?.node_type || '').toUpperCase() === 'TRIGGER' &&
        !edges.some((e) => e.source === n.id),
    );
    if (unconnectedTriggers.length > 0) {
      const labels = unconnectedTriggers
        .map((n) => `"${n.data?.label || n.data?.name || n.id}"`)
        .join(', ');
      return `Unconnected trigger node(s): ${labels}. Connect each trigger to a downstream node before saving.`;
    }

    const { error } = buildExecutionSequence(nodes, edges);
    return error;
  }, [edges, nodes]);

  const onValidate = useCallback(() => {
    const validationError = validateAgent();
    if (validationError) {
      setStatus(validationError);
      showSnackbar(validationError, 'error');
      return false;
    }
    setStatus('Agent is valid.');
    showSnackbar('Workflow is valid.', 'success');
    return true;
  }, [validateAgent, showSnackbar]);

  /** Saves the current graph to the backend API */
  const onSave = useCallback(async () => {
    const validationError = validateAgent();
    if (validationError) {
      setStatus(validationError);
      showSnackbar(validationError, 'error');
      return;
    }

    let currentId = agentId;
    let currentName = agentName;
    let currentDescription = '';

    // If it's a new agent, prompt for details or autogenerate
    if (!currentId) {
      const promptedName = window.prompt(
        'Enter a name for this new agent (leave blank for autogenerated name):',
        agentName === 'Email Channel' ? '' : agentName,
      );

      if (promptedName === null) return; // Cancelled

      if (promptedName.trim()) {
        currentName = promptedName.trim();
        const promptedDesc = window.prompt('Enter agent description:', '');
        if (promptedDesc !== null) currentDescription = promptedDesc.trim();
      } else {
        // Autogenerate name: trigger_type + random number
        const triggerNode = nodes.find(
          (n) => String(n.data?.node_type || '').toUpperCase() === 'TRIGGER',
        );
        const triggerType = triggerNode?.data?.name || 'agent';
        currentName = `${triggerType}_${Math.floor(Math.random() * 10000)}`;
        currentDescription = `Autogenerated workflow starting with ${triggerType}`;
      }

      currentId =
        currentName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '') || `workflow_${Date.now()}`;

      setAgentId(currentId);
      setAgentName(currentName);
      setWorkflowOwnerId(userId);
    }

    try {
      // STORY-OBS-CLEAR-001: Strip transient run status/output before persisting workflow
      const cleanNodes = stripNodeExecutionState(nodes);
      const savedAgent = await api.saveAgent({
        id: currentId,
        name: currentName,
        description: currentDescription,
        nodes: cleanNodes as any,
        edges,
        user_id: userId,
        category: agentCategory,
        is_enabled: isAgentEnabled,
        asset_type: assetType,
        customer_id: customerId !== null && customerId !== undefined ? String(customerId) : undefined,
      });

      const resolvedId = savedAgent.id || currentId;
      setAgentId(resolvedId);
      setAgentVersion(savedAgent.version);
      if (savedAgent.customer_id !== undefined && savedAgent.customer_id !== null) {
        setCustomerId(savedAgent.customer_id);
      }
      if (savedAgent.invocation_spec) {
        setInvocationSpec(savedAgent.invocation_spec);
      } else {
        await refreshInvocationSpec(resolvedId);
      }
      const okMsg = `Saved ${savedAgent.name || currentName} v${savedAgent.version ?? 1}.`;
      setStatus(okMsg);
      showSnackbar(okMsg, 'success');
      setIsDirty(false);
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.detail ||
        err?.message ||
        'Unable to save workflow.';
      const errMsg = `Save failed: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`;
      setStatus(errMsg);
      showSnackbar(errMsg, 'error');
    }
  }, [
    edges,
    nodes,
    validateAgent,
    agentId,
    agentName,
    agentCategory,
    isAgentEnabled,
    userId,
    customerId,
    refreshInvocationSpec,
    showSnackbar,
  ]);

  const onSaveAs = useCallback(async () => {
    const nextName = window.prompt('Save agent as', agentName);
    if (!nextName?.trim()) return;

    const nextId =
      nextName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || `workflow_${Date.now()}`;

    const validationError = validateAgent();
    if (validationError) {
      setStatus(validationError);
      showSnackbar(validationError, 'error');
      return;
    }

    try {
      // STORY-OBS-CLEAR-001: Strip transient run status/output before saving copy
      const cleanNodes = stripNodeExecutionState(nodes);
      const savedAgent = await api.saveAgent({
        id: nextId,
        name: nextName.trim(),
        description: 'description',
        nodes: cleanNodes as any,
        edges,
        user_id: userId,
        category: agentCategory,
        is_enabled: isAgentEnabled,
        asset_type: assetType,
        customer_id: customerId !== null && customerId !== undefined ? String(customerId) : undefined,
      });

      const resolvedId = savedAgent.id || nextId;
      setAgentId(resolvedId);
      setAgentName(savedAgent.name || nextName.trim());
      setAgentVersion(savedAgent.version ?? 1);
      setWorkflowOwnerId(userId);
      if (savedAgent.customer_id !== undefined && savedAgent.customer_id !== null) {
        setCustomerId(savedAgent.customer_id);
      }
      if (savedAgent.invocation_spec) {
        setInvocationSpec(savedAgent.invocation_spec);
      } else {
        await refreshInvocationSpec(resolvedId);
      }
      setIsDirty(false);
      // Sync URL to the newly saved workflow so reloads and searchParams effects load it instead of the source.
      const nextParams = new URLSearchParams(searchParams?.toString() || '');
      nextParams.set('workflowId', resolvedId);
      nextParams.delete('mode');
      nextParams.delete('type');
      router.replace(`/workflow-builder?${nextParams.toString()}`);
      const okMsg = `Saved new agent ${savedAgent.name || nextName.trim()} v${savedAgent.version ?? 1}.`;
      setStatus(okMsg);
      showSnackbar(okMsg, 'success');
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.detail ||
        err?.message ||
        'Unable to save agent as new agent.';
      const errMsg = `Save failed: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`;
      setStatus(errMsg);
      showSnackbar(errMsg, 'error');
    }
  }, [
    edges,
    nodes,
    validateAgent,
    agentName,
    agentCategory,
    isAgentEnabled,
    userId,
    customerId,
    refreshInvocationSpec,
    router,
    searchParams,
    showSnackbar,
  ]);

  const onGet = useCallback(async () => {
    try {
      const data = await api.getSavedAgents();
      const workflows = Array.isArray(data) ? data : (data as any)?.workflows || [];
      const latestWorkflow =
        workflows.find((workflow: { id: string }) => workflow.id === agentId) || workflows[0];

      if (!latestWorkflow) {
        setStatus('No saved agents found.');
        return;
      }

      const resolvedId = latestWorkflow.id || agentId;
      setNodes(getWorkflowNodes(latestWorkflow));
      setEdges(latestWorkflow.edges || []);
      setAgentId(resolvedId);
      setAgentName(latestWorkflow.name || latestWorkflow.id || agentName);
      setAgentCategory(latestWorkflow.category || 'default');
      setIsAgentEnabled(latestWorkflow.is_enabled ?? true);
      setWorkflowOwnerId(latestWorkflow.user_id || null);
      if (latestWorkflow.customer_id !== undefined && latestWorkflow.customer_id !== null) {
        setCustomerId(latestWorkflow.customer_id);
      }
      setAgentVersion(latestWorkflow.version);
      setSelectedNode(null);
      setExecutionTrace([]);
      setIsRunLogOpen(false);
      setIsDirty(false);
      await refreshInvocationSpec(resolvedId);
      setStatus(`Loaded ${workflows.length} latest agent${workflows.length === 1 ? '' : 's'}.`);
    } catch {
      setStatus('Unable to get agents or update scheduler agent schema.');
    }
  }, [
    setEdges,
    setNodes,
    agentId,
    agentName,
    availableAgentNames,
    setIsAgentEnabled,
    refreshInvocationSpec,
  ]);

  const onExport = useCallback(async () => {
    const filename = `${(agentName || agentId || 'workflow')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')}_backup.json`;

    if (agentId) {
      try {
        const serverExport = await api.exportWorkflow(agentId);
        if (serverExport && serverExport.workflows) {
          const blob = new Blob([JSON.stringify(serverExport, null, 2)], {
            type: 'application/json',
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          setStatus(`Exported workflow backup: ${filename}`);
          return;
        }
      } catch (err) {
        console.warn('Backend export failed, falling back to local canvas state', err);
      }
    }

    const localBundle = {
      version: '1.0',
      export_type: 'workflow_backup',
      exported_at: new Date().toISOString(),
      count: 1,
      workflows: [
        {
          name: agentName || 'Unnamed Workflow',
          description: description || '',
          category: agentCategory || 'default',
          entry_point: 'input_guard',
          is_enabled: isAgentEnabled,
          nodes: stripNodeExecutionState(nodes),
          edges: edges,
          properties: {},
        },
      ],
    };

    const blob = new Blob([JSON.stringify(localBundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatus(`Exported canvas workflow backup: ${filename}`);
  }, [agentId, agentName, description, agentCategory, isAgentEnabled, nodes, edges]);

  const loadAgent = useCallback(
    async (id: string) => {
      try {
        setStatus(`Loading ${id}...`);
        const data = await api.getAgentById(id);

        if (!data) {
          setStatus(`Agent ${id} not found.`);
          return;
        }

        const resolvedId = data.id || id;
        setNodes(getWorkflowNodes(data));
        setEdges(data.edges || []);
        setAgentId(resolvedId);
        setAgentName(data.name || data.id || id);
        setAssetType(data.asset_type === 'agent' ? 'agent' : 'workflow');
        setAgentCategory(data.category || 'default');
        setIsAgentEnabled(data.is_enabled ?? true);
        setWorkflowOwnerId(data.user_id || null);
        if (data.customer_id !== undefined && data.customer_id !== null) {
          setCustomerId(data.customer_id);
        }
        setAgentVersion(data.version);
        setSelectedNode(null);
        setExecutionTrace([]);
        setIsRunLogOpen(false);
        setIsDirty(false);
        setAgentDescription(data.description);
        await refreshInvocationSpec(resolvedId);
        setStatus(`Loaded ${data.name || id}.`);
        onCenter()
      } catch (e) {
        setStatus(`Unable to load agent ${id}.`);
      }
    },
    [setEdges, setNodes, availableAgentNames, refreshInvocationSpec],
  );

  // STORY-AGENT-001: Deep-link hydration from Studio (?workflowId=:id or ?mode=new&type=agent|workflow)
  useEffect(() => {
    const wfIdParam = searchParams?.get('workflowId');
    const modeParam = searchParams?.get('mode');
    const typeParam = searchParams?.get('type');
    if (wfIdParam) {
      loadAgent(wfIdParam);
    } else if (modeParam === 'new') {
      const nextType = typeParam === 'agent' ? 'agent' : 'workflow';
      setAssetType(nextType);
      setNodes([]);
      setEdges([]);
      setAgentId('');
      setInvocationSpec(null);
      setAgentName(nextType === 'agent' ? 'Untitled Agent' : 'Untitled Workflow');
      setAgentDescription('');
      setAgentVersion(null);
      setExecutionTrace([]);
      setIsRunLogOpen(false);
      setIsDirty(false);
      setStatus(nextType === 'agent' ? 'New Agent canvas ready.' : 'New Workflow canvas ready.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleNewAgent = useCallback(() => {
    if (nodes.length > 0 && !window.confirm('Clear current board and start a new agent?')) {
      return;
    }
    setNodes([]);
    setEdges([]);
    setAgentId('');
    setInvocationSpec(null);
    setAgentName('New Agent');
    setAgentCategory('default');
    setIsAgentEnabled(true);
    setWorkflowOwnerId(userId);
    setAgentVersion(null);
    setSelectedNode(null);
    setExecutionTrace([]);
    setIsRunLogOpen(false);
    setIsDirty(false);
    setStatus('Started new agent.');
  }, [nodes.length, setNodes, setEdges, userId]);

  const onDelete = useCallback(async () => {
    if (!agentId) return;

    const confirmDelete = window.confirm(
      'Are you sure you want to delete this workflow? This action is permanent and all associated data will be lost.',
    );

    if (!confirmDelete) return;

    try {
      const success = await api.deleteWorkflow(agentId);
      if (success) {
        setStatus('Workflow deleted successfully.');
        handleNewAgent();
      } else {
        setStatus('Failed to delete workflow.');
      }
    } catch (err: any) {
      setStatus(`Error deleting workflow: ${err.message}`);
    }
  }, [agentId, handleNewAgent, setStatus]);

  const setNodeExecutionStatus = useCallback(
    (nodeId: string, executionStatus: ExecutionStatus, output?: any) => {
      setNodes((currentNodes) =>
        currentNodes.map((node) =>
          node.id === nodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  executionStatus,
                  output: executionStatus === 'error' ? undefined : output?.output || output,
                  error:
                    executionStatus === 'error'
                      ? typeof output === 'string'
                        ? output
                        : output?.message || 'Execution failed'
                      : undefined,
                },
              }
            : node,
        ),
      );
    },
    [setNodes],
  );

  // STORY-OBS-CLEAR-001: True when any node has an active/completed run state or Run Log steps exist
  const hasRunStatus = useMemo(
    () =>
      executionTrace.length > 0 ||
      nodes.some(
        (node) =>
          Boolean(node.data?.executionStatus && node.data.executionStatus !== 'idle') ||
          Boolean((node.data as any)?.output) ||
          Boolean((node.data as any)?.error),
      ),
    [executionTrace.length, nodes],
  );

  // STORY-OBS-CLEAR-001: Resets all node execution badges/outputs/errors and clears the Run Log
  const onClearRunStatus = useCallback(() => {
    setNodes((currentNodes) => stripNodeExecutionState(currentNodes));
    setSelectedNode((currentSelected) =>
      currentSelected ? (stripNodeExecutionState([currentSelected])[0] ?? null) : null,
    );
    setExecutionTrace([]);
    setIsRunLogOpen(false);
    setStatus('Cleared run status.');
  }, [setNodes]);

  /**
   * The main execution loop. Traverses the graph node by node,
   * calling runAgentNode for each and updating the execution trace.
   */
  const onExecute = useCallback(async () => {
    // Look for Trigger nodes first, then fallback to Start node
    const startNode = nodes.find(
      (n) => String(n.data?.node_type || '').toUpperCase() === 'TRIGGER',
    );

    if (!startNode) {
      setStatus('Agent must have a Trigger or Start node.');
      return;
    }

    setIsExecuting(true);
    setExecutionTrace([]);
    setIsRunLogOpen(true);
    setStatus(`Executing agent...`);
    setNodes((currentNodes) => stripNodeExecutionState(currentNodes));

    let payload: Record<string, unknown> = {
      agentId,
      agentName,
      runId: `run_${Date.now()}`,
      startedBy: 'manual',
    };

    let currentNode: Node<WorkflowNodeData> | undefined = startNode;
    const visited = new Set<string>();
    let stepCount = 0;

    while (currentNode) {
      const activeNode: Node<WorkflowNodeData> = currentNode;

      if (
        visited.has(activeNode.id) &&
        (activeNode.data?.category || activeNode.data?.group) !== 'Condition'
      ) {
        setStatus('Infinite loop detected.');
        break;
      }
      visited.add(activeNode.id);

      const startedAtMs = Date.now();
      const startedAt = new Date(startedAtMs).toISOString();
      const nodeName = String(activeNode.data?.label || activeNode.data?.name || activeNode.id);
      const category = String(activeNode.data?.category || activeNode.data?.group || 'Agent');
      const nodeIcon = activeNode.data?.icon;
      const nodeColor = resolveThemeColor(
        activeNode.data?.category_color as string | undefined,
        activeNode.data?.color as string | undefined,
        getCategory(category)?.color,
        '#3b82f6',
      );

      setNodeExecutionStatus(activeNode.id, 'running');

      try {
        const output = await runAgentNode(activeNode, payload);
        const finishedAtMs = Date.now();
        // STORY-OBS-CLEAR-001: Mark non-condition nodes returning failure/error outcome as error
        const isNodeFailure =
          category !== 'Condition' &&
          ((output as any)?.status === 'failure' ||
            (output as any)?.status === 'error' ||
            (output as any)?.outcome === 'failure');
        const failureMessage = isNodeFailure
          ? String((output as any)?.error || (output as any)?.message || 'Execution failed')
          : undefined;
        const traceStep: WorkflowTraceStep = {
          id: `${activeNode.id}-${startedAtMs}`,
          nodeId: activeNode.id,
          nodeName,
          group: category,
          icon: nodeIcon,
          color: nodeColor,
          status: isNodeFailure ? 'error' : 'success',
          startedAt,
          finishedAt: new Date(finishedAtMs).toISOString(),
          durationMs: finishedAtMs - startedAtMs,
          input: maskSecrets(payload) as Record<string, unknown>,
          output: isNodeFailure ? undefined : (maskSecrets(output) as Record<string, unknown>),
          error: failureMessage,
        };

        setExecutionTrace((trace) => [...trace, traceStep]);
        setNodeExecutionStatus(
          activeNode.id,
          isNodeFailure ? 'error' : 'success',
          isNodeFailure ? failureMessage : output,
        );
        stepCount++;
        payload = output;

        if (category === 'End') break;

        // Branching logic: traverse based on output status and expressions
        const outgoingEdges = edges.filter((e) => e.source === activeNode.id);
        let matchedEdge = undefined;

        if (output && output.status === 'failure') {
          // Failure path check:
          // Look for any edge that is failure-specific
          matchedEdge = outgoingEdges.find((e) => {
            const cond = (
              e.data?.condition ||
              (e as any).condition ||
              e.sourceHandle ||
              ''
            ).toLowerCase();
            return cond === 'failure' || cond === 'has_violations';
          });
          // If no failure path is defined, the execution stops gracefully.
        } else {
          // Success / Custom Path check:
          // 1. First, check expression edges
          for (const edge of outgoingEdges) {
            const expr = edge.data?.expression || (edge as any).expression;
            if (expr) {
              try {
                // Safely evaluate simple JS expression with 'output' context
                const keys = Object.keys(output || {});
                const vals = Object.values(output || {});
                const evalFn = new Function(
                  'output',
                  ...keys,
                  `try { return !!(${expr}); } catch(e) { return false; }`,
                );
                if (evalFn(output, ...vals)) {
                  matchedEdge = edge;
                  break;
                }
              } catch (e) {
                console.error('Failed to evaluate expression during simulation:', expr, e);
              }
            }
          }

          // 2. If no expression matched, check custom conditions and success conditions
          if (!matchedEdge) {
            const conditionResult = (output as any)?.condition_result || 'success';
            matchedEdge = outgoingEdges.find((e) => {
              let cond = (
                e.data?.condition ||
                (e as any).condition ||
                e.sourceHandle ||
                ''
              ).toLowerCase();
              if (cond === 'source-right' || cond === 'source-bottom') {
                cond = 'success';
              }
              return cond === String(conditionResult).toLowerCase();
            });
          }

          // 3. Fallback to unconditional success edges (empty condition or success)
          if (!matchedEdge) {
            matchedEdge = outgoingEdges.find((e) => {
              let cond = (
                e.data?.condition ||
                (e as any).condition ||
                e.sourceHandle ||
                ''
              ).toLowerCase();
              if (cond === 'source-right' || cond === 'source-bottom') {
                cond = 'success';
              }
              return cond === 'success' || cond === '' || cond === 'default';
            });
          }

          // 4. Fallback to the first outgoing edge if still no match
          if (!matchedEdge && outgoingEdges.length > 0) {
            matchedEdge = outgoingEdges[0];
          }
        }

        currentNode = matchedEdge ? nodes.find((n) => n.id === matchedEdge.target) : undefined;
      } catch (nodeError) {
        const finishedAtMs = Date.now();
        const traceStep: WorkflowTraceStep = {
          id: `${activeNode.id}-${startedAtMs}`,
          nodeId: activeNode.id,
          nodeName,
          group: category,
          icon: nodeIcon,
          color: nodeColor,
          status: 'error',
          startedAt,
          finishedAt: new Date(finishedAtMs).toISOString(),
          durationMs: finishedAtMs - startedAtMs,
          input: maskSecrets(payload) as Record<string, unknown>,
          error: nodeError instanceof Error ? nodeError.message : 'Unknown execution error',
        };

        setExecutionTrace((trace) => [...trace, traceStep]);
        setNodeExecutionStatus(activeNode.id, 'error', traceStep.error);
        setStatus(`Execution stopped at ${nodeName}: ${traceStep.error}`);
        setIsExecuting(false);
        return;
      }
    }

    setIsExecuting(false);
    setStatus(`Execution completed. Captured ${stepCount} trace steps.`);
  }, [edges, nodes, setNodeExecutionStatus, setNodes, agentId, agentName]);

  if (!isMounted) {
    return null;
  }

  return (
    <main
      id="main-content"
      className="flex h-[calc(100vh-64px)] flex-col bg-background text-foreground overflow-hidden"
    >
      <WorkflowHeader
        agentId={agentId}
        agentDescription={description}
        agentName={agentName}
        assetType={assetType}
        agentVersion={agentVersion}
        isAgentEnabled={isAgentEnabled}
        isDirty={isDirty}
        isEditingName={isEditingName}
        isExecuting={isExecuting}
        status={status}
        isSystemAdmin={userRole === 'system_admin'}
        customersList={customersList}
        customerId={customerId}
        onCustomerIdChange={(cid) => setCustomerId(cid)}
        canDelete={Boolean(
          agentId &&
          (userRole === 'admin' || userRole === 'system_admin' || userId === workflowOwnerId),
        )}
        onAgentNameChange={setAgentName}
        onAgentEnabledChange={setIsAgentEnabled}
        onEditingNameChange={setIsEditingName}
        onDirtyChange={setIsDirty}
        onDelete={onDelete}
        onValidate={onValidate}
        onSave={onSave}
        onSaveAs={onSaveAs}
        onGet={onGet}
        onExecute={onExecute}
        onCenter={onCenter}
        onNewAgent={handleNewAgent}
        onExport={onExport}
        hasRunStatus={hasRunStatus}
        onClearRunStatus={onClearRunStatus}
      />

      {/* ==========================================================================
          BLOCK COMMENT: SAVED WORKFLOW ENDPOINT & PAYLOAD SPEC BAR
          Reference: EPIC-WORKFLOW-ENDPOINT-001 / STORY-WF-INVOKE-UI
          Displays /run/workflows/{customer_id}/{workflow_id}, headers, entry
          input_contract, sample JSON payload, and cURL snippet once workflow saved.
          ========================================================================== */}
      <WorkflowEndpointBar
        agentId={agentId}
        customerId={customerId}
        isAgentEnabled={isAgentEnabled}
        nodes={nodes}
        edges={edges}
        invocationSpec={invocationSpec}
      />

      {/* Demo mode banner */}
      {isDemoMode && (
        <div
          role="status"
          className="flex items-center gap-3 px-4 py-2 bg-warning-container border-b border-warning/25 text-on-warning-container text-xs font-medium"
        >
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-warning animate-pulse" />
            Demo Mode — inspect every node, customize properties, then click Save to make it yours.
          </span>
          <button
            type="button"
            onClick={() => setIsDemoMode(false)}
            aria-label="Dismiss demo mode banner"
            className="ml-auto p-1 rounded hover:bg-warning/15 text-on-warning-container transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <AgentSidebar
          onSelectAgent={loadAgent}
          onNewAgent={handleNewAgent}
          onAllAgentsLoaded={setAvailableAgentNames}
        />

        <WorkflowCanvas
          nodes={nodes}
          edges={edges}
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          executionTrace={executionTrace}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onNodesChange={onNodesChangeWrapper}
          onEdgesChange={onEdgesChangeWrapper}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onPaneClick={onPaneClickWrapper}
          onNodeDragStop={onNodeDragStop}
          onOpenMapper={() => setIsMapperOpen(true)}
          onClearTrace={onClearRunStatus}
          isRunLogOpen={isRunLogOpen}
          isExecuting={isExecuting}
          onCloseRunLog={() => setIsRunLogOpen(false)}
          showReopenProperties={isPropertiesMinimized && Boolean(selectedNode || selectedEdge)}
          onOpenProperties={() => setIsPropertiesMinimized(false)}
        />

        <PropertiesPanel
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          isMinimized={isPropertiesMinimized}
          onToggleMinimize={() => setIsPropertiesMinimized((prev) => !prev)}
          onClose={() => {
            setIsPropertiesMinimized(true);
            setSelectedNode(null);
            setSelectedEdge(null);
          }}
          onUpdateNode={onUpdateNode}
          onUpdateEdge={(edgeId, newEdge) => {
            setEdges((eds) =>
              eds.map((e) =>
                e.id === edgeId
                  ? {
                      ...e,
                      ...newEdge,
                      data: {
                        ...(e.data || {}),
                        ...newEdge,
                      },
                    }
                  : e,
              ),
            );
            setSelectedEdge((e) =>
              e && e.id === edgeId
                ? {
                    ...e,
                    ...newEdge,
                    data: {
                      ...(e.data || {}),
                      ...newEdge,
                    },
                  }
                : e,
            );
            setIsDirty(true);
          }}
          onSaveInstanceProperties={onSaveInstanceProperties}
          onSave={onSave}
          workflowId={agentId}
          onDeleteNode={onDeleteNode}
          onOpenMapper={() => setIsMapperOpen(true)}
          hasPredecessor={selectedNode ? edges.some((e) => e.target === selectedNode.id) : false}
          userRole={userRole}
          sourceContract={prevNodeContract}
          upstreamAncestors={
            selectedNode ? collectUpstreamAncestors(selectedNode.id, nodes, edges) : []
          }
          sourceNodeName={
            selectedNode
              ? (() => {
                  const inc = edges.find((e) => e.target === selectedNode.id);
                  const srcNode = inc ? nodes.find((n) => n.id === inc.source) : undefined;
                  return String(srcNode?.data?.label || srcNode?.data?.name || 'Upstream Node');
                })()
              : undefined
          }
          workflowVariables={(() => {
            const vars: string[] = [];
            nodes.forEach((n) => {
              const outC = (n.data as any)?.output_contract || (n.data as any)?.outputContract;
              const rules = Array.isArray(outC?.rules) ? outC.rules : [];
              rules.forEach((r: any) => {
                if (r && (r.stateable || r.state_required) && r.field_name) {
                  if (!vars.includes(r.field_name)) vars.push(r.field_name);
                }
              });
              // Include variables declared in Set Variables nodes (array or JSON string)
              extractSetVariableDefinitions(n.data as any).forEach((v) => {
                if (!vars.includes(v.name)) vars.push(v.name);
              });
            });
            return vars;
          })()}
        />

        <FieldMappingController
          isOpen={isMapperOpen}
          nodes={nodes}
          edges={edges}
          selectedNode={selectedNode}
          onClose={() => setIsMapperOpen(false)}
          sourceContract={prevNodeContract}
          upstreamAncestors={
            selectedNode ? collectUpstreamAncestors(selectedNode.id, nodes, edges) : []
          }
          targetContract={nextNodeContract}
          onUpdateNode={onUpdateNode}
          onSaveInstanceProperties={onSaveInstanceProperties}
          userRole={userRole}
        />

        <Snackbar
          open={snackbar.open}
          message={snackbar.message}
          severity={snackbar.severity}
          autoHideDuration={5000}
          position="top-center"
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        />
      </div>
    </main>
  );
}

export default function AgentBuilder() {
  return (
    <ReactFlowProvider>
      <Suspense
        fallback={
          <div className="flex h-screen w-screen items-center justify-center bg-background text-muted-foreground">
            Loading workflow builder...
          </div>
        }
      >
        <AgentBuilderContent />
      </Suspense>
    </ReactFlowProvider>
  );
}

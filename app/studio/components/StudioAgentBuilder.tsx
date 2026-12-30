'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Lock,
  Pencil,
  Pin,
  Plug,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { HelpHint } from './StudioMcpRuntimeLimitsCard';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import StudioResourceDrawer from './StudioResourceDrawer';
import StudioV2ToolDrawer from './StudioV2ToolDrawer';
import StudioContextResourceDrawer from './StudioContextResourceDrawer';
import AgentTracePanel from './AgentTracePanel';
import FormattedMarkdown from '@/app/components/FormattedMarkdown';
import RunVisualizerModal, { type AgentTraceModalPayload } from '@/app/components/RunVisualizerModal';
import type {
  AgentReasoningStep,
  AgentResourceBindingInput,
  AgentTestResponse,
  AgentToolBindingInput,
  AgentTraceEvent,
  ReasoningStrategy,
  ResourceAttachMode,
} from '@/lib/types/studio';

interface LocalResourceBinding {
  resource_id: string;
  uri: string;
  name: string;
  source_type: 'STATIC_DOC' | 'KNOWLEDGE_BASE';
  attach_mode: ResourceAttachMode;
  is_enabled: boolean;
}

interface LocalBinding extends AgentToolBindingInput {
  display_name: string;
  display_slug: string;
  description?: string | null;
  category_label?: string | null;
  author_name?: string | null;
  tool_hitl_policy: string;
  exposed_param_names: string[];
  is_available?: boolean;
  sla_unit: 'sec' | 'min' | 'hr';
  sla_display: string;
  platform_observation_default?: number | null;
  platform_observation_ceiling?: number | null;
  tenant_observation_override?: number | null;
  effective_observation_max_chars?: number | null;
  observation_limit_source?: 'agent' | 'tenant' | 'platform' | null;
  observation_capped_by_ceiling?: boolean;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  userMessage?: string;
  steps?: AgentReasoningStep[];
  status?: AgentTestResponse['status'];
  trace?: AgentTraceEvent[];
  traceId?: string | null;
  traceMode?: AgentTestResponse['trace_mode'];
  llmMode?: AgentTestResponse['llm_mode'];
  llmModel?: string | null;
  llmFallbackReason?: string | null;
  totalLatencyMs?: number;
  llmLatencyMs?: number;
  toolLatencyMs?: number;
  availableTools?: string[];
  tokenUsage?: AgentTestResponse['token_usage'];
}

export default function StudioAgentBuilder({ agentId }: { agentId?: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { selectedCustomerId, isTenantAdmin, isSystemAdmin } = useStudio();
  const isAdmin = isTenantAdmin || isSystemAdmin;
  const isEdit = Boolean(agentId);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [modelProfileId, setModelProfileId] = useState('');
  const [instructions, setInstructions] = useState('');
  const [reasoningStrategy, setReasoningStrategy] = useState<ReasoningStrategy>('function_calling');
  const [maxIterations, setMaxIterations] = useState(5);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [memoryWindowTurns, setMemoryWindowTurns] = useState(10);
  const [bindings, setBindings] = useState<LocalBinding[]>([]);
  const [resourceBindings, setResourceBindings] = useState<LocalResourceBinding[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'v2' | 'mcp'>('v2');
  const [selectedMcpServerId, setSelectedMcpServerId] = useState<string>('all');
  const [resourcePickerOpen, setResourcePickerOpen] = useState(false);
  const [createToolOpen, setCreateToolOpen] = useState(false);
  const [contextResDrawer, setContextResDrawer] = useState<{ open: boolean; editId: string | null }>({
    open: false,
    editId: null,
  });
  const [pinModalIdx, setPinModalIdx] = useState<number | null>(null);
  const [pinHelpIdx, setPinHelpIdx] = useState<number | null>(null);
  const [pinParamName, setPinParamName] = useState('');
  const [pinParamVal, setPinParamVal] = useState('');
  const [editingToolId, setEditingToolId] = useState<string | null>(null);
  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);
  const [aiDraftOpen, setAiDraftOpen] = useState(false);
  const [aiGoalPrompt, setAiGoalPrompt] = useState('');
  const [previousInstructions, setPreviousInstructions] = useState<string | null>(null);
  const [aiDraftNotice, setAiDraftNotice] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Test Runner state
  const [testInput, setTestInput] = useState('');
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [activeGraphTrace, setActiveGraphTrace] = useState<AgentTraceModalPayload | null>(null);

  const openAgentTraceModal = (turn: ChatTurn) => {
    setActiveGraphTrace({
      agent_id: agentId ?? undefined,
      agent_name: name || 'Agent',
      trace_id: turn.traceId,
      status: turn.status || 'COMPLETED',
      user_message: turn.userMessage || '',
      final_answer: turn.text,
      llm_model: turn.llmModel,
      llm_mode: turn.llmMode,
      total_latency_ms: turn.totalLatencyMs,
      llm_latency_ms: turn.llmLatencyMs,
      tool_latency_ms: turn.toolLatencyMs,
      token_usage: turn.tokenUsage,
      trace_mode: turn.traceMode || 'test',
      events: turn.trace || [],
    });
  };

  const latestTraceTurn = useMemo(
    () => [...turns].reverse().find((t) => t.role === 'assistant' && (t.trace?.length || 0) > 0) ?? null,
    [turns],
  );

  const agentQuery = useQuery(studioQueries.agentDetail(agentId, selectedCustomerId));
  const effectiveCustomerId = agentQuery.data?.customer_id ?? selectedCustomerId;
  const v2ToolsQuery = useQuery(studioQueries.v2Tools({ customerId: effectiveCustomerId }));
  const availableMcpToolsQuery = useQuery({
    ...studioQueries.availableMcpTools(effectiveCustomerId),
    enabled: !isSystemAdmin || Boolean(effectiveCustomerId),
  });
  const runnableResQuery = useQuery(
    studioQueries.resources({ customerId: effectiveCustomerId, resourceMode: 'RUNNABLE' }),
  );
  const contextResourcesQuery = useQuery(
    studioQueries.contextResources({ customerId: selectedCustomerId }),
  );
  // Lazily load drawer metadata only when popping out the Create/Edit Tool / Node Config slide-over
  const editDrawerOpen = Boolean(editingToolId || editingResourceId || createToolOpen);
  const drawerToolsMetaQuery = useQuery({
    ...studioQueries.tools({
      tab: 'all',
      taxonomy: 'all',
      customerId: selectedCustomerId,
      limit: 100,
      offset: 0,
    }),
    enabled: editDrawerOpen,
  });
  const allResourcesQuery = useQuery({
    ...studioQueries.resources({ customerId: selectedCustomerId }),
    enabled: editDrawerOpen,
  });
  const profilesQuery = useQuery({
    queryKey: ['llm-profiles', selectedCustomerId ?? 'default'],
    queryFn: () => api.getLlmProfiles(selectedCustomerId ?? undefined),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!isEdit || !agentQuery.data) return;
    const d = agentQuery.data;
    setName(d.name);
    setDescription(d.description || '');
    setModelProfileId(d.model_profile_id || '');
    setInstructions(d.instructions || '');
    setReasoningStrategy(d.reasoning_strategy || 'function_calling');
    setMaxIterations(d.max_iterations || 5);
    setMemoryEnabled(Boolean(d.memory_enabled));
    setMemoryWindowTurns(d.memory_window_turns || 10);
    setBindings(
      d.tool_bindings.map((b) => {
        const secs = b.sla_seconds_override || b.effective_sla_seconds || 1800;
        let sla_unit: 'sec' | 'min' | 'hr' = 'min';
        let sla_display = String(Math.round(secs / 60));
        if (secs % 3600 === 0) {
          sla_unit = 'hr';
          sla_display = String(secs / 3600);
        } else if (secs % 60 !== 0) {
          sla_unit = 'sec';
          sla_display = String(secs);
        }
        return {
          target_type: b.target_type,
          target_id: b.target_id,
          pinned_version_number: b.pinned_version_number,
          pin_strategy: b.pin_strategy,
          agent_locked_inputs: b.agent_locked_inputs || {},
          require_hitl: b.effective_hitl_required,
          sla_seconds_override: b.sla_seconds_override,
          usage_instructions_override: b.usage_instructions_override,
          observation_max_chars: b.observation_max_chars ?? null,
          is_enabled: b.is_enabled,
          display_name: b.target_name,
          display_slug: b.target_slug,
          description: b.target_description,
          category_label: b.category_label,
          author_name: b.author_name,
          tool_hitl_policy: b.tool_hitl_policy,
          exposed_param_names: b.exposed_param_names || [],
          is_available: b.is_available,
          sla_unit,
          sla_display,
          platform_observation_default: b.platform_observation_default,
          platform_observation_ceiling: b.platform_observation_ceiling,
          tenant_observation_override: b.tenant_observation_override,
          effective_observation_max_chars: b.effective_observation_max_chars,
          observation_limit_source: b.observation_limit_source,
          observation_capped_by_ceiling: b.observation_capped_by_ceiling,
        };
      }),
    );
    setResourceBindings(
      (d.resource_bindings || []).map((rb) => ({
        resource_id: rb.resource_id,
        uri: rb.uri,
        name: rb.name,
        source_type: rb.source_type,
        attach_mode: rb.attach_mode || 'ALWAYS_ATTACH',
        is_enabled: rb.is_enabled,
      })),
    );
  }, [isEdit, agentQuery.data]);

  const toApiResourceBindings = (): AgentResourceBindingInput[] =>
    resourceBindings.map((rb) => ({
      resource_id: rb.resource_id,
      attach_mode: rb.attach_mode,
      is_enabled: rb.is_enabled,
    }));

  const toApiBindings = (): AgentToolBindingInput[] =>
    bindings.map((b) => {
      const n = Number(b.sla_display);
      const slaSeconds =
        b.require_hitl && Number.isFinite(n) && n > 0
          ? b.sla_unit === 'hr'
            ? Math.round(n * 3600)
            : b.sla_unit === 'min'
              ? Math.round(n * 60)
              : Math.round(n)
          : null;
      return {
        target_type: b.target_type,
        target_id: b.target_id,
        pinned_version_number: b.pinned_version_number ?? undefined,
        pin_strategy: b.pin_strategy || 'EXACT_VERSION',
        agent_locked_inputs: b.agent_locked_inputs || {},
        require_hitl: Boolean(b.require_hitl),
        sla_seconds_override: slaSeconds,
        usage_instructions_override: b.usage_instructions_override || undefined,
        observation_max_chars:
          b.target_type === 'MCP_TOOL' && b.observation_max_chars != null
            ? Number(b.observation_max_chars)
            : null,
        is_enabled: b.is_enabled ?? true,
      };
    });

  const saveMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      setSaveNotice(null);
      if (isEdit && agentId) {
        return api.updateStudioAgent(
          agentId,
          {
            name: name.trim(),
            description: description.trim() || null,
            model_profile_id: modelProfileId || null,
            instructions,
            reasoning_strategy: reasoningStrategy,
            max_iterations: maxIterations,
            memory_enabled: memoryEnabled,
            memory_window_turns: memoryWindowTurns,
            tool_bindings: toApiBindings(),
            resource_bindings: toApiResourceBindings(),
          },
          selectedCustomerId ?? undefined,
        );
      }
      return api.createStudioAgent({
        name: name.trim(),
        description: description.trim() || null,
        model_profile_id: modelProfileId || null,
        instructions,
        reasoning_strategy: reasoningStrategy,
        max_iterations: maxIterations,
        memory_enabled: memoryEnabled,
        memory_window_turns: memoryWindowTurns,
        tool_bindings: toApiBindings(),
        resource_bindings: toApiResourceBindings(),
        customer_id: selectedCustomerId ?? undefined,
      });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'assets'] });
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
      setSaveNotice('Agent saved');
      if (!isEdit) {
        router.replace(`/studio/agents/${encodeURIComponent(saved.id)}`);
      }
    },
    onError: (err: any) => setErrorMsg(err?.message || 'Failed to save Agent'),
  });

  const testMutation = useMutation({
    mutationFn: async (message: string) => {
      if (!agentId) throw new Error('Save the Agent first before running live tests.');
      return api.testStudioAgent(agentId, { message, session_id: sessionId }, selectedCustomerId ?? undefined);
    },
    onSuccess: (res, message) => {
      setSessionId(res.session_id);
      setTurns((prev) => [
        ...prev,
        { role: 'user', text: message },
        {
          role: 'assistant',
          text: res.final_answer,
          userMessage: message,
          steps: res.steps,
          status: res.status,
          trace: res.trace,
          traceId: res.trace_id,
          traceMode: res.trace_mode,
          llmMode: res.llm_mode,
          llmModel: res.llm_model,
          llmFallbackReason: res.llm_fallback_reason,
          totalLatencyMs: res.total_latency_ms,
          llmLatencyMs: res.llm_latency_ms,
          toolLatencyMs: res.tool_latency_ms,
          availableTools: res.available_tools,
          tokenUsage: res.token_usage,
        },
      ]);
      setTestInput('');
    },
    onError: (err: any, message) => {
      const errText = err?.message || 'Test run failed';
      setErrorMsg(errText);
      // Record failed test turn with a synthetic ERROR trace event so users can inspect it in the graph modal
      setTurns((prev) => [
        ...prev,
        { role: 'user', text: message },
        {
          role: 'assistant',
          text: errText,
          userMessage: message,
          status: 'ERROR',
          traceMode: 'test',
          trace: [
            {
              seq: 1,
              iteration: 0,
              kind: 'llm_call',
              name: name || 'agent_test',
              status: 'ERROR',
              latency_ms: 0,
              input: { message },
              error: errText,
              reasoning: `Request failed before completing agent execution: ${errText}`,
              reasoning_source: 'runtime_note',
            },
          ],
        },
      ]);
    },
  });

  const draftInstructionsMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      setAiDraftNotice(null);
      return api.draftStudioAgentInstructions({
        name: name.trim() || null,
        description: description.trim() || null,
        goal: aiGoalPrompt.trim() || null,
        current_instructions: instructions.trim() || null,
        model_profile_id: modelProfileId || null,
        reasoning_strategy: reasoningStrategy,
        tools: bindings.map((b) => ({
          name: b.display_name,
          slug: b.display_slug,
          description: b.description || null,
          exposed_params: b.exposed_param_names || [],
          require_hitl: Boolean(b.require_hitl || b.tool_hitl_policy === 'ADMIN_REQUIRED'),
        })),
        customer_id: selectedCustomerId ?? undefined,
      });
    },
    onSuccess: (res) => {
      setPreviousInstructions(instructions);
      setInstructions(res.instructions);
      setAiDraftNotice(
        res.llm_mode === 'llm'
          ? 'Drafted using selected Model Profile'
          : 'Drafted with structured template (select a Model Profile for LLM refinement)',
      );
      setAiGoalPrompt('');
    },
    onError: (err: any) => setErrorMsg(err?.message || 'Failed to draft instructions'),
  });

  const attachedKeys = useMemo(
    () => new Set(bindings.map((b) => `${b.target_type}:${b.target_id}`)),
    [bindings],
  );
  const availableTools = (v2ToolsQuery.data?.items ?? []).filter(
    (t) => !attachedKeys.has(`TENANT_TOOL:${t.id}`),
  );
  const availableMcpTools = useMemo(
    () =>
      (availableMcpToolsQuery.data?.items ?? []).filter(
        (m) => !attachedKeys.has(`MCP_TOOL:${m.id}`),
      ),
    [availableMcpToolsQuery.data?.items, attachedKeys],
  );
  const mcpServers = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const m of availableMcpTools) {
      const existing = map.get(m.server_id);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(m.server_id, { id: m.server_id, name: m.server_name, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [availableMcpTools]);
  // Fall back to 'all' if the last unattached tool from the selected server was just attached
  const activeMcpServerId =
    selectedMcpServerId === 'all' || mcpServers.some((s) => s.id === selectedMcpServerId)
      ? selectedMcpServerId
      : 'all';
  const filteredMcpTools = useMemo(
    () =>
      activeMcpServerId === 'all'
        ? availableMcpTools
        : availableMcpTools.filter((m) => m.server_id === activeMcpServerId),
    [availableMcpTools, activeMcpServerId],
  );
  const availableResources = (runnableResQuery.data?.items ?? []).filter(
    (r) => !attachedKeys.has(`TENANT_RESOURCE:${r.id}`),
  );
  const llmProfiles: Array<{ id: string; name?: string; model?: string }> = Array.isArray(profilesQuery.data)
    ? profilesQuery.data
    : (profilesQuery.data as any)?.profiles || (profilesQuery.data as any)?.items || [];

  return (
    <>
      <div className="flex flex-col lg:flex-row gap-5 lg:h-[calc(100dvh-13.25rem)] lg:min-h-[480px]">
        {/* Agent Definition (Header + Scrollable Details) */}
        <section
          aria-label="Agent definition"
          className="flex-1 min-w-0 flex flex-col gap-4 lg:min-h-0"
        >
          {/* Top Bar */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-center gap-3">
              <Link
                href="/studio/agents"
                className="inline-flex items-center gap-1 rounded-field border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Agents
              </Link>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-field bg-primary/10 text-primary">
                  <Bot className="h-4 w-4" />
                </span>
                <div>
                  <h1 className="text-base font-semibold text-foreground">
                    {isEdit ? name || 'Edit Agent' : 'New Standalone Agent'}
                  </h1>
                  <p className="text-xs text-muted-foreground">
                    Dedicated Agent Builder — configure Model, Instructions, and Tools without a DAG graph.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {saveNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-success ">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {saveNotice}
                </span>
              )}
              <button
                type="button"
                disabled={!name.trim() || saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-card bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Agent
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="shrink-0 rounded-card border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          {/* Details Section: full remaining height, scrolls internally when needed */}
          <div className="flex-1 min-h-0 lg:overflow-y-auto space-y-5 rounded-card border border-border bg-card p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Agent Name *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Support Triage Agent"
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Model Profile</label>
              <select
                value={modelProfileId}
                onChange={(e) => setModelProfileId(e.target.value)}
                className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="">Select approved Model Profile…</option>
                {llmProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.model || p.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary shown in Studio & DAG Palette"
              className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">Goal &amp; System Instructions</label>
              <div className="flex items-center gap-2">
                {previousInstructions !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setInstructions(previousInstructions);
                      setPreviousInstructions(null);
                      setAiDraftNotice(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Undo2 className="h-3 w-3" /> Undo AI Draft
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAiDraftOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  {instructions.trim() ? 'Refine with AI' : 'Draft with AI'}
                </button>
              </div>
            </div>

            {aiDraftOpen && (
              <div className="rounded-card border border-primary/30 bg-primary/5 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={aiGoalPrompt}
                    onChange={(e) => setAiGoalPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !draftInstructionsMutation.isPending) {
                        e.preventDefault();
                        draftInstructionsMutation.mutate();
                      }
                    }}
                    placeholder={
                      instructions.trim()
                        ? "Optional refinement (e.g. 'be stricter about verifying tickets before emailing')…"
                        : "Optional goal (e.g. 'triage support tickets and escalate P1s to Slack')…"
                    }
                    className="flex-1 min-w-[200px] rounded-field border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  />
                  <button
                    type="button"
                    disabled={draftInstructionsMutation.isPending}
                    onClick={() => draftInstructionsMutation.mutate()}
                    className="inline-flex items-center gap-1 rounded-field bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                  >
                    {draftInstructionsMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {instructions.trim() ? 'Refine' : 'Generate'}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Uses the selected Model Profile and your {bindings.length} attached tool{bindings.length === 1 ? '' : 's'} to write tailored instructions.
                </p>
              </div>
            )}

            {aiDraftNotice && (
              <div className="text-xs text-success flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> {aiDraftNotice}
              </div>
            )}

            <textarea
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Describe the Agent's goal, tone, and rules for choosing tools..."
              className="w-full rounded-field border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-card border border-border bg-muted/20 p-3 text-xs">
            <div>
              <label className="font-semibold text-foreground block mb-1">Strategy</label>
              <select
                value={reasoningStrategy}
                onChange={(e) => setReasoningStrategy(e.target.value as ReasoningStrategy)}
                className="w-full rounded-md border border-border bg-card px-2 py-1.5 text-xs"
              >
                <option value="function_calling">Function Calling</option>
                <option value="react">ReAct Loop</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-foreground block mb-1">Max Iterations</label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxIterations}
                onChange={(e) => setMaxIterations(Number(e.target.value) || 5)}
                className="w-full rounded-md border border-border bg-card px-2 py-1.5 text-xs"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-3 sm:pt-0">
              <div>
                <div className="font-semibold text-foreground">Session Memory</div>
                <div className="text-xs text-muted-foreground">Last {memoryWindowTurns} turns</div>
              </div>
              <input
                type="checkbox"
                checked={memoryEnabled}
                onChange={(e) => setMemoryEnabled(e.target.checked)}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </div>
          </div>

          {/* Context Resources (Read-Only, Host-Attached — separate from Tools) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-primary" />
                  Context Resources ({resourceBindings.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Read-only docs &amp; Knowledge Bases attached by host before the LLM runs (never callable as tools).
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setContextResDrawer({ open: true, editId: null })}
                  className="inline-flex items-center gap-1 rounded-field border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Create New
                </button>
                <button
                  type="button"
                  onClick={() => setResourcePickerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-field border border-primary/50 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Attach Resource
                </button>
              </div>
            </div>

            {resourceBindings.length === 0 ? (
              <div className="rounded-card border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No context resources attached. Attach Static Docs or Knowledge Bases to ground this Agent.
              </div>
            ) : (
              <div className="space-y-2">
                {resourceBindings.map((rb, idx) => (
                  <div
                    key={rb.resource_id}
                    className="rounded-card border border-border bg-background px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="truncate">{rb.name}</span>
                      </div>
                      <div className="font-mono text-xs text-primary truncate">{rb.uri}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={rb.attach_mode}
                        onChange={(e) => {
                          const mode = e.target.value as ResourceAttachMode;
                          setResourceBindings((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, attach_mode: mode } : x)),
                          );
                        }}
                        className="rounded-md border border-border bg-card px-2 py-1 text-xs"
                      >
                        <option value="ALWAYS_ATTACH">Always Attach</option>
                        <option value="ON_DEMAND">On Demand</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setContextResDrawer({ open: true, editId: rb.resource_id })}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs hover:bg-secondary cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setResourceBindings((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                        aria-label={`Remove ${rb.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Attached Tools (Executable Actions Only) */}
          <div className="space-y-3 pt-2 border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-foreground">
                  Tools ({bindings.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Executable actions the LLM can call. Node Configs &amp; Context Resources are kept separate.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreateToolOpen(true)}
                  className="inline-flex items-center gap-1 rounded-field border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Create New
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-field border border-primary/50 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Attach Tool
                </button>
              </div>
            </div>

            {bindings.length === 0 ? (
              <div className="rounded-card border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No tools attached yet. Click <strong>+ Attach Tool</strong> or <strong>+ Create New</strong> to equip this Agent.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bindings.map((b, idx) => {
                  const isLockedByAdmin = b.tool_hitl_policy === 'ADMIN_REQUIRED';
                  const pinnedKeys = Object.keys(b.agent_locked_inputs || {});
                  const isUnavailable = b.is_available === false;
                  const canEditBinding =
                    b.target_type === 'TENANT_TOOL' ||
                    (b.target_type !== 'MCP_TOOL' && b.target_type !== 'WORKFLOW_AS_TOOL' && isAdmin);
                  return (
                    <div
                      key={`${b.target_type}:${b.target_id}`}
                      className={`rounded-card border bg-background p-3.5 space-y-2.5 text-xs ${
                        isUnavailable ? 'border-warning/40' : 'border-border'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {b.target_type === 'MCP_TOOL' ? (
                            <Plug className="h-3.5 w-3.5 text-primary" />
                          ) : (
                            <Wrench className="h-3.5 w-3.5 text-primary" />
                          )}
                          <span className="font-semibold text-foreground">{b.display_name}</span>
                          {b.target_type === 'MCP_TOOL' && (
                            <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-medium text-primary">
                              MCP
                            </span>
                          )}
                          {b.target_type === 'WORKFLOW_AS_TOOL' && (
                            <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-medium text-primary">
                              Workflow
                            </span>
                          )}
                          {b.pinned_version_number && (
                            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                              v{b.pinned_version_number}
                            </span>
                          )}
                          {b.category_label && (
                            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                              {b.category_label}
                            </span>
                          )}
                          {isUnavailable && (
                            <span
                              title="This tool is currently unavailable (disabled, stale, errored, schema changed, or needs OAuth re-authentication)."
                              className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs font-semibold text-on-warning-container"
                            >
                              <AlertTriangle className="h-3 w-3" /> Unavailable
                              {b.target_type === 'MCP_TOOL' && (
                                <Link
                                  href="/studio/mcp"
                                  className="underline ml-1 hover:opacity-80"
                                >
                                  Fix in MCP
                                </Link>
                              )}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {canEditBinding && (
                            <button
                              type="button"
                              onClick={() => {
                                if (b.target_type === 'TENANT_TOOL') {
                                  setEditingToolId(b.target_id);
                                } else {
                                  setEditingResourceId(b.target_id);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
                              aria-label={`Edit ${b.display_name}`}
                            >
                              <Pencil className="h-3 w-3" /> Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setBindings(bindings.filter((_, i) => i !== idx))}
                            className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                            aria-label="Remove tool"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {b.description && <p className="text-muted-foreground">{b.description}</p>}

                      {/* Warn when a bound workflow trigger has no input_contract fields */}
                      {b.target_type === 'WORKFLOW_AS_TOOL' && b.exposed_param_names.length === 0 && (
                        <p className="rounded border border-warning/40 bg-warning/10 px-2 py-1 text-xs text-on-warning-container">
                          Trigger defines no input schema — add trigger fields in Workflow Builder for reliable LLM calls.
                        </p>
                      )}

                      {/* LLM-filled vs Pinned Params */}
                      {b.exposed_param_names.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-muted-foreground">Params:</span>
                          {b.exposed_param_names.map((p) => {
                            const isPinned = pinnedKeys.includes(p);
                            return (
                              <span
                                key={p}
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-xs ${
                                  isPinned
                                    ? 'border-warning/40 bg-warning/10 text-on-warning-container '
                                    : 'border-border bg-card text-foreground'
                                }`}
                              >
                                {isPinned && <Pin className="h-2.5 w-2.5" />}
                                {p} {isPinned ? '(Pinned)' : '(LLM)'}
                              </span>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => {
                              setPinModalIdx(idx);
                              setPinParamName(b.exposed_param_names[0] || '');
                              setPinParamVal('{{ session.customer_id }}');
                            }}
                            className="text-xs font-medium text-primary hover:underline cursor-pointer ml-1"
                          >
                            Pin param…
                          </button>
                          <button
                            type="button"
                            onClick={() => setPinHelpIdx(pinHelpIdx === idx ? null : idx)}
                            className="inline-flex items-center text-muted-foreground hover:text-primary cursor-pointer"
                            aria-label="What is Pin param?"
                            aria-expanded={pinHelpIdx === idx}
                            title="Lock a tool parameter to a fixed or session value so the LLM cannot see or override it."
                          >
                            <HelpCircle className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {pinHelpIdx === idx && (
                        <div className="rounded-field border border-border bg-card p-2.5 text-xs text-muted-foreground space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-foreground">What is Pin param?</span>
                            <button
                              type="button"
                              onClick={() => setPinHelpIdx(null)}
                              className="text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label="Close Pin param help"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <p>
                            Locks a parameter to a fixed value (e.g. <code className="font-mono">prod</code>) or a
                            runtime session variable (e.g. <code className="font-mono">{'{{ session.customer_id }}'}</code>).
                          </p>
                          <p>
                            Pinned parameters are hidden from the LLM and always overwrite LLM arguments — useful for
                            tenant/user security scoping, reusing one tool across agents, and preventing bad guesses.
                          </p>
                          <p>
                            Leave unpinned if the LLM should extract the value from the user&apos;s message.
                          </p>
                        </div>
                      )}

                      {/* HITL + SLA Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                        <label className={`flex items-center gap-2 ${isLockedByAdmin ? 'opacity-80' : 'cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            disabled={isLockedByAdmin}
                            checked={isLockedByAdmin || Boolean(b.require_hitl)}
                            onChange={(e) => {
                              const next = [...bindings];
                              next[idx] = { ...next[idx], require_hitl: e.target.checked };
                              setBindings(next);
                            }}
                            className="accent-primary"
                          />
                          <span className="inline-flex items-center gap-1">
                            Require Approval (HITL)
                            {isLockedByAdmin && (
                              <span className="inline-flex items-center gap-0.5 text-warning font-semibold">
                                <Lock className="h-3 w-3" /> Locked by Tenant Admin
                              </span>
                            )}
                          </span>
                        </label>

                        {(isLockedByAdmin || b.require_hitl) && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-muted-foreground">SLA:</span>
                            <input
                              type="number"
                              min={1}
                              value={b.sla_display}
                              onChange={(e) => {
                                const next = [...bindings];
                                next[idx] = { ...next[idx], sla_display: e.target.value };
                                setBindings(next);
                              }}
                              className="w-16 rounded border border-border bg-card px-1.5 py-0.5 text-xs"
                            />
                            <select
                              value={b.sla_unit}
                              onChange={(e) => {
                                const next = [...bindings];
                                next[idx] = { ...next[idx], sla_unit: e.target.value as 'sec' | 'min' | 'hr' };
                                setBindings(next);
                              }}
                              className="rounded border border-border bg-card px-1.5 py-0.5 text-xs"
                            >
                              <option value="sec">sec</option>
                              <option value="min">min</option>
                              <option value="hr">hr</option>
                            </select>
                          </div>
                        )}
                      </div>

                      {/* MCP Output Char Limit Override (Platform -> Tenant -> Agent) */}
                      {b.target_type === 'MCP_TOOL' && (() => {
                        const platDef = b.platform_observation_default ?? 2000;
                        const platCeil = b.platform_observation_ceiling ?? 100000;
                        const tenantOv = b.tenant_observation_override ?? null;
                        const inheritedVal = tenantOv ?? platDef;
                        const inheritedSource = tenantOv != null ? 'Tenant' : 'Platform';
                        const agentOv = b.observation_max_chars ?? null;
                        const rawEff = agentOv ?? inheritedVal;
                        const effVal = Math.min(rawEff, platCeil);
                        const activeSource = agentOv != null ? 'Agent' : inheritedSource;
                        const isCapped = rawEff > platCeil;

                        return (
                          <div className="space-y-1.5 border-t border-border pt-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                                Max output chars
                                <HelpHint
                                  title="Agent Output Limit"
                                  text="Max characters from this tool's response passed back to the LLM for this agent only. Leave blank to inherit the Tenant or Platform setting. Always capped by the Platform Hard Ceiling."
                                />
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={500}
                                  max={100000}
                                  step={500}
                                  value={agentOv ?? ''}
                                  placeholder={`Inherit (${inheritedVal} — ${inheritedSource})`}
                                  onChange={(e) => {
                                    const next = [...bindings];
                                    const raw = e.target.value.trim();
                                    next[idx] = {
                                      ...next[idx],
                                      observation_max_chars: raw === '' ? null : Number(raw),
                                    };
                                    setBindings(next);
                                  }}
                                  className="w-44 rounded border border-border bg-card px-2 py-0.5 text-xs font-mono"
                                />
                                {agentOv != null && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...bindings];
                                      next[idx] = { ...next[idx], observation_max_chars: null };
                                      setBindings(next);
                                    }}
                                    className="text-[10px] text-primary hover:underline cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                              <span className={activeSource === 'Platform' ? 'text-foreground font-semibold' : ''}>
                                Platform {platDef.toLocaleString()}
                              </span>
                              <span>→</span>
                              <span className={activeSource === 'Tenant' ? 'text-foreground font-semibold' : ''}>
                                Tenant {tenantOv != null ? tenantOv.toLocaleString() : 'inherit'}
                              </span>
                              <span>→</span>
                              <span className={activeSource === 'Agent' ? 'text-foreground font-semibold' : ''}>
                                Agent {agentOv != null ? agentOv.toLocaleString() : 'inherit'}
                              </span>
                              <span className="ml-auto text-foreground">
                                Effective: <strong>{effVal.toLocaleString()}</strong>
                              </span>
                              {isCapped && (
                                <span className="text-warning font-semibold">
                                  (Capped at ceiling {platCeil.toLocaleString()})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </div>
        </section>

        {/* Live Interactive Agent Test Runner (outside Agent definition, bounded to page height) */}
        <aside
          aria-label="Live Agent Test Runner"
          className="w-full lg:w-[380px] xl:w-[440px] shrink-0 flex flex-col min-h-[480px] lg:min-h-0 lg:h-full rounded-card border border-border bg-card p-5"
        >
          <div className="shrink-0 flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Live Agent Test Runner</h2>
              <p className="text-xs text-muted-foreground">
                {isEdit ? 'Test autonomous tool selection & HITL pauses' : 'Save Agent to enable live testing'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {latestTraceTurn && (
                <button
                  type="button"
                  onClick={() => openAgentTraceModal(latestTraceTurn)}
                  className="rounded-field border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                >
                  View full trace
                </button>
              )}
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTurns([]);
                    setSessionId(undefined);
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 space-y-3 max-h-[380px] lg:max-h-none overflow-y-auto py-3 pr-1">
              {turns.length === 0 ? (
                <div className="rounded-card border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Send a test prompt below to inspect the Agent&apos;s reasoning steps, tool calls, and HITL pause triggers.
                </div>
              ) : (
                turns.map((turn, i) => (
                  <div key={i} className="space-y-2 text-xs">
                    {turn.role === 'user' ? (
                      <div className="ml-8 rounded-card border border-border bg-primary/10 px-3 py-2 text-foreground">
                        {turn.text}
                      </div>
                    ) : (
                      <div className="mr-2 space-y-2">
                        <AgentTracePanel
                          trace={turn.trace}
                          steps={turn.steps}
                          llmMode={turn.llmMode}
                          llmModel={turn.llmModel}
                          llmFallbackReason={turn.llmFallbackReason}
                          totalLatencyMs={turn.totalLatencyMs}
                          llmLatencyMs={turn.llmLatencyMs}
                          toolLatencyMs={turn.toolLatencyMs}
                          availableTools={turn.availableTools}
                          tokenUsage={turn.tokenUsage}
                          traceId={turn.traceId}
                          onOpenGraph={() => openAgentTraceModal(turn)}
                          canEditTool={(slug) =>
                            bindings.some(
                              (b) =>
                                b.display_slug === slug &&
                                (b.target_type === 'TENANT_TOOL' ||
                                  (b.target_type !== 'MCP_TOOL' &&
                                    b.target_type !== 'WORKFLOW_AS_TOOL' &&
                                    isAdmin)),
                            )
                          }
                          onEditTool={(slug) => {
                            const matched = bindings.find(
                              (b) =>
                                b.display_slug === slug &&
                                (b.target_type === 'TENANT_TOOL' ||
                                  (b.target_type !== 'MCP_TOOL' &&
                                    b.target_type !== 'WORKFLOW_AS_TOOL' &&
                                    isAdmin)),
                            );
                            if (!matched) return;
                            if (matched.target_type === 'TENANT_TOOL') {
                              setEditingToolId(matched.target_id);
                            } else {
                              setEditingResourceId(matched.target_id);
                            }
                          }}
                        />
                        <div className="rounded-card border border-border bg-background px-3 py-2 text-foreground">
                          <FormattedMarkdown content={turn.text} variant="bot" />
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
          </div>

          <form
            className="shrink-0 mt-1 flex gap-2 border-t border-border pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!testInput.trim() || !isEdit || testMutation.isPending) return;
              testMutation.mutate(testInput.trim());
            }}
          >
            <input
              value={testInput}
              disabled={!isEdit}
              onChange={(e) => setTestInput(e.target.value)}
              placeholder={isEdit ? 'Ask this Agent to perform a task…' : 'Save Agent first to test…'}
              className="flex-1 rounded-card border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!isEdit || !testInput.trim() || testMutation.isPending}
              className="inline-flex items-center gap-1 rounded-card bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
            >
              {testMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
        </aside>
      </div>

      {/* Tool & Runnable Resource Picker Drawer */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-scrim"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
        >
          <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card p-6 shadow-2xl space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Attach Tools &amp; External MCP</h3>
                <p className="text-xs text-muted-foreground">
                  Equip this Agent with Versioned Tier-2 Tools or approved External MCP Tools.
                </p>
              </div>
              <button type="button" onClick={() => setPickerOpen(false)} className="rounded p-1 hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Picker Source Tabs */}
            <div role="tablist" aria-label="Tool source" className="flex items-center gap-1.5 border-b border-border pb-2">
              <button
                type="button"
                role="tab"
                aria-selected={pickerTab === 'v2'}
                onClick={() => setPickerTab('v2')}
                className={`inline-flex items-center gap-1.5 rounded-field px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  pickerTab === 'v2'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Tier-2 Tools ({availableTools.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pickerTab === 'mcp'}
                onClick={() => setPickerTab('mcp')}
                className={`inline-flex items-center gap-1.5 rounded-field px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  pickerTab === 'mcp'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                <Plug className="h-3.5 w-3.5" />
                External MCP ({availableMcpTools.length})
              </button>
            </div>

            {pickerTab === 'v2' ? (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted-foreground uppercase">Versioned Tools (Tier 2)</div>
                {availableTools.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No unattached Tier-2 Tools available.</p>
                ) : (
                  availableTools.map((t) => (
                    <div key={t.id} className="rounded-card border border-border bg-background p-3 flex items-start justify-between gap-3 text-xs">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{t.name}</span>
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                            v{t.active_version_number}
                          </span>
                          {t.category_label && (
                            <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                              {t.category_label}
                            </span>
                          )}
                          {t.hitl_policy === 'ADMIN_REQUIRED' && (
                            <span className="inline-flex items-center gap-0.5 text-warning font-medium">
                              <ShieldAlert className="h-3 w-3" /> HITL
                            </span>
                          )}
                        </div>
                        {t.description && <p className="text-muted-foreground">{t.description}</p>}
                        <div className="text-xs text-muted-foreground">
                          {t.author_name ? `Author: ${t.author_name} · ` : ''}
                          Inputs: {t.exposed_param_names.join(', ') || 'None'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBindings((prev) => [
                            ...prev,
                            {
                              target_type: 'TENANT_TOOL',
                              target_id: t.id,
                              pinned_version_number: t.active_version_number,
                              pin_strategy: 'EXACT_VERSION',
                              agent_locked_inputs: {},
                              require_hitl: t.hitl_policy === 'ADMIN_REQUIRED',
                              sla_seconds_override: t.default_sla_seconds,
                              is_enabled: true,
                              display_name: t.name,
                              display_slug: t.slug,
                              description: t.description,
                              category_label: t.category_label,
                              author_name: t.author_name,
                              tool_hitl_policy: t.hitl_policy,
                              exposed_param_names: t.exposed_param_names,
                              is_available: true,
                              sla_unit: 'min',
                              sla_display: String(Math.round((t.default_sla_seconds || 1800) / 60)),
                            },
                          ]);
                        }}
                        className="shrink-0 rounded-field bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
                      >
                        Attach
                      </button>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-muted-foreground uppercase">
                    Approved External MCP Tools
                  </div>
                  {availableMcpTools.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span>MCP Server</span>
                      <select
                        aria-label="Filter by MCP Server"
                        value={activeMcpServerId}
                        onChange={(e) => setSelectedMcpServerId(e.target.value)}
                        className="rounded-field border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        <option value="all">All servers ({availableMcpTools.length})</option>
                        {mcpServers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.count})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                {isSystemAdmin && !effectiveCustomerId ? (
                  <p className="text-xs text-muted-foreground">
                    Select a tenant in the top bar to browse External MCP tools enabled for that tenant.
                  </p>
                ) : availableMcpToolsQuery.isLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-3">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading External MCP tools…
                  </div>
                ) : availableMcpToolsQuery.isError ? (
                  <p className="text-xs text-destructive">
                    {(availableMcpToolsQuery.error as any)?.message || 'Failed to load External MCP tools.'}
                  </p>
                ) : availableMcpTools.length === 0 ? (
                  <div className="rounded-card border border-dashed border-border p-4 text-xs text-muted-foreground space-y-1">
                    <p>No enabled External MCP tools available for this tenant.</p>
                    <p>
                      Admins can connect, sync, and enable MCP tools for Agents in{' '}
                      <Link href="/studio/mcp" className="font-semibold text-primary hover:underline">
                        Studio → MCP Server
                      </Link>
                      .
                    </p>
                  </div>
                ) : (
                  filteredMcpTools.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-card border border-border bg-background p-3 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Plug className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="font-semibold text-foreground">{m.name}</span>
                          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                            MCP · {m.server_name}
                          </span>
                          <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground">
                            {m.server_scope === 'generic' ? 'Generic' : 'Tenant'}
                          </span>
                        </div>
                        <div className="font-mono text-xs text-muted-foreground truncate">
                          {m.llm_tool_name}
                        </div>
                        {m.description && <p className="text-muted-foreground">{m.description}</p>}
                        <div className="text-xs text-muted-foreground">
                          Inputs: {m.exposed_param_names.join(', ') || 'None'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBindings((prev) => [
                            ...prev,
                            {
                              target_type: 'MCP_TOOL',
                              target_id: m.id,
                              pin_strategy: 'EXACT_VERSION',
                              agent_locked_inputs: {},
                              require_hitl: false,
                              sla_seconds_override: null,
                              is_enabled: true,
                              display_name: m.name,
                              display_slug: m.llm_tool_name,
                              description: m.description,
                              category_label: `MCP · ${m.server_name}`,
                              author_name: m.server_scope === 'generic' ? 'Generic MCP' : 'Tenant MCP',
                              tool_hitl_policy: 'OPTIONAL',
                              exposed_param_names: m.exposed_param_names,
                              is_available: true,
                              sla_unit: 'min',
                              sla_display: '30',
                            },
                          ]);
                        }}
                        className="shrink-0 rounded-field bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
                      >
                        Attach
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

          </div>
        </div>
      )}

      {/* Separate Context Resource Picker Modal */}
      {resourcePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResourcePickerOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-card border border-border bg-card p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Attach Context Resource</h3>
                <p className="text-xs text-muted-foreground">Read-only docs &amp; Knowledge Bases (never callable as tools).</p>
              </div>
              <button type="button" onClick={() => setResourcePickerOpen(false)} className="p-1 text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              {(contextResourcesQuery.data?.items ?? [])
                .filter((r) => !resourceBindings.some((rb) => rb.resource_id === r.id))
                .map((r) => (
                  <div key={r.id} className="rounded-card border border-border bg-background p-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-foreground truncate">{r.name}</div>
                      <div className="font-mono text-xs text-primary truncate">{r.uri}</div>
                      {r.description && <p className="text-muted-foreground">{r.description}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResourceBindings((prev) => [
                          ...prev,
                          {
                            resource_id: r.id,
                            uri: r.uri,
                            name: r.name,
                            source_type: r.source_type,
                            attach_mode: 'ALWAYS_ATTACH',
                            is_enabled: true,
                          },
                        ]);
                        setResourcePickerOpen(false);
                      }}
                      className="shrink-0 rounded-field bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
                    >
                      Attach
                    </button>
                  </div>
                ))}
              {(contextResourcesQuery.data?.items ?? []).filter((r) => !resourceBindings.some((rb) => rb.resource_id === r.id)).length === 0 && (
                <p className="text-xs text-muted-foreground py-4 text-center">No unattached context resources available.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pin Parameter Mini-Modal */}
      {pinModalIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinModalIdx(null);
          }}
        >
          <div className="w-full max-w-sm rounded-card border border-border bg-card p-6 space-y-3 text-xs shadow-xl">
            <h3 className="text-sm font-semibold text-foreground">Pin Parameter (Hide from LLM)</h3>
            <p className="text-muted-foreground">
              Pinned parameters are injected by the runtime and stripped from the LLM tool schema so the model cannot spoof them.
            </p>
            <select
              value={pinParamName}
              onChange={(e) => setPinParamName(e.target.value)}
              className="w-full rounded-field border border-border bg-background px-2.5 py-1.5 font-mono"
            >
              {(bindings[pinModalIdx]?.exposed_param_names || []).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              value={pinParamVal}
              onChange={(e) => setPinParamVal(e.target.value)}
              placeholder="e.g. {{ session.customer_id }}"
              className="w-full rounded-field border border-border bg-background px-2.5 py-1.5 font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPinModalIdx(null)}
                className="rounded-field border border-border px-3 py-1.5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!pinParamName) return;
                  const next = [...bindings];
                  const cur = next[pinModalIdx];
                  next[pinModalIdx] = {
                    ...cur,
                    agent_locked_inputs: {
                      ...(cur.agent_locked_inputs || {}),
                      [pinParamName]: pinParamVal,
                    },
                  };
                  setBindings(next);
                  setPinModalIdx(null);
                }}
                className="rounded-field bg-primary px-3 py-1.5 font-semibold text-primary-foreground cursor-pointer"
              >
                Pin Value
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Popout Create/Edit Drawers for Tools, Node Configs & Context Resources (no page switch) */}
      <StudioV2ToolDrawer
        open={Boolean(editingToolId) || createToolOpen}
        onClose={() => {
          setEditingToolId(null);
          setCreateToolOpen(false);
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'v2-tools'] });
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
        }}
        toolId={editingToolId}
        resources={allResourcesQuery.data?.items ?? runnableResQuery.data?.items ?? []}
        categories={drawerToolsMetaQuery.data?.categories ?? []}
        isAdmin={isAdmin}
        customerId={selectedCustomerId}
      />
      <StudioContextResourceDrawer
        open={contextResDrawer.open}
        onClose={() => {
          setContextResDrawer({ open: false, editId: null });
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
        }}
        customerId={selectedCustomerId}
        editResourceId={contextResDrawer.editId}
        onSaved={(saved) => {
          setResourceBindings((prev) => {
            if (prev.some((x) => x.resource_id === saved.id)) {
              return prev.map((x) =>
                x.resource_id === saved.id ? { ...x, name: saved.name, uri: saved.uri } : x,
              );
            }
            return [
              ...prev,
              {
                resource_id: saved.id,
                uri: saved.uri,
                name: saved.name,
                source_type: saved.source_type,
                attach_mode: 'ALWAYS_ATTACH',
                is_enabled: true,
              },
            ];
          });
        }}
      />
      <StudioResourceDrawer
        open={Boolean(editingResourceId)}
        onClose={() => {
          setEditingResourceId(null);
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'resources'] });
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
        }}
        resourceId={editingResourceId}
        baseTools={drawerToolsMetaQuery.data?.base_tools ?? []}
        categories={drawerToolsMetaQuery.data?.categories ?? []}
        customerId={selectedCustomerId}
      />
      {activeGraphTrace && (
        <RunVisualizerModal
          agentTrace={activeGraphTrace}
          isOpen
          onClose={() => setActiveGraphTrace(null)}
        />
      )}
    </>
  );
}

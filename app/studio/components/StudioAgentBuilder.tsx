'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Loader2,
  Lock,
  PauseCircle,
  Pencil,
  Pin,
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
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';
import StudioResourceDrawer from './StudioResourceDrawer';
import StudioV2ToolDrawer from './StudioV2ToolDrawer';
import type {
  AgentReasoningStep,
  AgentToolBindingInput,
  ReasoningStrategy,
} from '@/lib/types/studio';

interface LocalBinding extends AgentToolBindingInput {
  display_name: string;
  display_slug: string;
  description?: string | null;
  category_label?: string | null;
  author_name?: string | null;
  tool_hitl_policy: string;
  exposed_param_names: string[];
  sla_unit: 'sec' | 'min' | 'hr';
  sla_display: string;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  steps?: AgentReasoningStep[];
  status?: 'COMPLETED' | 'PAUSED_HITL';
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pinModalIdx, setPinModalIdx] = useState<number | null>(null);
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

  const agentQuery = useQuery(studioQueries.agentDetail(agentId, selectedCustomerId));
  const v2ToolsQuery = useQuery(studioQueries.v2Tools({ customerId: selectedCustomerId }));
  const runnableResQuery = useQuery(
    studioQueries.resources({ customerId: selectedCustomerId, resourceMode: 'RUNNABLE' }),
  );
  // Lazily load drawer metadata only when popping out the Edit Tool / Resource slide-over
  const editDrawerOpen = Boolean(editingToolId || editingResourceId);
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
          is_enabled: b.is_enabled,
          display_name: b.target_name,
          display_slug: b.target_slug,
          description: b.target_description,
          category_label: b.category_label,
          author_name: b.author_name,
          tool_hitl_policy: b.tool_hitl_policy,
          exposed_param_names: b.exposed_param_names || [],
          sla_unit,
          sla_display,
        };
      }),
    );
  }, [isEdit, agentQuery.data]);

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
        { role: 'assistant', text: res.final_answer, steps: res.steps, status: res.status },
      ]);
      setTestInput('');
    },
    onError: (err: any) => setErrorMsg(err?.message || 'Test run failed'),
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
  const availableResources = (runnableResQuery.data?.items ?? []).filter(
    (r) => !attachedKeys.has(`TENANT_RESOURCE:${r.id}`),
  );
  const llmProfiles: Array<{ id: string; name?: string; model?: string }> = Array.isArray(profilesQuery.data)
    ? profilesQuery.data
    : (profilesQuery.data as any)?.profiles || (profilesQuery.data as any)?.items || [];

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-3">
          <Link
            href="/studio/agents"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Agents
          </Link>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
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
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> {saveNotice}
            </span>
          )}
          <button
            type="button"
            disabled={!name.trim() || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
          >
            {saveMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Agent
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          {errorMsg}
        </div>
      )}

      {/* Split Screen: Left Config / Right Live Test Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT PANEL: Agent Configuration */}
        <div className="lg:col-span-7 space-y-5 rounded-2xl border border-border bg-card p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Agent Name *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Support Triage Agent"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Model Profile</label>
              <select
                value={modelProfileId}
                onChange={(e) => setModelProfileId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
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
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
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
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <Undo2 className="h-3 w-3" /> Undo AI Draft
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAiDraftOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  {instructions.trim() ? 'Refine with AI' : 'Draft with AI'}
                </button>
              </div>
            </div>

            {aiDraftOpen && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-2.5 space-y-2">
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
                    className="flex-1 min-w-[200px] rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                  />
                  <button
                    type="button"
                    disabled={draftInstructionsMutation.isPending}
                    onClick={() => draftInstructionsMutation.mutate()}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                  >
                    {draftInstructionsMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {instructions.trim() ? 'Refine' : 'Generate'}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Uses the selected Model Profile and your {bindings.length} attached tool{bindings.length === 1 ? '' : 's'} to write tailored instructions.
                </p>
              </div>
            )}

            {aiDraftNotice && (
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> {aiDraftNotice}
              </div>
            )}

            <textarea
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Describe the Agent's goal, tone, and rules for choosing tools..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-border bg-muted/20 p-3 text-xs">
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
                <div className="text-[11px] text-muted-foreground">Last {memoryWindowTurns} turns</div>
              </div>
              <input
                type="checkbox"
                checked={memoryEnabled}
                onChange={(e) => setMemoryEnabled(e.target.checked)}
                className="h-4 w-4 accent-primary cursor-pointer"
              />
            </div>
          </div>

          {/* Attached Tools & Resources */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-foreground">
                  Attached Tools &amp; Runnable Resources ({bindings.length})
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  The model autonomously chooses from these tools and extracts exposed parameters at runtime.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/50 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Tool / Resource
              </button>
            </div>

            {bindings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No tools attached yet. Click <strong>+ Add Tool / Resource</strong> to equip this Agent.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bindings.map((b, idx) => {
                  const isLockedByAdmin = b.tool_hitl_policy === 'ADMIN_REQUIRED';
                  const pinnedKeys = Object.keys(b.agent_locked_inputs || {});
                  return (
                    <div
                      key={`${b.target_type}:${b.target_id}`}
                      className="rounded-xl border border-border bg-background p-3.5 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Wrench className="h-3.5 w-3.5 text-primary" />
                          <span className="font-semibold text-foreground">{b.display_name}</span>
                          {b.pinned_version_number && (
                            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                              v{b.pinned_version_number}
                            </span>
                          )}
                          {b.category_label && (
                            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                              {b.category_label}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(b.target_type === 'TENANT_TOOL' || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (b.target_type === 'TENANT_TOOL') {
                                  setEditingToolId(b.target_id);
                                } else {
                                  setEditingResourceId(b.target_id);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted cursor-pointer"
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

                      {/* LLM-filled vs Pinned Params */}
                      {b.exposed_param_names.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-muted-foreground">Params:</span>
                          {b.exposed_param_names.map((p) => {
                            const isPinned = pinnedKeys.includes(p);
                            return (
                              <span
                                key={p}
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                                  isPinned
                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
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
                            className="text-[11px] font-medium text-primary hover:underline cursor-pointer ml-1"
                          >
                            Pin param…
                          </button>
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
                              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                                <Lock className="h-3 w-3" /> Locked by Tenant Admin
                              </span>
                            )}
                          </span>
                        </label>

                        {(isLockedByAdmin || b.require_hitl) && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">SLA:</span>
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Live Interactive Agent Test Runner */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-border bg-card p-5 min-h-[520px]">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Live Agent Test Runner</h2>
                <p className="text-[11px] text-muted-foreground">
                  {isEdit ? 'Test autonomous tool selection & HITL pauses' : 'Save Agent to enable live testing'}
                </p>
              </div>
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

            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {turns.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Send a test prompt below to inspect the Agent&apos;s reasoning steps, tool calls, and HITL pause triggers.
                </div>
              ) : (
                turns.map((turn, i) => (
                  <div key={i} className="space-y-2 text-xs">
                    {turn.role === 'user' ? (
                      <div className="ml-8 rounded-xl border border-border bg-primary/10 px-3 py-2 text-foreground">
                        {turn.text}
                      </div>
                    ) : (
                      <div className="mr-4 space-y-2">
                        {turn.steps && turn.steps.length > 0 && (
                          <div className="rounded-xl border border-border bg-muted/30 p-2.5 space-y-1.5 font-mono text-[11px]">
                            {turn.steps.map((st) => (
                              <div key={st.iteration} className="flex items-start gap-1.5">
                                {st.status === 'PAUSED_HITL' ? (
                                  <PauseCircle className="h-3.5 w-3.5 shrink-0 text-amber-500 mt-0.5" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500 mt-0.5" />
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold">
                                      Step {st.iteration} · {st.tool_slug || 'reason'}
                                    </span>
                                    {st.tool_slug &&
                                      (() => {
                                        const matched = bindings.find(
                                          (b) =>
                                            b.display_slug === st.tool_slug &&
                                            (b.target_type === 'TENANT_TOOL' || isAdmin),
                                        );
                                        if (!matched) return null;
                                        return (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (matched.target_type === 'TENANT_TOOL') {
                                                setEditingToolId(matched.target_id);
                                              } else {
                                                setEditingResourceId(matched.target_id);
                                              }
                                            }}
                                            className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-primary hover:underline cursor-pointer shrink-0"
                                          >
                                            <Pencil className="h-2.5 w-2.5" /> Edit tool
                                          </button>
                                        );
                                      })()}
                                  </div>
                                  <div className="text-muted-foreground">{st.observation}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="rounded-xl border border-border bg-background px-3 py-2 text-foreground">
                          {turn.text}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            className="mt-4 flex gap-2 border-t border-border pt-3"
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
              className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!isEdit || !testInput.trim() || testMutation.isPending}
              className="inline-flex items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
            >
              {testMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
        </div>
      </div>

      {/* Tool & Runnable Resource Picker Drawer */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
        >
          <div className="flex h-full w-full md:w-1/2 flex-col border-l border-border bg-card p-5 shadow-2xl space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Attach Tools &amp; Runnable Resources</h3>
                <p className="text-xs text-muted-foreground">
                  Shows Description, Category, Author, Version &amp; HITL policy.
                </p>
              </div>
              <button type="button" onClick={() => setPickerOpen(false)} className="rounded p-1 hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase">Versioned Tools (Tier 2)</div>
              {availableTools.length === 0 ? (
                <p className="text-xs text-muted-foreground">No unattached Tier-2 Tools available.</p>
              ) : (
                availableTools.map((t) => (
                  <div key={t.id} className="rounded-xl border border-border bg-background p-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">{t.name}</span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                          v{t.active_version_number}
                        </span>
                        {t.category_label && (
                          <span className="rounded-full border border-border px-2 py-0.5 text-[11px]">
                            {t.category_label}
                          </span>
                        )}
                        {t.hitl_policy === 'ADMIN_REQUIRED' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 font-medium">
                            <ShieldAlert className="h-3 w-3" /> HITL
                          </span>
                        )}
                      </div>
                      {t.description && <p className="text-muted-foreground">{t.description}</p>}
                      <div className="text-[11px] text-muted-foreground">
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
                            sla_unit: 'min',
                            sla_display: String(Math.round((t.default_sla_seconds || 1800) / 60)),
                          },
                        ]);
                      }}
                      className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
                    >
                      Attach
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase">Runnable Resources (Tier 1)</div>
              {availableResources.length === 0 ? (
                <p className="text-xs text-muted-foreground">No unattached Runnable Resources available.</p>
              ) : (
                availableResources.map((r) => (
                  <div key={r.id} className="rounded-xl border border-border bg-background p-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-foreground">{r.name}</div>
                      {r.description && <p className="text-muted-foreground">{r.description}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBindings((prev) => [
                          ...prev,
                          {
                            target_type: 'TENANT_RESOURCE',
                            target_id: r.id,
                            agent_locked_inputs: {},
                            require_hitl: false,
                            is_enabled: true,
                            display_name: r.name,
                            display_slug: r.slug,
                            description: r.description,
                            category_label: r.category_label,
                            tool_hitl_policy: 'OPTIONAL',
                            exposed_param_names: [],
                            sla_unit: 'min',
                            sla_display: '30',
                          },
                        ]);
                      }}
                      className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
                    >
                      Attach
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pin Parameter Mini-Modal */}
      {pinModalIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinModalIdx(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 space-y-3 text-xs shadow-xl">
            <h3 className="text-sm font-semibold text-foreground">Pin Parameter (Hide from LLM)</h3>
            <p className="text-muted-foreground">
              Pinned parameters are injected by the runtime and stripped from the LLM tool schema so the model cannot spoof them.
            </p>
            <select
              value={pinParamName}
              onChange={(e) => setPinParamName(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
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
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPinModalIdx(null)}
                className="rounded-lg border border-border px-3 py-1.5 cursor-pointer"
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
                className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground cursor-pointer"
              >
                Pin Value
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Popout Edit Drawers for Attached Tools & Resources (no page switch during testing) */}
      <StudioV2ToolDrawer
        open={Boolean(editingToolId)}
        onClose={() => {
          setEditingToolId(null);
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'v2-tools'] });
          queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'agent-detail'] });
        }}
        toolId={editingToolId}
        resources={allResourcesQuery.data?.items ?? runnableResQuery.data?.items ?? []}
        categories={drawerToolsMetaQuery.data?.categories ?? []}
        isAdmin={isAdmin}
        customerId={selectedCustomerId}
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
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, HelpCircle, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { api } from '@/lib/api';

export function HelpHint({ title, text }: { title: string; text: string }) {
  return (
    <span className="relative inline-flex items-center group">
      <button
        type="button"
        aria-label={`Help: ${title}`}
        className="inline-flex items-center justify-center text-muted-foreground hover:text-primary focus:text-primary focus:outline-none cursor-help"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 z-50 w-64 rounded-field border border-outline-variant bg-surface-container-high px-2.5 py-2 text-[11px] font-normal leading-snug text-foreground shadow-lg"
      >
        <span className="block font-semibold mb-0.5">{title}</span>
        <span className="block text-muted-foreground">{text}</span>
      </span>
    </span>
  );
}

interface StudioMcpRuntimeLimitsCardProps {
  customerId?: string | null;
  isSystemAdmin: boolean;
  canManage: boolean;
}

export default function StudioMcpRuntimeLimitsCard({
  customerId,
  isSystemAdmin,
  canManage,
}: StudioMcpRuntimeLimitsCardProps) {
  const queryClient = useQueryClient();
  const hasSpecificTenant = Boolean(customerId && customerId !== 'all');
  const queryKey = ['studio', 'mcp-runtime-limits', hasSpecificTenant ? customerId : 'platform'];

  const limitsQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.getMcpRuntimeLimits(customerId, signal),
    enabled: canManage,
  });

  const data = limitsQuery.data;

  // Platform inputs (editable by System Admin when viewing all or inline in Platform section)
  const [platObs, setPlatObs] = useState<string>('2000');
  const [platCeiling, setPlatCeiling] = useState<string>('100000');
  const [platDesc, setPlatDesc] = useState<string>('1000');

  // Tenant override inputs (empty string = inherit platform default)
  const [tenantObs, setTenantObs] = useState<string>('');
  const [tenantDesc, setTenantDesc] = useState<string>('');

  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setPlatObs(String(data.observation.platform_default));
    setPlatCeiling(String(data.observation.platform_ceiling));
    setPlatDesc(String(data.description.platform_default));
    setTenantObs(data.observation.tenant_override != null ? String(data.observation.tenant_override) : '');
    setTenantDesc(data.description.tenant_override != null ? String(data.description.tenant_override) : '');
  }, [data]);

  const savePlatformMut = useMutation({
    mutationFn: () =>
      api.updateMcpRuntimeLimits({
        scope: 'platform',
        customer_id: hasSpecificTenant ? customerId : undefined,
        observation_max_chars: Number(platObs),
        observation_ceiling_chars: Number(platCeiling),
        description_max_chars: Number(platDesc),
      }),
    onSuccess: () => {
      setFeedback({ kind: 'success', msg: 'Platform defaults saved. Cache refreshed.' });
      queryClient.invalidateQueries({ queryKey: ['studio', 'mcp-runtime-limits'] });
    },
    onError: (err: any) => setFeedback({ kind: 'error', msg: err?.message || 'Failed to save platform limits.' }),
  });

  const saveTenantMut = useMutation({
    mutationFn: (overridePayload?: { observation_max_chars?: number | null; description_max_chars?: number | null }) =>
      api.updateMcpRuntimeLimits({
        scope: 'tenant',
        customer_id: customerId,
        observation_max_chars:
          overridePayload && 'observation_max_chars' in overridePayload
            ? overridePayload.observation_max_chars
            : tenantObs.trim() === ''
              ? null
              : Number(tenantObs),
        description_max_chars:
          overridePayload && 'description_max_chars' in overridePayload
            ? overridePayload.description_max_chars
            : tenantDesc.trim() === ''
              ? null
              : Number(tenantDesc),
      }),
    onSuccess: () => {
      setFeedback({ kind: 'success', msg: 'Tenant overrides saved. Cache refreshed.' });
      queryClient.invalidateQueries({ queryKey: ['studio', 'mcp-runtime-limits'] });
    },
    onError: (err: any) => setFeedback({ kind: 'error', msg: err?.message || 'Failed to save tenant overrides.' }),
  });

  if (!canManage) return null;

  const obs = data?.observation;
  const desc = data?.description;
  const obsBounds = data?.bounds?.observation_max_chars ?? { min: 500, max: 100000 };
  const descBounds = data?.bounds?.description_max_chars ?? { min: 200, max: 10000 };

  const sourceLabel = (src?: string) =>
    src === 'tenant' ? 'Tenant override' : src === 'agent' ? 'Agent override' : 'Platform default';

  return (
    <section className="rounded-card border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
            <SlidersHorizontal className="h-4 w-4 text-primary" />
            MCP Runtime Limits
            <HelpHint
              title="How these limits work"
              text="Controls how much text from external MCP servers is sent to the LLM. Higher limits let tools return more data (e.g., more emails), but increase token cost and prompt-injection exposure. Overrides follow Platform → Tenant → Agent, never exceeding the Hard Ceiling."
            />
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Cached in Redis + memory. Precedence:{' '}
            <span className="font-mono text-foreground">
              min(Agent → Tenant → Platform, Ceiling)
            </span>
            . Agent-level overrides live on each bound MCP tool inside Agent Builder.
          </p>
        </div>

        {obs && desc && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2 py-1 rounded-field border border-outline-variant/60 bg-surface-container font-mono">
              Output: <strong>{obs.effective.toLocaleString()}</strong> chars ({sourceLabel(obs.source)})
            </span>
            {obs.capped_by_ceiling && (
              <span className="px-2 py-1 rounded-field border border-warning/50 bg-warning/10 text-warning font-semibold">
                Capped at ceiling ({obs.platform_ceiling.toLocaleString()})
              </span>
            )}
            <span className="px-2 py-1 rounded-field border border-outline-variant/60 bg-surface-container font-mono">
              Desc: <strong>{desc.effective.toLocaleString()}</strong> chars ({sourceLabel(desc.source)})
            </span>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`text-xs font-medium px-3 py-1.5 rounded-field border ${
            feedback.kind === 'success'
              ? 'border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400'
              : 'border-error/40 bg-error/10 text-error'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {limitsQuery.isLoading ? (
        <div className="text-xs text-muted-foreground py-2">Loading runtime limits…</div>
      ) : limitsQuery.isError ? (
        <div className="text-xs text-error py-2">
          Failed to load MCP runtime limits.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          {/* Platform Default & Ceiling */}
          <div className="rounded-field border border-outline-variant/50 bg-surface-container/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Platform Defaults &amp; Ceiling
              </span>
              {!isSystemAdmin && (
                <span className="text-[11px] text-muted-foreground">Read-only (System Admin)</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  Output Max Chars
                  <HelpHint
                    title="Output Max Chars"
                    text="Max characters kept from an MCP tool's response before passing it to the LLM (default 2,000). Raise if tools like Gmail or search get cut off mid-list. Lower to save tokens and reduce prompt-injection risk."
                  />
                </span>
                <input
                  type="number"
                  disabled={!isSystemAdmin}
                  min={obsBounds.min}
                  max={obsBounds.max}
                  step={500}
                  value={platObs}
                  onChange={(e) => setPlatObs(e.target.value)}
                  className="w-full rounded-field border border-outline-variant/60 bg-background px-2.5 py-1.5 text-xs font-mono disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  Hard Ceiling
                  <HelpHint
                    title="Hard Ceiling"
                    text="Upper safety limit (System Admin only). Neither Tenant overrides nor Agent overrides can send more than this many characters to the LLM, even if a higher number is saved."
                  />
                </span>
                <input
                  type="number"
                  disabled={!isSystemAdmin}
                  min={obsBounds.min}
                  max={obsBounds.max}
                  step={1000}
                  value={platCeiling}
                  onChange={(e) => setPlatCeiling(e.target.value)}
                  className="w-full rounded-field border border-outline-variant/60 bg-background px-2.5 py-1.5 text-xs font-mono disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  Description Max Chars
                  <HelpHint
                    title="Description Max Chars"
                    text="Max characters kept from each external MCP tool's description when showing tools to the LLM (default 1,000). Applies at catalog/sync level—no Agent-level override."
                  />
                </span>
                <input
                  type="number"
                  disabled={!isSystemAdmin}
                  min={descBounds.min}
                  max={descBounds.max}
                  step={100}
                  value={platDesc}
                  onChange={(e) => setPlatDesc(e.target.value)}
                  className="w-full rounded-field border border-outline-variant/60 bg-background px-2.5 py-1.5 text-xs font-mono disabled:opacity-60"
                />
              </label>
            </div>

            {isSystemAdmin && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savePlatformMut.isPending}
                  onClick={() => {
                    setFeedback(null);
                    savePlatformMut.mutate();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {savePlatformMut.isPending ? 'Saving…' : 'Save Platform Defaults'}
                </button>
              </div>
            )}
          </div>

          {/* Tenant Override */}
          <div className="rounded-field border border-outline-variant/50 bg-surface-container/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Tenant Override
              </span>
              {!hasSpecificTenant && !data?.customer_id && (
                <span className="text-[11px] text-muted-foreground">
                  Select a tenant in the top bar to override
                </span>
              )}
            </div>

            {data?.customer_id ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        Output Max Chars
                        <HelpHint
                          title="Tenant Output Override"
                          text="Leave empty to inherit the Platform default. When set, applies to all agents in this tenant unless an individual agent overrides it. Still capped by the Hard Ceiling."
                        />
                      </span>
                      {obs?.tenant_override != null && (
                        <button
                          type="button"
                          onClick={() => {
                            setTenantObs('');
                            setFeedback(null);
                            saveTenantMut.mutate({ observation_max_chars: null });
                          }}
                          className="inline-flex items-center gap-0.5 text-[10px] text-primary hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-2.5 w-2.5" /> Use platform default
                        </button>
                      )}
                    </span>
                    <input
                      type="number"
                      min={obsBounds.min}
                      max={obsBounds.max}
                      step={500}
                      value={tenantObs}
                      placeholder={`Inherit (${obs?.platform_default ?? 2000})`}
                      onChange={(e) => setTenantObs(e.target.value)}
                      className="w-full rounded-field border border-outline-variant/60 bg-background px-2.5 py-1.5 text-xs font-mono"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        Description Max Chars
                        <HelpHint
                          title="Tenant Description Override"
                          text="Leave empty to inherit the Platform default. Controls how much of each external MCP tool's description is kept when listing tools for this tenant."
                        />
                      </span>
                      {desc?.tenant_override != null && (
                        <button
                          type="button"
                          onClick={() => {
                            setTenantDesc('');
                            setFeedback(null);
                            saveTenantMut.mutate({ description_max_chars: null });
                          }}
                          className="inline-flex items-center gap-0.5 text-[10px] text-primary hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-2.5 w-2.5" /> Use platform default
                        </button>
                      )}
                    </span>
                    <input
                      type="number"
                      min={descBounds.min}
                      max={descBounds.max}
                      step={100}
                      value={tenantDesc}
                      placeholder={`Inherit (${desc?.platform_default ?? 1000})`}
                      onChange={(e) => setTenantDesc(e.target.value)}
                      className="w-full rounded-field border border-outline-variant/60 bg-background px-2.5 py-1.5 text-xs font-mono"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={saveTenantMut.isPending}
                    onClick={() => {
                      setFeedback(null);
                      saveTenantMut.mutate(undefined);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-field border border-primary/40 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {saveTenantMut.isPending ? 'Saving…' : 'Save Tenant Override'}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground py-3">
                Showing platform-wide defaults. Switch to a specific tenant to set tenant-level overrides.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

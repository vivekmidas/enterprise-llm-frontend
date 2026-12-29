'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  CheckCircle2,
  Link2,
  LogOut,
  Mail,
  Send,
  ShieldAlert,
  Sparkles,
  Unlink,
} from 'lucide-react';
import { api } from '@/lib/api';
import { authQueries } from '@/lib/queries/auth';
import { studioQueries } from '@/lib/queries/studio';
import { Button } from '@components/ui/button';
import { Badge } from '@components/ui/badge';
import { Card } from '@components/ui/card';
import { EmptyState } from '@components/ui/empty-state';
import { Snackbar, type SnackbarSeverity } from '@components/ui/snackbar';
import FormattedMarkdown from '@/app/components/FormattedMarkdown';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant' | 'system';
  agentName?: string;
  text: string;
  needsOAuth?: { serverId: string; serverName: string }[];
  latencyMs?: number | null;
}

export default function UserHomePage() {
  const queryClient = useQueryClient();
  const [hours, setHours] = useState<number>(24);
  const { data: user } = useQuery(authQueries.me());
  const {
    data: agentsData,
    isLoading: agentsLoading,
    error: agentsError,
  } = useQuery(studioQueries.myAgents(hours));

  const agents = agentsData?.items ?? [];
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [sessionIdsByAgent, setSessionIdsByAgent] = useState<Record<string, string>>({});
  const [prompt, setPrompt] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [connectingServerId, setConnectingServerId] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: SnackbarSeverity;
  }>({ open: false, message: '', severity: 'info' });
  const popupRef = useRef<Window | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const activeAgentIdRef = useRef<string | null>(null);

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? null,
    [agents, selectedAgentId],
  );

  useEffect(() => {
    activeAgentIdRef.current = selectedAgent?.id ?? null;
  }, [selectedAgent?.id]);

  // Reset the right-hand runner pane whenever an agent card is clicked.
  const handleSelectAgent = (agentId: string) => {
    activeAgentIdRef.current = agentId;
    setSelectedAgentId(agentId);
    setTurns([]);
    setPrompt('');
  };

  // Refresh user's OAuth connection status when the OAuth popup finishes.
  useEffect(() => {
    const invalidate = () =>
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'my-agents'] });
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'MCP_OAUTH_CONNECTED' && typeof event.data?.serverId === 'string') {
        const ok = event.data.status === 'connected';
        popupRef.current = null;
        setConnectingServerId(null);
        invalidate();
        setSnackbar({
          open: true,
          message: ok
            ? event.data.message || 'Account connected successfully.'
            : event.data.message || 'OAuth authorization failed.',
          severity: ok ? 'success' : 'error',
        });
      }
    };
    const onFocus = () => {
      if (popupRef.current && popupRef.current.closed) {
        popupRef.current = null;
        setConnectingServerId(null);
        invalidate();
      }
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('focus', onFocus);
    };
  }, [queryClient]);

  const connectMutation = useMutation({
    mutationFn: (serverId: string) => api.authorizeMyMcpServerOAuth(serverId),
    onSuccess: (res, serverId) => {
      setConnectingServerId(serverId);
      const popup = window.open(
        res.authorize_url,
        'mcp_oauth_popup',
        'width=560,height=700,menubar=no,toolbar=no,status=no',
      );
      popupRef.current = popup;
      if (!popup) {
        setConnectingServerId(null);
        setSnackbar({
          open: true,
          message: 'Popup blocked. Please allow popups and try again.',
          severity: 'warning',
        });
      }
    },
    onError: (err: any) => {
      setConnectingServerId(null);
      setSnackbar({
        open: true,
        message: err?.message || 'Failed to start account connection.',
        severity: 'error',
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (serverId: string) => api.disconnectMyMcpServerOAuth(serverId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'my-agents'] });
      setSnackbar({ open: true, message: 'Account disconnected.', severity: 'info' });
    },
    onError: (err: any) => {
      setSnackbar({
        open: true,
        message: err?.message || 'Failed to disconnect account.',
        severity: 'error',
      });
    },
  });

  const invokeMutation = useMutation({
    mutationFn: ({ agentId, message }: { agentId: string; message: string }) =>
      api.invokeStudioAgent(agentId, {
        message,
        session_id: sessionIdsByAgent[agentId],
      }),
    onSuccess: (res, vars) => {
      if (res.session_id) {
        setSessionIdsByAgent((prev) => ({ ...prev, [vars.agentId]: res.session_id! }));
      }
      // Refresh OAuth status and recent runs after execution regardless of current selection.
      queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'my-agents'] });
      if (activeAgentIdRef.current !== vars.agentId) return;
      const agent = agents.find((a) => a.id === vars.agentId);
      const answer =
        res.final_answer?.trim() ||
        `Agent finished with status "${res.status}" (no text response).`;
      setTurns((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          agentName: agent?.name,
          text: answer,
          latencyMs: res.latency_ms,
        },
      ]);
    },
    onError: (err: any, vars) => {
      if (activeAgentIdRef.current !== vars.agentId) return;
      const agent = agents.find((a) => a.id === vars.agentId);
      setTurns((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'system',
          agentName: agent?.name,
          text: err?.message || 'Could not run this agent. Please try again.',
        },
      ]);
    },
  });

  // Keep the latest message visible inside the bounded execution panel.
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || (turns.length === 0 && !invokeMutation.isPending)) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [turns, invokeMutation.isPending]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      queryClient.clear();
      window.location.href = '/login';
    }
  };

  // Match an agent by keyword when the user types e.g. "gmail"
  const resolveTargetAgent = (text: string) => {
    const lower = text.toLowerCase();
    const keywordMatch = agents.find((a) => {
      const haystack = `${a.name} ${a.description || ''} ${a.oauth_requirements
        .map((r) => `${r.server_name} ${r.server_slug}`)
        .join(' ')}`.toLowerCase();
      return (
        (lower.includes('gmail') || lower.includes('mail') || lower.includes('email')) &&
        (haystack.includes('gmail') || haystack.includes('mail'))
      );
    });
    return keywordMatch ?? selectedAgent;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;

    const target = resolveTargetAgent(trimmed);
    if (!target) {
      setSnackbar({
        open: true,
        message: 'No enabled agents are available for your account yet.',
        severity: 'warning',
      });
      return;
    }

    const isSwitchingAgent = target.id !== selectedAgent?.id;
    activeAgentIdRef.current = target.id;
    setSelectedAgentId(target.id);
    setTurns((prev) => [
      ...(isSwitchingAgent ? [] : prev),
      { id: `u_${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setPrompt('');

    const missingOAuth = target.oauth_requirements.filter((r) => r.status !== 'connected');
    if (missingOAuth.length > 0) {
      setTurns((prev) => [
        ...prev,
        {
          id: `s_${Date.now()}`,
          role: 'system',
          agentName: target.name,
          text: `Before running ${target.name}, please connect your ${missingOAuth
            .map((r) => r.server_name)
            .join(', ')} account so the agent can access your data securely.`,
          needsOAuth: missingOAuth.map((r) => ({
            serverId: r.server_id,
            serverName: r.server_name,
          })),
        },
      ]);
      return;
    }

    invokeMutation.mutate({ agentId: target.id, message: trimmed });
  };

  return (
    <main
      id="main-content"
      className="min-h-[calc(100dvh-4rem)] lg:h-[calc(100dvh-4rem)] lg:overflow-hidden flex flex-col bg-background text-foreground"
    >
      <Snackbar
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        autoHideDuration={5000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
      />

      <div className="mx-auto w-full max-w-6xl px-6 py-8 flex-1 min-h-0 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div>
            <h1 className="type-headline-small flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-primary" aria-hidden="true" />
              My AI Agents
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Signed in as <span className="font-medium text-foreground">{user?.name || user?.email_id || 'User'}</span>
              {user?.email_id ? ` (${user.email_id})` : ''}. Connect your personal accounts to run agents on your own data.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-6 flex-1 min-h-0 items-stretch">
          {/* Left column: Available agents, per-user OAuth status & recent runs */}
          <section
            className="lg:col-span-5 min-h-0 lg:overflow-y-auto space-y-3 lg:pr-1"
            aria-label="Available agents"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Available Agents ({agents.length})
              </h2>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>Window</span>
                <select
                  aria-label="Filter recent runs by hours"
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                  className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value={1}>Last 1h</option>
                  <option value={6}>Last 6h</option>
                  <option value={24}>Last 24h</option>
                  <option value={168}>Last 7d</option>
                </select>
              </label>
            </div>

            {agentsLoading && (
              <Card className="p-6 text-sm text-muted-foreground">Loading your agents…</Card>
            )}

            {agentsError && (
              <Card className="p-6 text-sm text-destructive">
                Failed to load available agents. Please refresh the page.
              </Card>
            )}

            {!agentsLoading && !agentsError && agents.length === 0 && (
              <EmptyState
                icon={<Bot className="h-6 w-6" aria-hidden="true" />}
                title="No agents available yet"
                description="Ask your tenant administrator to enable an agent for your workspace."
              />
            )}

            {agents.map((agent) => {
              const isSelected = selectedAgent?.id === agent.id;
              return (
                <Card
                  key={agent.id}
                  onClick={() => handleSelectAgent(agent.id)}
                  className={`p-4 cursor-pointer transition-colors border ${
                    isSelected ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                        <h3 className="font-semibold text-sm truncate">{agent.name}</h3>
                      </div>
                      {agent.description && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {agent.description}
                        </p>
                      )}
                    </div>
                    <Badge variant={agent.ready ? 'success' : 'warning'} className="shrink-0">
                      {agent.ready ? 'Ready' : 'Auth needed'}
                    </Badge>
                  </div>

                  {agent.oauth_requirements.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-border space-y-2">
                      {agent.oauth_requirements.map((req) => {
                        const connected = req.status === 'connected';
                        const isBusy =
                          connectingServerId === req.server_id ||
                          (connectMutation.isPending && connectMutation.variables === req.server_id) ||
                          (disconnectMutation.isPending && disconnectMutation.variables === req.server_id);
                        return (
                          <div
                            key={req.server_id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {connected ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                              ) : (
                                <ShieldAlert className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                              )}
                              <span className="font-medium">{req.server_name}:</span>
                              <span className="text-muted-foreground truncate">
                                {connected
                                  ? req.connected_email || 'Connected'
                                  : req.status === 'needs_reauth'
                                    ? 'Needs reconnect'
                                    : 'Not connected'}
                              </span>
                            </div>

                            {connected ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => disconnectMutation.mutate(req.server_id)}
                              >
                                <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                                Disconnect
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => connectMutation.mutate(req.server_id)}
                              >
                                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                                {isBusy ? 'Opening…' : `Connect ${req.server_name}`}
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {/* Caller's recent runs for this agent in the selected hour window */}
                  <div className="mt-3 pt-2.5 border-t border-border text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>
                        Your runs ({hours >= 24 && hours % 24 === 0 ? `${hours / 24}d` : `${hours}h`}):{' '}
                        <span className="font-medium text-foreground">{agent.run_count}</span>
                      </span>
                      {agent.last_run_status && (
                        <Badge
                          variant={
                            agent.last_run_status === 'completed'
                              ? 'success'
                              : agent.last_run_status === 'failed'
                                ? 'error'
                                : 'secondary'
                          }
                        >
                          {agent.last_run_status}
                        </Badge>
                      )}
                    </div>
                    {agent.recent_runs.length > 0 && (
                      <ul className="space-y-1">
                        {agent.recent_runs.slice(0, 3).map((run) => (
                          <li
                            key={run.id}
                            className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground"
                          >
                            <span className="truncate">
                              {run.started_at ? new Date(run.started_at).toLocaleString() : '—'}
                            </span>
                            <span className="shrink-0 flex items-center gap-1.5">
                              <span
                                className={
                                  run.status === 'completed'
                                    ? 'text-emerald-600 font-medium'
                                    : run.status === 'failed'
                                      ? 'text-destructive font-medium'
                                      : 'text-foreground font-medium'
                                }
                              >
                                {run.status}
                              </span>
                              <span>• {Math.round(run.latency_ms)} ms</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              );
            })}
          </section>

          {/* Right column: Simple prompt runner */}
          <section className="lg:col-span-7 flex flex-col min-h-0" aria-label="Agent runner">
            <Card className="p-5 flex flex-col flex-1 min-h-[460px] max-h-[calc(100dvh-6rem)] lg:min-h-0 lg:max-h-none overflow-hidden">
              <div className="pb-3 mb-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h2 className="text-sm font-semibold">
                    {selectedAgent ? selectedAgent.name : 'Select an agent'}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Type a request (for example, &quot;gmail&quot; or &quot;summarize my latest emails&quot;).
                  </p>
                </div>
                {selectedAgent && !selectedAgent.ready && (
                  <Badge variant="warning">Connect account to run</Badge>
                )}
              </div>

              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 space-y-3 overflow-y-auto mb-4 pr-1"
              >
                {turns.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 text-muted-foreground">
                    <Link2 className="h-8 w-8 mb-2 opacity-60" aria-hidden="true" />
                    <p className="text-sm font-medium text-foreground">Ready when you are</p>
                    <p className="text-xs mt-1 max-w-sm">
                      Runs use your signed-in account and personal OAuth connection — no setup parameters required.
                    </p>
                  </div>
                )}

                {turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`rounded-xl px-4 py-3 text-sm ${
                      turn.role === 'user'
                        ? 'bg-primary text-primary-foreground ml-auto max-w-[85%] whitespace-pre-wrap'
                        : turn.role === 'system'
                          ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-foreground max-w-[95%]'
                          : 'bg-muted text-foreground max-w-[95%]'
                    }`}
                  >
                    {turn.agentName && turn.role !== 'user' && (
                      <div className="text-[11px] font-semibold opacity-75 mb-1 flex items-center gap-2">
                        <span>{turn.agentName}</span>
                        {turn.latencyMs != null && <span>• {Math.round(turn.latencyMs)} ms</span>}
                      </div>
                    )}
                    {turn.role === 'user' ? (
                      <div>{turn.text}</div>
                    ) : (
                      <FormattedMarkdown content={turn.text} variant="bot" />
                    )}
                    {turn.needsOAuth && turn.needsOAuth.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {turn.needsOAuth.map((req) => (
                          <Button
                            key={req.serverId}
                            type="button"
                            size="sm"
                            disabled={connectingServerId === req.serverId || connectMutation.isPending}
                            onClick={() => connectMutation.mutate(req.serverId)}
                          >
                            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                            Connect {req.serverName}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {invokeMutation.isPending && invokeMutation.variables?.agentId === selectedAgent?.id && (
                  <div className="rounded-xl px-4 py-3 text-sm bg-muted text-muted-foreground max-w-[70%]">
                    Running {selectedAgent?.name || 'agent'}…
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-3 border-t border-border shrink-0">
                <label htmlFor="home-agent-prompt" className="sr-only">
                  Ask an agent
                </label>
                <input
                  id="home-agent-prompt"
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder='Try "gmail" to check your priority emails…'
                  className="flex-1 h-10 rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <Button
                  type="submit"
                  disabled={!prompt.trim() || invokeMutation.isPending || agents.length === 0}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Run
                </Button>
              </form>
            </Card>
          </section>
        </div>
      </div>
    </main>
  );
}

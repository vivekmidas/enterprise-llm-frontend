'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  Building2,
  ChevronDown,
  Menu,
  Plug,
  Plus,
  Search,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { studioQueries } from '@/lib/queries';
import { useStudio } from '../context/StudioContext';

interface StudioTopBarProps {
  onOpenMobileGovernance: () => void;
}

export default function StudioTopBar({ onOpenMobileGovernance }: StudioTopBarProps) {
  const router = useRouter();
  const {
    isSystemAdmin,
    isTenantAdmin,
    canCreate,
    selectedCustomerId,
    setSelectedCustomerId,
    customers,
    tenantName,
    tenantDomain,
  } = useStudio();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const createMenuRef = useRef<HTMLDivElement>(null);

  // Debounce global search input (250ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Keyboard shortcut: Cmd+K / Ctrl+K focuses search; Escape closes popovers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setCreateOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Outside click closes dropdowns
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setCreateOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const searchQuery = useQuery(studioQueries.search(debouncedQuery, selectedCustomerId));
  const searchData = searchQuery.data;
  const hasResults = Boolean(
    searchData &&
      (searchData.agents.length > 0 ||
        searchData.workflows.length > 0 ||
        searchData.tools.length > 0),
  );

  const cidParam =
    isSystemAdmin && selectedCustomerId && selectedCustomerId !== 'all'
      ? `&customer_id=${encodeURIComponent(selectedCustomerId)}`
      : '';

  const handleCreateNavigate = (path: string) => {
    setCreateOpen(false);
    router.push(path);
  };

  return (
    <header className="sticky top-16 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Mobile Admin Governance Trigger + Workspace / Tenant Scope */}
        <div className="flex items-center gap-2.5 min-w-0">
          {(isSystemAdmin || isTenantAdmin) && (
            <button
              type="button"
              onClick={onOpenMobileGovernance}
              className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open workspace governance menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}

          {isSystemAdmin ? (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <Building2 className="h-4 w-4 text-violet-600 shrink-0" />
              <label htmlFor="studio-tenant-selector" className="sr-only">
                Workspace tenant filter
              </label>
              <select
                id="studio-tenant-selector"
                aria-label="Workspace tenant filter"
                value={selectedCustomerId || 'all'}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCustomerId(val === 'all' ? null : val);
                }}
                className="bg-transparent text-xs sm:text-sm font-semibold text-slate-800 outline-none cursor-pointer max-w-[180px] sm:max-w-[240px]"
              >
                <option value="all">All Tenants</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.domain ? ` (${c.domain})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 min-w-0">
              <Building2 className="h-4 w-4 text-violet-600 shrink-0" />
              <div className="truncate">
                <span className="text-xs sm:text-sm font-semibold text-slate-800">
                  {tenantName || 'Workspace'}
                </span>
                {tenantDomain && (
                  <span className="hidden sm:inline text-xs text-slate-400 ml-1.5">
                    · {tenantDomain}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Center: Global Search (Cmd+K) */}
        <div ref={searchBoxRef} className="relative flex-1 min-w-[200px] max-w-md">
          <div className="relative flex items-center">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchInput}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search agents, workflows, tools..."
              aria-label="Search agents, workflows, and tools"
              className="w-full pl-9 pr-14 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-100 outline-none transition-all"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white border border-slate-200 rounded absolute right-2.5 pointer-events-none">
                ⌘K
              </kbd>
            )}
          </div>

          {searchOpen && debouncedQuery.length > 0 && (
            <div
              role="region"
              aria-label="Global search results"
              className="absolute left-0 right-0 top-full mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto"
            >
              {searchQuery.isPending ? (
                <div className="p-4 text-xs text-slate-500 text-center">Searching Studio...</div>
              ) : searchQuery.isError ? (
                <div className="p-4 text-xs text-rose-600 text-center">
                  Search failed. Please try again.
                </div>
              ) : !hasResults ? (
                <div className="p-4 text-xs text-slate-500 text-center">
                  No matching agents, workflows, or tools for &ldquo;{debouncedQuery}&rdquo;.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {searchData!.agents.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Agents
                      </div>
                      {searchData!.agents.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            router.push(`/studio/profile/${encodeURIComponent(item.id)}`);
                          }}
                          className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                        >
                          <Bot className="h-4 w-4 text-violet-600 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-800 truncate">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-xs text-slate-500 truncate">{item.description}</div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchData!.workflows.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Workflows
                      </div>
                      {searchData!.workflows.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            router.push(`/studio/profile/${encodeURIComponent(item.id)}`);
                          }}
                          className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                        >
                          <Workflow className="h-4 w-4 text-cyan-600 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-800 truncate">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-xs text-slate-500 truncate">{item.description}</div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchData!.tools.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Base Tools
                      </div>
                      {searchData!.tools.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            router.push(
                              `/studio/tools?subtab=base-mcp&q=${encodeURIComponent(item.name)}`,
                            );
                          }}
                          className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                        >
                          <Wrench className="h-4 w-4 text-emerald-600 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-800 truncate">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-xs text-slate-500 truncate">{item.description}</div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: + Create Primary CTA Dropdown */}
        {canCreate && (
          <div ref={createMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setCreateOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={createOpen}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </button>

            {createOpen && (
              <div
                role="menu"
                aria-label="Create new Studio asset"
                className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCreateNavigate(`/workflow-builder?mode=new&type=agent${cidParam}`)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-violet-50 flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div className="p-1.5 rounded-lg bg-violet-100 text-violet-700 mt-0.5">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">New Agent</div>
                    <div className="text-xs text-slate-500">Create an autonomous agent canvas</div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCreateNavigate(`/workflow-builder?mode=new&type=workflow${cidParam}`)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-violet-50 flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div className="p-1.5 rounded-lg bg-cyan-100 text-cyan-700 mt-0.5">
                    <Workflow className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">New Workflow</div>
                    <div className="text-xs text-slate-500">Build a deterministic DAG flow</div>
                  </div>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCreateNavigate('/studio/tools?subtab=configured&action=create')}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 mt-0.5">
                    <Wrench className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      Configure New Tool
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        Next
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">Single-purpose tool from Base Tool</div>
                  </div>
                </button>

                {(isSystemAdmin || isTenantAdmin) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleCreateNavigate('/studio/tools?subtab=base-mcp&action=connect-mcp')}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-start gap-3 transition-colors cursor-pointer"
                  >
                    <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 mt-0.5">
                      <Plug className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                        Connect MCP Server
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          Next
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">Register external MCP tool source</div>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

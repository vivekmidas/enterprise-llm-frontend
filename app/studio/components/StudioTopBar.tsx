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
  const createButtonRef = useRef<HTMLButtonElement>(null);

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
        if (createOpen) {
          setCreateOpen(false);
          createButtonRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createOpen]);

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
    <header className="sticky top-16 z-30 bg-card/95 backdrop-blur border-b border-border px-4 sm:px-6 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Mobile Admin Governance Trigger + Workspace / Tenant Scope */}
        <div className="flex items-center gap-2.5 min-w-0">
          {(isSystemAdmin || isTenantAdmin) && (
            <button
              type="button"
              onClick={onOpenMobileGovernance}
              className="md:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-field border border-border text-muted-foreground hover:bg-surface-container cursor-pointer"
              aria-label="Open workspace governance menu"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {isSystemAdmin ? (
            <div className="flex items-center gap-2 bg-secondary border border-border rounded-field px-2.5 py-1.5">
              <Building2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <label htmlFor="studio-tenant-selector" className="sr-only">
                Workspace tenant filter
              </label>
              <select
                id="studio-tenant-selector"
                value={selectedCustomerId || 'all'}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCustomerId(val === 'all' ? null : val);
                }}
                className="bg-transparent text-xs sm:text-sm font-semibold text-card-foreground outline-none cursor-pointer max-w-[180px] sm:max-w-[240px]"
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
            <div className="flex items-center gap-2 bg-secondary border border-border rounded-field px-3 py-1.5 min-w-0">
              <Building2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <div className="truncate">
                <span className="text-xs sm:text-sm font-semibold text-card-foreground">
                  {tenantName || 'Workspace'}
                </span>
                {tenantDomain && (
                  <span className="hidden sm:inline text-xs text-muted-foreground ml-1.5">
                    · {tenantDomain}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Center: Global Search (Cmd+K) */}
        <div
          ref={searchBoxRef}
          className="relative order-3 w-full sm:order-none sm:flex-1 sm:min-w-[200px] sm:max-w-md"
        >
          <div className="relative flex items-center">
            <Search
              className="h-4 w-4 text-muted-foreground absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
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
              className="w-full pl-9 pr-14 py-2 text-sm bg-secondary border border-border rounded-field text-card-foreground placeholder:text-muted-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-ring/20 outline-none transition-all"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                aria-label="Clear search"
                className="absolute right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-surface-container-high cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-xs font-medium text-muted-foreground bg-card border border-border rounded-chip absolute right-2.5 pointer-events-none">
                ⌘K
              </kbd>
            )}
          </div>

          {searchOpen && debouncedQuery.length > 0 && (
            <div
              role="region"
              aria-label="Global search results"
              className="absolute left-0 right-0 top-full mt-2 bg-popover text-popover-foreground border border-border rounded-menu shadow-lg overflow-hidden z-50 max-h-96 overflow-y-auto"
            >
              {searchQuery.isPending ? (
                <div className="p-4 text-xs text-muted-foreground text-center">
                  Searching Studio...
                </div>
              ) : searchQuery.isError ? (
                <div className="p-4 text-xs text-destructive text-center">
                  Search failed. Please try again.
                </div>
              ) : !hasResults ? (
                <div className="p-4 text-xs text-muted-foreground text-center">
                  No matching agents, workflows, or tools for &ldquo;{debouncedQuery}&rdquo;.
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {searchData!.agents.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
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
                          className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-field hover:bg-primary/5 transition-colors cursor-pointer"
                        >
                          <Bot className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-popover-foreground truncate">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-xs text-muted-foreground truncate">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchData!.workflows.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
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
                          className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-field hover:bg-primary/5 transition-colors cursor-pointer"
                        >
                          <Workflow className="h-4 w-4 text-info shrink-0" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-popover-foreground truncate">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-xs text-muted-foreground truncate">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchData!.tools.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                        Tools
                      </div>
                      {searchData!.tools.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            const targetTab =
                              item.subtitle === 'Configured Tool' ? 'configured' : 'base-mcp';
                            router.push(
                              `/studio/tools?subtab=${targetTab}&q=${encodeURIComponent(item.name)}`,
                            );
                          }}
                          className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-field hover:bg-primary/5 transition-colors cursor-pointer"
                        >
                          <Wrench className="h-4 w-4 text-success shrink-0" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-popover-foreground truncate">
                              {item.name}
                            </div>
                            {item.description && (
                              <div className="text-xs text-muted-foreground truncate">
                                {item.description}
                              </div>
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
            {/* Primary CTA uses globals.css primary/primary-foreground tokens for client rebranding */}
            <button
              ref={createButtonRef}
              type="button"
              onClick={() => setCreateOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={createOpen}
              aria-controls="studio-create-menu"
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-11 rounded-field text-sm font-semibold text-primary-foreground bg-primary hover:bg-primary/90 shadow-xs hover:shadow-sm transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            </button>

            {createOpen && (
              <div
                id="studio-create-menu"
                role="menu"
                aria-label="Create new Studio asset"
                className="absolute right-0 top-full mt-2 w-64 bg-popover text-popover-foreground border border-border rounded-menu shadow-lg py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleCreateNavigate('/studio/agents/new')}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-primary/5 flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div className="p-1.5 rounded-field bg-primary/10 text-primary mt-0.5">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-popover-foreground">New Agent</div>
                    <div className="text-xs text-muted-foreground">
                      Configure model, instructions &amp; tools
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    handleCreateNavigate(`/workflow-builder?mode=new&type=workflow${cidParam}`)
                  }
                  className="w-full text-left px-3.5 py-2.5 hover:bg-primary/5 flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div className="p-1.5 rounded-field bg-info-container text-on-info-container mt-0.5">
                    <Workflow className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-popover-foreground">
                      New Workflow
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Build a deterministic DAG flow
                    </div>
                  </div>
                </button>

                <div className="my-1 border-t border-border" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    handleCreateNavigate('/studio/tools?subtab=tools&action=create')
                  }
                  className="w-full text-left px-3.5 py-2.5 hover:bg-surface-container flex items-start gap-3 transition-colors cursor-pointer"
                >
                  <div className="p-1.5 rounded-field bg-success-container text-on-success-container mt-0.5">
                    <Wrench className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-popover-foreground">
                      Create New Tool
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Versioned tool from a Tier-1 Resource
                    </div>
                  </div>
                </button>

                {(isSystemAdmin || isTenantAdmin) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      handleCreateNavigate('/studio/tools?subtab=base-mcp&action=connect-mcp')
                    }
                    className="w-full text-left px-3.5 py-2.5 hover:bg-surface-container flex items-start gap-3 transition-colors cursor-pointer"
                  >
                    <div className="p-1.5 rounded-field bg-warning-container text-on-warning-container mt-0.5">
                      <Plug className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-popover-foreground flex items-center gap-1.5">
                        Connect MCP Server
                        <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-surface-container text-muted-foreground">
                          Next
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Register external MCP tool source
                      </div>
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

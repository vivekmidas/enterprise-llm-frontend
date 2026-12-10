'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getHeaders } from '@/lib/api';
import { customerQueries } from '@/lib/queries';
import { IconMap } from '@/lib/icons';
import {
  RefreshCw,
  Plus,
  Users,
  X,
  Info,
  Lock,
  Unlock,
  Trash2,
  Settings,
  UserPlus,
  Pencil,
} from 'lucide-react';

/** Lightweight value selector for source-type properties in customer config.
 *  Admin sets the URL on the property definition; users just pick values here. */
const SourceValueSelector = ({
  sourceUrl,
  propVal,
  multiple,
  onValueChange,
}: {
  sourceUrl: string;
  propVal: any;
  multiple: boolean;
  onValueChange: (v: any) => void;
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceUrl || !sourceUrl.trim()) {
      setData(null);
      return;
    }
    const isUrl = sourceUrl.startsWith('/') || sourceUrl.startsWith('http');
    if (!isUrl) {
      try {
        setData(JSON.parse(sourceUrl));
      } catch {
        setData(sourceUrl);
      }
      return;
    }
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';
        const fullUrl = sourceUrl.startsWith('http')
          ? sourceUrl
          : `${BACKEND_URL}${sourceUrl.startsWith('/') ? '' : '/'}${sourceUrl}`;
        /* ==============================================================================
           BLOCK COMMENT: SOURCE SELECTOR API FETCH WITH AUTH HEADERS & CREDENTIALS
           ============================================================================== */
        const res = await fetch(fullUrl, {
          credentials: 'include',
          headers: getHeaders({ 'Content-Type': 'application/json' }),
        });
        if (!res.ok) throw new Error(`Fetch failed: ${res.statusText}`);
        const json = await res.json();
        if (active) setData(json);
      } catch (err: any) {
        if (active) setError(err.message || 'Failed to fetch');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [sourceUrl]);

  let resolvedData = data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const arrayKey = Object.keys(data).find((k) => Array.isArray(data[k]));
    if (arrayKey) resolvedData = data[arrayKey];
  }

  const isList = Array.isArray(resolvedData);
  const isDict = resolvedData !== null && typeof resolvedData === 'object' && !isList;
  const selectValue = multiple
    ? Array.isArray(propVal)
      ? propVal.map(String)
      : typeof propVal === 'string' && propVal.trim()
        ? propVal.split(',')
        : []
    : String(propVal ?? '');

  const cls =
    'w-full bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 text-sm text-black';

  if (!sourceUrl)
    return <span className="text-xs text-gray-400 italic">No source URL configured</span>;

  return (
    <div className="space-y-1 w-full">
      <div className="flex justify-between items-center">
        <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">
          {multiple ? 'Multi-Select' : 'Select Value'}
        </span>
        {loading && <span className="text-[9px] text-blue-500 animate-pulse">Loading...</span>}
        {error && (
          <span className="text-[9px] text-red-500" title={error}>
            Error
          </span>
        )}
      </div>
      {isList ? (
        <select
          className={`${cls} ${multiple ? 'h-24' : ''}`}
          multiple={multiple}
          value={selectValue}
          onChange={(e) => {
            if (multiple) {
              onValueChange(Array.from(e.target.selectedOptions, (o) => o.value));
            } else {
              onValueChange(e.target.value);
            }
          }}
        >
          {!multiple && <option value="">Select option...</option>}
          {resolvedData.map((opt: any) => {
            const val =
              opt && typeof opt === 'object'
                ? (opt.id ?? opt.key ?? opt.value ?? opt.name ?? '')
                : opt;
            const label =
              opt && typeof opt === 'object'
                ? (opt.name ?? opt.label ?? opt.title ?? opt.key ?? opt.id ?? '')
                : opt;
            return (
              <option key={String(val)} value={String(val)}>
                {String(label)}
              </option>
            );
          })}
        </select>
      ) : isDict ? (
        <select
          className={`${cls} ${multiple ? 'h-24' : ''}`}
          multiple={multiple}
          value={selectValue}
          onChange={(e) => {
            if (multiple) {
              onValueChange(Array.from(e.target.selectedOptions, (o) => o.value));
            } else {
              onValueChange(e.target.value);
            }
          }}
        >
          {!multiple && <option value="">Select option...</option>}
          {Object.entries(resolvedData).map(([k, v]) => (
            <option key={k} value={k}>
              {String(v)}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          className={cls}
          value={String(propVal ?? '')}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder="Value..."
        />
      )}
    </div>
  );
};

const DOMAIN_ROLES_MAP: Record<
  string,
  { role_type: string; role_name: string; description?: string }[]
> = {
  legal: [
    {
      role_type: 'para_legal',
      role_name: 'Paralegal (para_legal)',
      description: 'Legal search & case bookmarking',
    },
    {
      role_type: 'legal_analyst',
      role_name: 'Legal Analyst (legal_analyst)',
      description: 'Full legal research & ingestion',
    },
  ],
  finance: [
    {
      role_type: 'finance_analyst',
      role_name: 'Finance Analyst (finance_analyst)',
      description: 'Financial analytics & reporting',
    },
    {
      role_type: 'auditor',
      role_name: 'Financial Auditor (auditor)',
      description: 'Compliance & audit log review',
    },
  ],
  healthcare: [
    {
      role_type: 'health_analyst',
      role_name: 'Healthcare Analyst (health_analyst)',
      description: 'Medical records & health data',
    },
    {
      role_type: 'medical_reviewer',
      role_name: 'Medical Reviewer (medical_reviewer)',
      description: 'Clinical review & compliance',
    },
  ],
  hr: [
    {
      role_type: 'hr_specialist',
      role_name: 'HR Specialist (hr_specialist)',
      description: 'Employee records & onboarding',
    },
  ],
};

const BASE_TENANT_ROLES = [
  {
    role_type: 'tenant_user',
    role_name: 'Standard User (tenant_user)',
    description: 'Default user access',
  },
  {
    role_type: 'tenant_admin',
    role_name: 'Tenant Admin (tenant_admin)',
    description: 'Full tenant administration',
  },
];

const getRelevantRolesForDomains = (
  allowedDomains: string[] = [],
  domainSchemas: any[] = [],
  domainRef?: string,
) => {
  const rolesMap = new Map<
    string,
    { role_type: string; role_name: string; description?: string }
  >();

  BASE_TENANT_ROLES.forEach((r) => rolesMap.set(r.role_type, r));

  const domains =
    allowedDomains && allowedDomains.length > 0 ? allowedDomains : domainRef ? [domainRef] : [];

  domains.forEach((dom) => {
    const schema = domainSchemas.find((s: any) => s.id === dom || s.domain_key === dom);
    const key = (schema ? schema.domain_key : dom).toLowerCase();
    if (DOMAIN_ROLES_MAP[key]) {
      DOMAIN_ROLES_MAP[key].forEach((r) => rolesMap.set(r.role_type, r));
    }
  });

  return Array.from(rolesMap.values());
};

export default function CustomersTab() {
  const queryClient = useQueryClient();
  const customersQuery = useQuery(customerQueries.list());
  const systemSettingsQuery = useQuery(customerQueries.systemSettings());
  const customers: any[] = customersQuery.data ?? [];
  const allowBulkTenantDelete = Boolean(systemSettingsQuery.data?.allow_bulk_tenant_delete);

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  /* BLOCK COMMENT: DYNAMIC DOMAIN SCHEMAS STATE FROM REGISTRY */
  const [domainSchemas, setDomainSchemas] = useState<any[]>([]);

  // Bulk tenant selection state (development environments only when enabled via config.py)
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);

  // Selected Customer detail states
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [customerDetailTab, setCustomerDetailTab] = useState<
    'details' | 'users' | 'nodes' | 'metrics'
  >('details');

  // Customer Edit/Onboarding states
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerDomain, setEditCustomerDomain] = useState('');
  const [editCustomerEmail, setEditCustomerEmail] = useState('');
  const [editCustomerAddress, setEditCustomerAddress] = useState('');
  const [editCustomerContactPerson, setEditCustomerContactPerson] = useState('');
  const [editCustomerStatus, setEditCustomerStatus] = useState('active');
  const [editCustomerPluginsEnabled, setEditCustomerPluginsEnabled] = useState(false);
  const [editCustomerStoragePath, setEditCustomerStoragePath] = useState('');
  const [editCustomerAllowedDomains, setEditCustomerAllowedDomains] = useState<string[]>([]);
  const [editBrandPrimary, setEditBrandPrimary] = useState('#4f46e5');
  const [editBrandSecondary, setEditBrandSecondary] = useState('#e0e7ff');
  const [editCustomerIsProtected, setEditCustomerIsProtected] = useState(false);

  const [customerNodes, setCustomerNodes] = useState<any[]>([]);
  const [customerNodesLoading, setCustomerNodesLoading] = useState(false);
  const [customerTraces, setCustomerTraces] = useState<any[]>([]);
  const [customerMetricsSummary, setCustomerMetricsSummary] = useState<any>(null);
  const [customerTracesLoading, setCustomerTracesLoading] = useState(false);

  // New Customer Onboarding Form
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerDomain, setNewCustomerDomain] = useState('');
  const [newCustomerIcon, setNewCustomerIcon] = useState('Building');
  const [newCustomerColor, setNewCustomerColor] = useState('#2563eb');
  const [newCustomerSecondaryColor, setNewCustomerSecondaryColor] = useState('#e0e7ff');
  const [newCustomerPluginsEnabled, setNewCustomerPluginsEnabled] = useState(false);
  const [newCustomerStoragePath, setNewCustomerStoragePath] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [newCustomerAddress, setNewCustomerAddress] = useState('');
  const [newCustomerContactPerson, setNewCustomerContactPerson] = useState('');
  const [newCustomerAllowedDomains, setNewCustomerAllowedDomains] = useState<string[]>([]);

  // Add Customer User Modal
  const [showAddCustomerUserModal, setShowAddCustomerUserModal] = useState(false);
  const [selectedCustomerIdForUser, setSelectedCustomerIdForUser] = useState<string | null>(null);
  const [customerUserEmail, setCustomerUserEmail] = useState('');
  const [customerUserPassword, setCustomerUserPassword] = useState('');
  const [customerUserName, setCustomerUserName] = useState('');
  const [customerUserRole, setCustomerUserRole] = useState<string>('tenant_user');

  // Customer Node Scope (Bulk assignment)
  const [selectedCustomerForNodes, setSelectedCustomerForNodes] = useState<any | null>(null);
  const [showNodesModal, setShowNodesModal] = useState(false);
  const [customerNodeAssignments, setCustomerNodeAssignments] = useState<Record<string, boolean>>(
    {},
  );
  const [selectedNodesForBulk, setSelectedNodesForBulk] = useState<Record<string, boolean>>({});
  const [savingNodes, setSavingNodes] = useState(false);
  const [customerNodeProperties, setCustomerNodeProperties] = useState<
    Record<string, Record<string, any>>
  >({});
  const [configuringNode, setConfiguringNode] = useState<any | null>(null);
  const [nodeSearchQuery, setNodeSearchQuery] = useState('');
  const [nodeViewMode, setNodeViewMode] = useState<'grid' | 'list'>('grid');

  /** Built-in system accounts cannot be deleted via UI or API. */
  const isSystemCustomer = (c: any): boolean => {
    const name = (c?.name || '').trim().toLowerCase();
    const domain = (c?.domain || '').trim().toLowerCase();
    return (
      c?.id === 0 ||
      name === 'system' ||
      name === 'system account' ||
      name === 'system_account' ||
      domain === 'system' ||
      domain === 'system_account'
    );
  };

  /** True when a tenant is protected by is_protected or is a built-in system account. */
  const isTenantProtected = (c: any): boolean => Boolean(c?.is_protected) || isSystemCustomer(c);

  /** Tenants eligible for Select-All bulk deletion (always excludes protected & system tenants). */
  const deletableCustomers = useMemo(
    () => customers.filter((c) => !isTenantProtected(c)),
    [customers],
  );

  const allDeletableSelected =
    deletableCustomers.length > 0 &&
    deletableCustomers.every((c) => selectedCustomerIds.includes(c.id));

  // Prune selection if a tenant is deleted or locked after a cache refresh
  useEffect(() => {
    const deletableIdSet = new Set(deletableCustomers.map((c) => c.id));
    setSelectedCustomerIds((prev) => {
      const next = prev.filter((id) => deletableIdSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [deletableCustomers]);

  /* BLOCK COMMENT: DOMAIN LABEL RESOLVER FROM DOMAIN_SCHEMAS */
  const getDomainLabel = (domId: string) => {
    const schema = domainSchemas.find((s: any) => s.id === domId || s.domain_key === domId);
    return schema ? schema.name || schema.domain_key : domId;
  };

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      await queryClient.invalidateQueries({ queryKey: customerQueries.all() });
      const usrs = await api.getUsers().catch(() => []);
      setUsers(usrs || []);
      const nodesRes = (await api.getNodes().catch(() => ({ agents: [] }))) as any;
      setAgents(nodesRes.nodes || nodesRes.agents || []);
      /* BLOCK COMMENT: FETCH REGISTERED DOMAIN SCHEMAS */
      const domSchemas = await api.getDomainSchemas().catch(() => []);
      setDomainSchemas(domSchemas || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  /** Toggle tenant is_protected lock state via TanStack Query mutation. */
  const toggleProtectionMutation = useMutation({
    mutationFn: ({ id, isProtected }: { id: string; isProtected: boolean }) =>
      api.updateCustomer(id, { is_protected: isProtected }),
    onSuccess: (updated) => {
      if (selectedCustomer && updated?.id === selectedCustomer.id) {
        setSelectedCustomer(updated);
      }
      queryClient.invalidateQueries({ queryKey: customerQueries.all() });
    },
    onError: (err: any) => {
      alert('Failed to update tenant protection: ' + (err?.message || 'Unknown error'));
    },
  });

  /** Delete a single unprotected tenant via TanStack Query mutation. */
  const deleteCustomerMutation = useMutation({
    mutationFn: (id: string) => api.deleteCustomer(id),
    onSuccess: (_data, deletedId) => {
      if (selectedCustomer?.id === deletedId) {
        setSelectedCustomer(null);
      }
      setSelectedCustomerIds((prev) => prev.filter((id) => id !== deletedId));
      queryClient.invalidateQueries({ queryKey: customerQueries.all() });
      fetchInitialData();
    },
    onError: (err: any) => {
      alert('Failed to delete customer: ' + (err?.message || 'Unknown error'));
    },
  });

  /** Bulk delete selected unprotected tenants (dev environments only). */
  const bulkDeleteCustomersMutation = useMutation({
    mutationFn: (customerIds: string[]) => api.bulkDeleteCustomers(customerIds),
    onSuccess: (result) => {
      setSelectedCustomerIds([]);
      queryClient.invalidateQueries({ queryKey: customerQueries.all() });
      fetchInitialData();
      if (result.skipped && result.skipped.length > 0) {
        const skippedSummary = result.skipped
          .map((s) => `${s.name || s.id}: ${s.reason}`)
          .join('\n');
        alert(
          `Deleted ${result.deleted_ids.length} tenant(s). Skipped ${result.skipped.length} protected/exempt tenant(s):\n${skippedSummary}`,
        );
      }
    },
    onError: (err: any) => {
      alert('Failed to bulk delete tenants: ' + (err?.message || 'Unknown error'));
    },
  });

  const handleTogglePlugins = async (customer: any) => {
    try {
      await api.updateCustomer(customer.id, {
        custom_plugins_enabled: !customer.custom_plugins_enabled,
      });
      fetchInitialData();
    } catch (err: any) {
      alert('Failed to update custom plugins: ' + err.message);
    }
  };

  const handleUpdateStoragePath = async (customer: any) => {
    const path = prompt(
      'Enter custom plugin storage path for ' + customer.name + ':',
      customer.plugin_storage_path || '',
    );
    if (path === null) return;
    try {
      await api.updateCustomer(customer.id, {
        plugin_storage_path: path.trim() || null,
      });
      fetchInitialData();
    } catch (err: any) {
      alert('Failed to update storage path: ' + err.message);
    }
  };

  const loadCustomerNodes = async (cid: string) => {
    setCustomerNodesLoading(true);
    try {
      const nodes = await api.getCustomerNodesAdmin(cid);
      // ==============================================================================
      // ARRAY SAFEGUARD FOR CUSTOMER NODES
      // ==============================================================================
      setCustomerNodes(nodes?.configs || []);
    } catch (err: any) {
      alert('Failed to load customer nodes: ' + err.message);
      setCustomerNodes([]);
    } finally {
      setCustomerNodesLoading(false);
    }
  };

  const saveCustomerNodesConfig = async () => {
    if (!selectedCustomer || !Array.isArray(customerNodes)) return;
    try {
      const parsedNodes = customerNodes.map((node) => {
        let props = node.properties;
        if (typeof props === 'string') {
          try {
            props = JSON.parse(props);
          } catch (e) {
            throw new Error(
              `Invalid JSON in property overrides for node ${node.label || node.node_name}`,
            );
          }
        }
        return {
          node_name: node.node_name,
          is_enabled: node.is_enabled,
          properties: props,
          label: node.label,
        };
      });
      await api.configureCustomerNodesAdmin(selectedCustomer.id, parsedNodes);
      alert('Nodes configured successfully!');
      loadCustomerNodes(selectedCustomer.id);
    } catch (err: any) {
      alert('Failed to save nodes config: ' + err.message);
    }
  };

  const loadCustomerTraces = async (cid: string) => {
    setCustomerTracesLoading(true);
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    try {
      /* ==============================================================================
         BLOCK COMMENT: LOAD CUSTOMER TRACES WITH AUTH HEADERS & CREDENTIALS
         ============================================================================== */
      const res = await fetch(`${backendUrl}/api/observability/traces?customer_id=${cid}`, {
        credentials: 'include',
        headers: getHeaders(),
      });
      const result = await res.json();
      setCustomerTraces(result.traces || []);
      setCustomerMetricsSummary(result.summary || null);
    } catch (err: any) {
      console.error('Failed to load customer traces:', err);
    } finally {
      setCustomerTracesLoading(false);
    }
  };

  const handleSaveCustomerDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    try {
      // Traceability: Story 1 - Prompt Decoupling from Tenant
      const updatedSettings = {
        ...(selectedCustomer.settings || {}),
        brand_theme: { primary: editBrandPrimary, secondary: editBrandSecondary },
      };
      delete (updatedSettings as any).prompts;
      delete (updatedSettings as any).search_system_prompt;
      delete (updatedSettings as any).search_user_prompt;
      delete (updatedSettings as any).drafting_system_prompt;
      delete (updatedSettings as any).drafting_user_prompt;
      delete (updatedSettings as any).synthesize_system_prompt;
      delete (updatedSettings as any).synthesize_user_prompt;

      const updated = await api.updateCustomer(selectedCustomer.id, {
        name: editCustomerName,
        domain: editCustomerDomain || null,
        email: editCustomerEmail || null,
        address: editCustomerAddress || null,
        contact_person: editCustomerContactPerson || null,
        status: editCustomerStatus,
        custom_plugins_enabled: editCustomerPluginsEnabled,
        plugin_storage_path: editCustomerPluginsEnabled ? editCustomerStoragePath : null,
        allowed_domains: editCustomerAllowedDomains,
        is_protected: editCustomerIsProtected,
        settings: updatedSettings,
      });
      setSelectedCustomer(updated);
      setIsEditingCustomer(false);
      fetchInitialData();
    } catch (err: any) {
      alert('Failed to update customer: ' + err.message);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCustomer({
        name: newCustomerName,
        domain: newCustomerDomain || null,
        icon: newCustomerIcon,
        color_schema: newCustomerColor,
        custom_plugins_enabled: newCustomerPluginsEnabled,
        plugin_storage_path: newCustomerPluginsEnabled ? newCustomerStoragePath : null,
        email: newCustomerEmail || null,
        address: newCustomerAddress || null,
        contact_person: newCustomerContactPerson || null,
        allowed_domains: [],
        settings: {
          brand_theme: { primary: newCustomerColor, secondary: newCustomerSecondaryColor },
        },
      });
      setShowAddCustomerModal(false);
      setNewCustomerName('');
      setNewCustomerDomain('');
      setNewCustomerEmail('');
      setNewCustomerAddress('');
      setNewCustomerContactPerson('');
      setNewCustomerPluginsEnabled(false);
      setNewCustomerStoragePath('');
      setNewCustomerAllowedDomains([]);
      fetchInitialData();
    } catch (err: any) {
      alert('Failed to create customer: ' + err.message);
    }
  };

  const handleAddCustomerUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCustomerIdForUser === null) return;
    try {
      await api.createCustomerUser(selectedCustomerIdForUser, {
        name: customerUserName,
        email: customerUserEmail,
        password: customerUserPassword,
        role: customerUserRole,
      });
      setShowAddCustomerUserModal(false);
      setCustomerUserName('');
      setCustomerUserEmail('');
      setCustomerUserPassword('');
      setCustomerUserRole('tenant_user');
      fetchInitialData();
    } catch (err: any) {
      alert('Failed to add user: ' + err.message);
    }
  };

  const handleDeleteCustomer = (customer: any) => {
    if (isTenantProtected(customer)) {
      return;
    }
    if (
      !confirm(
        `Are you sure you want to delete "${customer.name}"? This will also delete all of their users.`,
      )
    )
      return;
    deleteCustomerMutation.mutate(customer.id);
  };

  const handleToggleSelectAll = () => {
    if (allDeletableSelected) {
      setSelectedCustomerIds([]);
    } else {
      // Only select unprotected, non-system tenants; protected tenants stay exempted
      setSelectedCustomerIds(deletableCustomers.map((c) => c.id));
    }
  };

  const handleToggleSelectCustomer = (customer: any) => {
    if (isTenantProtected(customer)) return;
    setSelectedCustomerIds((prev) =>
      prev.includes(customer.id)
        ? prev.filter((id) => id !== customer.id)
        : [...prev, customer.id],
    );
  };

  const handleBulkDeleteSelected = () => {
    if (selectedCustomerIds.length === 0) return;
    if (
      !confirm(
        `Are you sure you want to delete ${selectedCustomerIds.length} selected tenant(s)? Protected tenants are always exempted.`,
      )
    ) {
      return;
    }
    bulkDeleteCustomersMutation.mutate(selectedCustomerIds);
  };

  const handleDeleteUser = async (targetUser: any) => {
    if (
      !confirm(`Are you sure you want to delete ${targetUser.email_id || targetUser.username}?`)
    ) {
      return;
    }
    try {
      await api.deleteUser(targetUser.id);
      fetchInitialData();
    } catch (err: any) {
      alert('Failed to delete user: ' + err.message);
    }
  };

  // Node Scoping Handlers
  const handleManageCustomerNodes = async (customer: any) => {
    setSelectedCustomerForNodes(customer);
    setCustomerNodeAssignments({});
    setSelectedNodesForBulk({});
    setCustomerNodeProperties({});
    setConfiguringNode(null);
    setNodeSearchQuery('');
    try {
      const res = await api.getCustomerNodesAdmin(customer.id);
      const assignments: Record<string, boolean> = {};
      const properties: Record<string, Record<string, any>> = {};
      // Default both Allowed (is_enabled) and Visible in Palette (show_in_palette) to true for all nodes
      agents.forEach((a: any) => {
        assignments[a.name] = true;
        properties[a.name] = { show_in_palette: true };
      });
      if (res && res.configs) {
        res.configs.forEach((c: any) => {
          assignments[c.node_name] = c.is_enabled !== false;
          const existingProps = c.properties || {};
          properties[c.node_name] = {
            ...existingProps,
            show_in_palette: existingProps.show_in_palette !== false,
          };
        });
      }
      setCustomerNodeAssignments(assignments);
      setCustomerNodeProperties(properties);
      setShowNodesModal(true);
    } catch (err: any) {
      alert('Failed to load customer node configurations: ' + err.message);
    }
  };

  const handleSaveCustomerNodes = async () => {
    if (!selectedCustomerForNodes) return;
    setSavingNodes(true);
    try {
      const nodesPayload = agents.map((agent: any) => {
        const nodeName = agent.name;
        const is_enabled = !!customerNodeAssignments[nodeName];
        const properties = customerNodeProperties[nodeName] || {};
        return {
          node_name: nodeName,
          is_enabled: is_enabled,
          properties: properties,
        };
      });

      await api.configureCustomerNodesAdmin(selectedCustomerForNodes.id, nodesPayload);
      setShowNodesModal(false);
    } catch (err: any) {
      alert('Failed to save assignments: ' + err.message);
    } finally {
      setSavingNodes(false);
    }
  };

  const handleToggleSingleAssignment = (nodeName: string) => {
    setCustomerNodeAssignments((prev) => ({
      ...prev,
      [nodeName]: !prev[nodeName],
    }));
  };

  /* BLOCK COMMENT: Toggle isolated node testing allowed state for customer node (defaults to false) */
  const handleToggleTestingAllowed = (nodeName: string) => {
    setCustomerNodeProperties((prev) => {
      const currentProps = prev[nodeName] || {};
      const currentTesting = currentProps.allow_node_testing === true;
      return {
        ...prev,
        [nodeName]: {
          ...currentProps,
          allow_node_testing: !currentTesting,
        },
      };
    });
  };

  /* BLOCK COMMENT: Toggle workflow designer palette visibility for customer node (defaults to true) */
  const handleToggleShowInPalette = (nodeName: string) => {
    setCustomerNodeProperties((prev) => {
      const currentProps = prev[nodeName] || {};
      const currentPalette = currentProps.show_in_palette !== false;
      return {
        ...prev,
        [nodeName]: {
          ...currentProps,
          show_in_palette: !currentPalette,
        },
      };
    });
  };

  const handleBulkToggle = (enable: boolean) => {
    const nextAssignments = { ...customerNodeAssignments };
    Object.keys(selectedNodesForBulk).forEach((nodeName) => {
      if (selectedNodesForBulk[nodeName]) {
        nextAssignments[nodeName] = enable;
      }
    });
    setCustomerNodeAssignments(nextAssignments);
    setSelectedNodesForBulk({});
  };

  const handleSelectAllForBulk = () => {
    const nextBulk: Record<string, boolean> = {};
    agents.forEach((agent: any) => {
      nextBulk[agent.name] = true;
    });
    setSelectedNodesForBulk(nextBulk);
  };

  const handleDeselectAllForBulk = () => {
    setSelectedNodesForBulk({});
  };

  const handleBulkEnableAll = () => {
    const nextAssignments: Record<string, boolean> = {};
    agents.forEach((agent: any) => {
      nextAssignments[agent.name] = true;
    });
    setCustomerNodeAssignments(nextAssignments);
  };

  const handleBulkDisableAll = () => {
    const nextAssignments: Record<string, boolean> = {};
    agents.forEach((agent: any) => {
      nextAssignments[agent.name] = false;
    });
    setCustomerNodeAssignments(nextAssignments);
  };

  const renderCustomerPropertyInput = (entry: any, val: any, nodeName: string) => {
    const handleValChange = (v: any) => {
      setCustomerNodeProperties((prev) => ({
        ...prev,
        [nodeName]: {
          ...(prev[nodeName] || {}),
          [entry.key]: v,
        },
      }));
    };
    const commonClasses =
      'w-full bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-2 py-1 text-sm text-black';

    if (
      entry.type === 'password' ||
      entry.type?.toLowerCase().includes('secret') ||
      entry.type?.toLowerCase().includes('key')
    ) {
      return (
        <input
          type="password"
          className={commonClasses}
          value={String(val ?? '')}
          placeholder="••••••••"
          autoComplete="new-password"
          onChange={(e) => handleValChange(e.target.value)}
        />
      );
    }

    if (entry.type === 'source') {
      const sourceUrl = entry.source || '';
      const propVal = val !== undefined && val !== null ? val : '';

      return (
        <SourceValueSelector
          sourceUrl={sourceUrl}
          propVal={propVal}
          multiple={!!entry.multiple}
          onValueChange={(newVal: any) => handleValChange(newVal)}
        />
      );
    }

    if (entry.type === 'boolean') {
      return (
        <select
          className={commonClasses}
          value={String(val ?? false)}
          onChange={(e) => handleValChange(e.target.value === 'true')}
        >
          <option value="true">True</option>
          <option value="false">False</option>
        </select>
      );
    }

    return (
      <input
        className={`${commonClasses} text-black`}
        value={typeof val === 'object' ? JSON.stringify(val) : String(val ?? '')}
        placeholder="Enter value..."
        onChange={(e) => handleValChange(e.target.value)}
      />
    );
  };

  if (loading && customersQuery.isPending) {
    return <div className="p-8 text-center text-gray-400 text-sm">Loading tenants registry...</div>;
  }

  return (
    <>
      {selectedCustomer ? (
        <div className="space-y-6">
          {/* Back Button and Header */}
          <div className="flex items-center justify-between border-b border-gray-200 pb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedCustomer(null)}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-sm cursor-pointer"
              >
                Back
              </button>
              <div>
                <h3 className="text-xl font-bold text-black flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: selectedCustomer.color_schema || '#2563eb' }}
                  ></span>
                  {selectedCustomer.name}
                  {isTenantProtected(selectedCustomer) && (
                    <span
                      title="Tenant is protected"
                      data-testid="detail-protected-badge"
                      className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200"
                    >
                      <Lock className="h-3 w-3" /> Protected
                    </span>
                  )}
                </h3>
              </div>
              {selectedCustomer.id} | {selectedCustomer.domain}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setEditCustomerName(selectedCustomer.name);
                  setEditCustomerDomain(selectedCustomer.domain || '');
                  setEditCustomerEmail(selectedCustomer.email || '');
                  setEditCustomerAddress(selectedCustomer.address || '');
                  setEditCustomerContactPerson(selectedCustomer.contact_person || '');
                  setEditCustomerStatus(selectedCustomer.status || 'active');
                  setEditCustomerPluginsEnabled(selectedCustomer.custom_plugins_enabled || false);
                  setEditCustomerStoragePath(selectedCustomer.plugin_storage_path || '');
                  setEditCustomerAllowedDomains(selectedCustomer.allowed_domains || []);
                  setEditCustomerIsProtected(Boolean(selectedCustomer.is_protected));
                  setEditBrandPrimary(
                    selectedCustomer.settings?.brand_theme?.primary ||
                      selectedCustomer.color_schema ||
                      '#4f46e5',
                  );
                  setEditBrandSecondary(
                    selectedCustomer.settings?.brand_theme?.secondary || '#e0e7ff',
                  );
                  setIsEditingCustomer(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-sm cursor-pointer"
              >
                Edit
              </button>

              <button
                type="button"
                disabled={isTenantProtected(selectedCustomer) || deleteCustomerMutation.isPending}
                title={
                  isTenantProtected(selectedCustomer)
                    ? 'Tenant is protected'
                    : 'Delete Tenant'
                }
                aria-label={
                  isTenantProtected(selectedCustomer)
                    ? `Delete ${selectedCustomer.name} (protected)`
                    : `Delete ${selectedCustomer.name}`
                }
                onClick={() => handleDeleteCustomer(selectedCustomer)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-colors ${
                  isTenantProtected(selectedCustomer)
                    ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                    : 'bg-red-600 text-white hover:bg-red-700 cursor-pointer'
                }`}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </div>
          </div>

          {/* Sub navigation tabs */}
          <div className="flex border-b border-gray-200 gap-6">
            {[
              { id: 'details', label: 'Details & Info' },
              { id: 'users', label: 'Users Management' },
              { id: 'nodes', label: 'Allowed Nodes' },
              { id: 'metrics', label: 'Activity & Metrics' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setCustomerDetailTab(tab.id as any);
                  if (tab.id === 'nodes') {
                    loadCustomerNodes(selectedCustomer.id);
                  } else if (tab.id === 'metrics') {
                    loadCustomerTraces(selectedCustomer.id);
                  }
                }}
                className={`pb-3 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                  customerDetailTab === tab.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Contents */}
          {customerDetailTab === 'details' && (
            <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
              {isEditingCustomer ? (
                <form onSubmit={handleSaveCustomerDetails} className="space-y-4 max-w-7xl">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Name
                      </label>
                      <input
                        type="text"
                        required
                        value={editCustomerName}
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Domain{' '}
                        <span className="text-[10px] text-gray-400 font-normal lowercase">
                          (reference only)
                        </span>
                      </label>
                      <select
                        value={editCustomerDomain}
                        onChange={(e) => setEditCustomerDomain(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white cursor-pointer"
                      >
                        <option value="">Select Domain (Reference Only)</option>
                        {domainSchemas.map((d: any) => (
                          <option key={d.id} value={d.domain_key || d.name}>
                            {d.name || d.domain_key}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={editCustomerEmail}
                        onChange={(e) => setEditCustomerEmail(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                        placeholder="billing@tenant.com"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Contact Person
                      </label>
                      <input
                        type="text"
                        value={editCustomerContactPerson}
                        onChange={(e) => setEditCustomerContactPerson(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                        placeholder="John Doe"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                      Address
                    </label>
                    <textarea
                      rows={2}
                      value={editCustomerAddress}
                      onChange={(e) => setEditCustomerAddress(e.target.value)}
                      className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                      placeholder="123 Business Rd, Suite 100"
                    />
                  </div>
                  <fieldset className="rounded-xl border border-slate-200 p-4">
                    <legend className="px-1 text-sm font-semibold text-slate-800">
                      Tenant theme
                    </legend>
                    <p className="mb-3 text-xs text-slate-500">
                      These colors guide the navigation and active states for this tenant.
                    </p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                        Primary color
                        <input
                          aria-label="Tenant primary color"
                          type="color"
                          value={editBrandPrimary}
                          onChange={(e) => setEditBrandPrimary(e.target.value)}
                          className="h-10 w-16 cursor-pointer rounded border border-slate-200 bg-white p-1"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
                        Secondary color
                        <input
                          aria-label="Tenant secondary color"
                          type="color"
                          value={editBrandSecondary}
                          onChange={(e) => setEditBrandSecondary(e.target.value)}
                          className="h-10 w-16 cursor-pointer rounded border border-slate-200 bg-white p-1"
                        />
                      </label>
                    </div>
                  </fieldset>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Status
                      </label>
                      <select
                        value={editCustomerStatus}
                        onChange={(e) => setEditCustomerStatus(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white cursor-pointer"
                      >
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Custom Plugins
                      </label>
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="checkbox"
                          id="editCustomerPluginsEnabled"
                          checked={editCustomerPluginsEnabled}
                          onChange={(e) => setEditCustomerPluginsEnabled(e.target.checked)}
                          className="rounded text-primary focus:ring-blue-500 w-4.5 h-4.5"
                        />
                        <label
                          htmlFor="editCustomerPluginsEnabled"
                          className="text-sm text-gray-600 font-medium"
                        >
                          Enabled
                        </label>
                      </div>
                    </div>
                  </div>
                  {editCustomerPluginsEnabled && (
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Plugin Storage Path
                      </label>
                      <input
                        type="text"
                        value={editCustomerStoragePath}
                        onChange={(e) => setEditCustomerStoragePath(e.target.value)}
                        className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                        placeholder="plugins/nodes/client/1"
                      />
                    </div>
                  )}

                  <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 flex items-center justify-between gap-4">
                    <div>
                      <span className="block text-xs font-bold uppercase text-amber-800">
                        Tenant Deletion Protection
                      </span>
                      <p className="text-xs text-gray-600 mt-0.5">
                        When protected, this tenant cannot be deleted individually or via bulk Select All.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-semibold text-gray-800">
                      <input
                        type="checkbox"
                        checked={editCustomerIsProtected}
                        onChange={(e) => setEditCustomerIsProtected(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500 h-4 w-4"
                      />
                      Protected
                    </label>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="submit"
                      className="bg-primary px-4 py-2 text-sm font-bold text-primary-foreground rounded-lg hover:bg-primary/90 shadow-sm cursor-pointer"
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingCustomer(false)}
                      className="border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 rounded-lg hover:bg-gray-50 shadow-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="w-full space-y-6">
                  {/* ROW 1: BASIC CUSTOMER INFORMATION */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-gray-100">
                    <div className="space-y-4">
                      <div>
                        <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Domain
                        </span>
                        <span className="text-sm font-semibold text-black">
                          {selectedCustomer.domain
                            ? getDomainLabel(selectedCustomer.domain) || selectedCustomer.domain
                            : 'None'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Email address
                        </span>
                        <span className="text-sm font-semibold text-black">
                          {selectedCustomer.email || 'N/A'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Contact person
                        </span>
                        <span className="text-sm font-semibold text-black">
                          {selectedCustomer.contact_person || 'N/A'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Status
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded text-xs font-bold uppercase inline-block mt-1 ${
                            selectedCustomer.status === 'active'
                              ? 'bg-success-container-50 text-green-700 border border-green-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {selectedCustomer.status}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Address
                        </span>
                        <span className="text-sm font-semibold text-black block whitespace-pre-line leading-relaxed">
                          {selectedCustomer.address || 'N/A'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Custom Plugins
                        </span>
                        <span className="text-sm font-semibold text-black block mt-1">
                          {selectedCustomer.custom_plugins_enabled ? (
                            <span className="text-emerald-700 font-bold">Enabled</span>
                          ) : (
                            <span className="text-gray-500">Disabled</span>
                          )}
                        </span>
                      </div>
                      {selectedCustomer.custom_plugins_enabled && (
                        <div>
                          <span className="block text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                            Plugin Storage Path
                          </span>
                          <span className="text-sm font-mono font-semibold text-black block mt-1">
                            {selectedCustomer.plugin_storage_path || 'Default'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* STORY-TENANT-PROTECT-001: Tenant Protection Lock / Unlock Control inside Details & Info */}
                  <div
                    data-testid="tenant-protection-panel"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50/70 p-4"
                  >
                    <div className="space-y-1">
                      <span className="block text-[10px] text-gray-500 uppercase font-bold tracking-wider">
                        Tenant Protection
                      </span>
                      <div className="flex items-center gap-2">
                        {selectedCustomer.is_protected ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 border border-amber-200">
                            <Lock className="h-3.5 w-3.5" /> Protected (Locked)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 border border-slate-200">
                            <Unlock className="h-3.5 w-3.5" /> Unprotected (Unlocked)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">
                        {selectedCustomer.is_protected
                          ? 'This tenant is locked and cannot be deleted from single or bulk actions until unlocked.'
                          : 'This tenant is unlocked and can be deleted by a System Admin.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={toggleProtectionMutation.isPending}
                      onClick={() =>
                        toggleProtectionMutation.mutate({
                          id: selectedCustomer.id,
                          isProtected: !selectedCustomer.is_protected,
                        })
                      }
                      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50 ${
                        selectedCustomer.is_protected
                          ? 'border border-amber-300 bg-white text-amber-800 hover:bg-amber-50'
                          : 'bg-amber-600 text-white hover:bg-amber-700'
                      }`}
                    >
                      {selectedCustomer.is_protected ? (
                        <>
                          <Unlock className="h-4 w-4" />
                          {toggleProtectionMutation.isPending ? 'Updating...' : 'Unlock Tenant'}
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4" />
                          {toggleProtectionMutation.isPending ? 'Updating...' : 'Lock Tenant'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {customerDetailTab === 'users' && (
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm p-6 space-y-4">
              <div className="flex justify-between items-center pb-2">
                <div>
                  <h4 className="text-md font-bold text-black">Customer Users</h4>
                  <p className="text-xs text-gray-500">
                    Manage directory users and admins associated with this tenant.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSelectedCustomerIdForUser(selectedCustomer.id);
                    const targetCust = selectedCustomer;
                    const roles = getRelevantRolesForDomains(
                      targetCust?.allowed_domains,
                      domainSchemas,
                      targetCust?.domain,
                    );
                    setCustomerUserRole(roles[0]?.role_type || 'tenant_user');
                    setShowAddCustomerUserModal(true);
                  }}
                  className="bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground rounded-lg hover:bg-primary/90 shadow-sm cursor-pointer"
                >
                  + Add User
                </button>
              </div>
              <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                      Username
                    </th>
                    <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Email</th>
                    <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Role</th>
                    <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {users
                    .filter((u) => u.customer_id === selectedCustomer.id)
                    .map((u, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-black font-semibold">
                          {u.name} ({u.username})
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">{u.email_id}</td>
                        <td className="px-4 py-3 text-sm text-gray-600 font-mono capitalize">
                          {u.role}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              u.status === 'active'
                                ? 'bg-success-container-50 text-green-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-right">
                          {u.role !== 'system_admin' && (
                            <button
                              onClick={() => handleDeleteUser(u)}
                              className="text-destructive hover:text-destructive font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  {users.filter((u) => u.customer_id === selectedCustomer.id).length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-gray-500 text-xs font-medium"
                      >
                        No users registered for this tenant.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {customerDetailTab === 'nodes' && (
            <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                <div>
                  <h4 className="text-md font-bold text-black">Nodes Catalog Access</h4>
                  <p className="text-xs text-gray-500 font-medium">
                    Enable or disable specific node access and customize parameters for this tenant.
                  </p>
                </div>
                <button
                  onClick={saveCustomerNodesConfig}
                  className="bg-primary px-4 py-2 text-xs font-bold text-primary-foreground rounded-lg hover:bg-primary/90 flex items-center gap-1 shadow-sm cursor-pointer"
                >
                  Save Config
                </button>
              </div>
              {customerNodesLoading ? (
                <div className="py-8 text-center text-sm text-gray-500">
                  Loading customer nodes...
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 pt-2">
                  {/* ==============================================================================
                  // ARRAY SAFEGUARD FOR CUSTOMER NODES RENDERING
                  // ============================================================================== */}
                  {Array.isArray(customerNodes) && customerNodes.length > 0 ? (
                    customerNodes.map((n, idx) => (
                      <div
                        key={idx}
                        className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50/50"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <h5 className="text-sm font-semibold text-black">
                              {n.label || n.node_name}
                            </h5>
                            <span className="text-[10px] text-gray-400 font-mono">
                              Type: {n.node_name}
                            </span>
                          </div>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={n.is_enabled}
                              onChange={(e) => {
                                const updated = [
                                  ...(Array.isArray(customerNodes) ? customerNodes : []),
                                ];
                                updated[idx] = { ...updated[idx], is_enabled: e.target.checked };
                                setCustomerNodes(updated);
                              }}
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                          </label>
                        </div>
                        <div>
                          <label className="block text-[10px] text-gray-400 uppercase font-bold mb-1">
                            Custom Overrides (JSON)
                          </label>
                          <textarea
                            rows={2}
                            value={
                              typeof n.properties === 'string'
                                ? n.properties
                                : JSON.stringify(n.properties || {})
                            }
                            onChange={(e) => {
                              const updated = [
                                ...(Array.isArray(customerNodes) ? customerNodes : []),
                              ];
                              updated[idx] = { ...updated[idx], properties: e.target.value };
                              setCustomerNodes(updated);
                            }}
                            placeholder="{}"
                            className="w-full text-xs font-mono rounded-lg border border-gray-200 p-2 text-black focus:border-primary focus:outline-none bg-white"
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 py-8 text-center text-sm text-gray-500">
                      No nodes available for this customer.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {customerDetailTab === 'metrics' && (
            <div className="bg-white border border-outline rounded-xl p-6 shadow-sm space-y-6">
              <div className="flex justify-between items-center pb-2 border-b border-border">
                <div>
                  <h4 className="text-md font-bold text-black font-semibold">
                    Observability Trace Log
                  </h4>
                  <p className="text-xs text-gray-500 font-medium">
                    Live trace records for workflows running on {selectedCustomer.name}.
                  </p>
                </div>
              </div>
              {customerMetricsSummary && (
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-blue-50/30 border border-blue-100 rounded-xl p-4">
                    <span className="block text-xs font-bold text-gray-500 uppercase">
                      Total Requests
                    </span>
                    <span className="text-2xl font-bold text-primary">
                      {customerMetricsSummary.total_requests}
                    </span>
                  </div>
                  <div className="bg-blue-50/30 border border-blue-100 rounded-xl p-4">
                    <span className="block text-xs font-bold text-gray-500 uppercase">
                      Avg Latency
                    </span>
                    <span className="text-2xl font-bold text-primary">
                      {customerMetricsSummary.avg_latency_ms}ms
                    </span>
                  </div>
                  <div className="bg-blue-50/30 border border-blue-100 rounded-xl p-4">
                    <span className="block text-xs font-bold text-gray-500 uppercase">
                      Error Rate
                    </span>
                    <span className="text-2xl font-bold text-red-600">
                      {customerMetricsSummary.error_rate}%
                    </span>
                  </div>
                </div>
              )}
              <div className="space-y-4">
                <div className="rounded-table border border-border bg-card overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                          Timestamp
                        </th>
                        <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                          Trace ID
                        </th>
                        <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                          Workflow
                        </th>
                        <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 font-mono text-xs">
                      {customerTracesLoading ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-6 text-center text-gray-500 text-xs font-medium"
                          >
                            Loading traces...
                          </td>
                        </tr>
                      ) : (
                        customerTraces.map((m, idx) => (
                          <tr key={idx} className="hover:bg-surface-container">
                            <td className="px-4 py-3 text-gray-600">
                              {new Date(m.timestamp * 1000).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-gray-800 font-semibold">{m.trace_id}</td>
                            <td className="px-4 py-3 text-gray-800 font-semibold">
                              {m.workflow_id}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  m.status === 'success' || m.status === 'completed'
                                    ? 'bg-success-container-50 text-green-700'
                                    : 'bg-red-50 text-red-700'
                                }`}
                              >
                                {m.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                      {!customerTracesLoading && customerTraces.length === 0 && (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-8 text-center text-gray-500 text-xs font-medium"
                          >
                            No activity or execution traces recorded in current time range.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <IconMap.users className="h-5 w-5 text-gray-400" />
              <h2 className="text-xl font-semibold text-black">Customer Management</h2>
            </div>
            <div className="flex items-center gap-2">
              {allowBulkTenantDelete && selectedCustomerIds.length > 0 && (
                <button
                  type="button"
                  disabled={bulkDeleteCustomersMutation.isPending}
                  onClick={handleBulkDeleteSelected}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  {bulkDeleteCustomersMutation.isPending
                    ? 'Deleting...'
                    : `Delete Selected (${selectedCustomerIds.length})`}
                </button>
              )}
              <button
                onClick={() => setShowAddCustomerModal(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 shadow-sm transition-all cursor-pointer"
              >
                <IconMap.plus className="h-4 w-4" /> Add Customer
              </button>
            </div>
          </div>
          <div className="rounded-table border border-border bg-card shadow-xs overflow-x-auto animate-fade-in">
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {allowBulkTenantDelete && (
                    <th className="w-10 px-4 py-3 text-xs text-gray-500 uppercase font-bold">
                      <input
                        type="checkbox"
                        aria-label="Select all deletable tenants"
                        data-testid="select-all-tenants-checkbox"
                        checked={allDeletableSelected}
                        disabled={deletableCustomers.length === 0}
                        onChange={handleToggleSelectAll}
                        title="Select all unprotected tenants (protected tenants are exempted)"
                        className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3 text-xs text-gray-500 uppercase font-bold">
                    Plugin Name
                  </th>
                  <th className="px-4 py-3 text-xs text-gray-500 uppercase font-bold">Domain</th>
                  <th className="px-4 py-3 text-xs text-gray-500 uppercase font-bold">
                    Custom Plugins
                  </th>
                  <th className="px-4 py-3 text-xs text-gray-500 uppercase font-bold">
                    Plugins Storage Path
                  </th>
                  <th className="px-4 py-3 text-xs text-gray-500 uppercase font-bold">Status</th>
                  <th className="px-4 py-3 text-xs text-gray-500 uppercase font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {customers.map((c, i) => {
                  const locked = isTenantProtected(c);
                  const isSelected = selectedCustomerIds.includes(c.id);
                  return (
                    <tr
                      key={c.id || i}
                      onClick={() => {
                        setSelectedCustomer(c);
                        setCustomerDetailTab('details');
                      }}
                      className="hover:bg-gray-50 cursor-pointer transition-colors"
                    >
                      {allowBulkTenantDelete && (
                        <td
                          className="w-10 px-4 py-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select ${c.name}`}
                            checked={isSelected}
                            disabled={locked}
                            onChange={() => handleToggleSelectCustomer(c)}
                            title={
                              locked
                                ? 'Protected tenant is exempted from bulk deletion'
                                : `Select ${c.name}`
                            }
                            className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 text-sm text-black font-medium flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: c.color_schema || '#2563eb' }}
                        ></span>
                        <span>{c.name}</span>
                        {locked && (
                          <span
                            title="Tenant is protected"
                            aria-label="Protected tenant"
                            data-testid="tenant-protected-lock"
                            className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 border border-amber-200"
                          >
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {c.domain ? (
                          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-700">
                            {getDomainLabel(c.domain) || c.domain}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400 italic">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm" onClick={(e) => e.stopPropagation()}>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={c.custom_plugins_enabled || false}
                            onChange={() => handleTogglePlugins(c)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                        </label>
                      </td>
                      <td
                        className="px-4 py-3 text-sm text-gray-600"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs">
                            {c.plugin_storage_path || 'Default'}
                          </span>
                          <button
                            onClick={() => handleUpdateStoragePath(c)}
                            className="p-1 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-600 cursor-pointer"
                            title="Edit Storage Path"
                            aria-label="Edit storage path"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                            c.status === 'active'
                              ? 'bg-success-container-50 text-green-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3 text-sm"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomerIdForUser(c.id);
                              const roles = getRelevantRolesForDomains(
                                c?.allowed_domains,
                                domainSchemas,
                                c?.domain,
                              );
                              setCustomerUserRole(roles[0]?.role_type || 'tenant_user');
                              setShowAddCustomerUserModal(true);
                            }}
                            title="Add User"
                            aria-label={`Add User to ${c.name}`}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 hover:text-blue-800 transition-colors cursor-pointer"
                          >
                            <UserPlus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleManageCustomerNodes(c)}
                            title="Manage Nodes"
                            aria-label={`Manage Nodes for ${c.name}`}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-primary hover:bg-primary/5 hover:text-primary/80 transition-colors cursor-pointer"
                          >
                            <Settings className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={locked || deleteCustomerMutation.isPending}
                            onClick={() => handleDeleteCustomer(c)}
                            title={locked ? 'Tenant is protected' : 'Delete Tenant'}
                            aria-label={
                              locked ? `Delete ${c.name} (protected)` : `Delete ${c.name}`
                            }
                            className={`inline-flex items-center justify-center rounded-lg p-1.5 transition-colors ${
                              locked
                                ? 'text-gray-300 cursor-not-allowed'
                                : 'text-red-600 hover:bg-red-50 hover:text-red-800 cursor-pointer'
                            }`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {customers.length === 0 && (
                  <tr>
                    <td
                      colSpan={allowBulkTenantDelete ? 7 : 6}
                      className="py-12 text-center text-gray-500 text-sm font-medium"
                    >
                      No customers configured. Click "Add Customer" to configure the first tenant.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Customer Modal */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-7xl rounded-2xl bg-white p-8 shadow-xl border border-gray-100">
            <h3 className="text-xl font-bold text-black mb-4">Add Customer Tenant</h3>
            <form onSubmit={handleAddCustomer} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                  placeholder="e.g. Acme Corp"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  Domain{' '}
                  <span className="text-[10px] text-gray-400 font-normal lowercase">
                    (reference only)
                  </span>
                </label>
                <select
                  value={newCustomerDomain}
                  onChange={(e) => setNewCustomerDomain(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white cursor-pointer"
                >
                  <option value="">Select Domain (Reference Only)</option>
                  {domainSchemas.map((d: any) => (
                    <option key={d.id} value={d.domain_key || d.name}>
                      {d.name || d.domain_key}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                    Icon Name
                  </label>
                  <input
                    type="text"
                    value={newCustomerIcon}
                    onChange={(e) => setNewCustomerIcon(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                    Primary Theme Color
                  </label>
                  <input
                    type="color"
                    value={newCustomerColor}
                    onChange={(e) => setNewCustomerColor(e.target.value)}
                    className="w-full h-10 border border-gray-200 rounded-lg bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  Secondary Theme Color
                </label>
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <input
                    aria-label="New tenant secondary theme color"
                    type="color"
                    value={newCustomerSecondaryColor}
                    onChange={(e) => setNewCustomerSecondaryColor(e.target.value)}
                    className="h-10 w-16 cursor-pointer rounded border border-slate-200 bg-white p-1"
                  />
                  <span className="text-sm text-slate-600">
                    Used for subtle selected-menu backgrounds
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={newCustomerEmail}
                    onChange={(e) => setNewCustomerEmail(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                    placeholder="billing@tenant.com"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={newCustomerContactPerson}
                    onChange={(e) => setNewCustomerContactPerson(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                    placeholder="John Doe"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  Address
                </label>
                <textarea
                  rows={2}
                  value={newCustomerAddress}
                  onChange={(e) => setNewCustomerAddress(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                  placeholder="123 Corporate Way, City, State"
                />
              </div>
              <div className="border border-gray-100 rounded-lg p-3 bg-gray-50 space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="newCustomerPluginsEnabled"
                    checked={newCustomerPluginsEnabled}
                    onChange={(e) => setNewCustomerPluginsEnabled(e.target.checked)}
                    className="rounded text-primary focus:ring-blue-500 w-4.5 h-4.5"
                  />
                  <label
                    htmlFor="newCustomerPluginsEnabled"
                    className="text-xs font-bold uppercase text-gray-500 cursor-pointer"
                  >
                    Enable Custom Plugins
                  </label>
                </div>
                {newCustomerPluginsEnabled && (
                  <div className="mt-3">
                    <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                      Plugins Storage Path
                    </label>
                    <input
                      type="text"
                      value={newCustomerStoragePath}
                      onChange={(e) => setNewCustomerStoragePath(e.target.value)}
                      className="w-full rounded-lg border border-outline p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                      placeholder="e.g. plugins/nodes/acme"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-gray-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-primary px-6 py-2 text-sm font-bold text-primary-foreground rounded-lg shadow-md hover:bg-primary/90 transition-all cursor-pointer"
                >
                  Create Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Customer User Modal */}
      {showAddCustomerUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-xl border border-gray-100">
            <h3 className="text-xl font-bold text-black mb-4">Add User</h3>
            <form onSubmit={handleAddCustomerUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  User Name
                </label>
                <input
                  type="text"
                  required
                  value={customerUserName}
                  onChange={(e) => setCustomerUserName(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                  placeholder="e.g. John Doe"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  User Email
                </label>
                <input
                  type="email"
                  required
                  value={customerUserEmail}
                  onChange={(e) => setCustomerUserEmail(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                  placeholder="e.g. user@acme.com"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  Temporary Password
                </label>
                <input
                  type="password"
                  required
                  value={customerUserPassword}
                  onChange={(e) => setCustomerUserPassword(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                  placeholder="••••••••"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                  Assigned Role
                </label>
                <select
                  value={customerUserRole}
                  onChange={(e) => setCustomerUserRole(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 p-2 text-sm text-black focus:border-primary focus:outline-none bg-white"
                >
                  {getRelevantRolesForDomains(
                    (
                      customers.find((c) => String(c.id) === String(selectedCustomerIdForUser)) ||
                      selectedCustomer
                    )?.allowed_domains,
                    domainSchemas,
                    (
                      customers.find((c) => String(c.id) === String(selectedCustomerIdForUser)) ||
                      selectedCustomer
                    )?.domain,
                  ).map((r) => (
                    <option key={r.role_type} value={r.role_type}>
                      {r.role_name}
                    </option>
                  ))}
                </select>
                {(
                  customers.find((c) => String(c.id) === String(selectedCustomerIdForUser)) ||
                  selectedCustomer
                )?.domain && (
                  <p className="text-[11px] text-gray-400 mt-1">
                    Domain reference:{' '}
                    <span className="font-semibold text-gray-600 uppercase">
                      {getDomainLabel(
                        (
                          customers.find(
                            (c) => String(c.id) === String(selectedCustomerIdForUser),
                          ) || selectedCustomer
                        ).domain,
                      )}
                    </span>
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerUserModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-gray-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-primary px-6 py-2 text-sm font-bold text-primary-foreground rounded-lg shadow-md hover:bg-primary/90 transition-all cursor-pointer"
                >
                  Add User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Customer Nodes Modal */}
      {showNodesModal && selectedCustomerForNodes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="flex h-[85vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden border border-gray-100 animate-in fade-in zoom-in-95 duration-155">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b bg-gray-50 px-4 py-3">
              <div>
                <h3 className="text-lg font-bold text-black">
                  Manage Customer Nodes: {selectedCustomerForNodes.name}
                </h3>
                <p className="text-xs text-gray-500 font-medium">
                  Assign which nodes are active for this customer, and configure specific defaults
                  or credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNodesModal(false)}
                className="text-gray-400 hover:text-on-surface-variant transition-colors cursor-pointer"
              >
                <IconMap.x className="h-6 w-6" />
              </button>
            </div>

            {/* Main Content Pane */}
            <div className="flex-1 flex overflow-hidden">
              {configuringNode ? (
                /* Designing/Configuring Single Node Sub-view */
                <div className="flex-1 flex flex-col h-full bg-white">
                  <div className="border-b px-4 py-3 bg-gray-50/50 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-gray-500">
                      <button
                        type="button"
                        onClick={() => setConfiguringNode(null)}
                        className="hover:text-primary transition-colors cursor-pointer"
                      >
                        Node Library
                      </button>
                      <span>&gt;</span>
                      <span className="text-gray-900 font-bold">
                        {configuringNode.label || configuringNode.name} Override
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfiguringNode(null)}
                      className="text-xs text-primary font-bold hover:underline cursor-pointer"
                    >
                      Back to Catalog
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <div className="flex items-start gap-4">
                      <div className="h-12 w-12 rounded-xl bg-blue-50 flex items-center justify-center text-primary border flex-shrink-0">
                        {IconMap[configuringNode.icon] ? (
                          React.createElement(IconMap[configuringNode.icon], {
                            className: 'h-6 w-6',
                          })
                        ) : (
                          <Info className="h-6 w-6" />
                        )}
                      </div>
                      <div>
                        <h4 className="font-bold text-black text-base">
                          {configuringNode.label || configuringNode.name}
                        </h4>
                        <p className="text-xs text-gray-500 mt-1">
                          {configuringNode.description || 'No description available for this node.'}
                        </p>
                      </div>
                    </div>

                    <div className="border-t pt-4 space-y-4">
                      <h5 className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                        Configure Overrides
                      </h5>
                      <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
                        <Info className="h-4 w-4 mt-0.5 text-amber-600 flex-shrink-0" />
                        <div>
                          These properties override the global default values specifically for runs
                          originating from{' '}
                          <span className="font-bold">{selectedCustomerForNodes.name}</span>.
                          Sensitive values (like passwords or API keys) are saved securely.
                        </div>
                      </div>

                      {/* BLOCK COMMENT: Isolated Node Testing (Debug Mode) toggle switch */}
                      <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex items-center justify-between">
                        <div>
                          <h5 className="text-xs font-bold text-primary">
                            Isolated Node Testing (Debug Mode)
                          </h5>
                          <p className="text-[11px] text-primary mt-0.5">
                            Allow administrators & developers to execute single-node playground
                            tests in isolation for this tenant.
                          </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={
                              (customerNodeProperties[configuringNode.name] || {})
                                .allow_node_testing === true
                            }
                            onChange={() => handleToggleTestingAllowed(configuringNode.name)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:translate-x-full peer-checked:bg-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all"></div>
                        </label>
                      </div>

                      {/* Overrides form */}
                      <div className="space-y-4 max-w-7xl">
                        {configuringNode.properties?.length > 0 ? (
                          configuringNode.properties.map((prop: any) => {
                            const val = (customerNodeProperties[configuringNode.name] || {})[
                              prop.key
                            ];
                            return (
                              <div key={prop.key} className="space-y-1.5">
                                <div className="flex justify-between">
                                  <label className="text-xs font-semibold text-gray-700">
                                    {prop.label || prop.key}
                                  </label>
                                  <span className="text-[10px] text-gray-400 font-mono capitalize">
                                    {prop.type || 'string'}
                                  </span>
                                </div>
                                {prop.description && (
                                  <p className="text-[10px] text-gray-500 leading-normal">
                                    {prop.description}
                                  </p>
                                )}
                                {renderCustomerPropertyInput(prop, val, configuringNode.name)}
                              </div>
                            );
                          })
                        ) : (
                          <div className="text-xs text-gray-500 italic py-4">
                            No configurable properties defined for this node.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="border-t bg-gray-50 px-6 py-3 flex justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfiguringNode(null)}
                      className="bg-primary hover:bg-primary/90 px-5 py-2 text-xs font-bold text-primary-foreground rounded-lg shadow-sm cursor-pointer"
                    >
                      Done Override
                    </button>
                  </div>
                </div>
              ) : (
                /* Node list / Grid Library view */
                <div className="flex-1 flex flex-col h-full bg-slate-50/20">
                  {/* Sub-header actions */}
                  <div className="px-4 py-3 bg-white border-b flex items-center justify-between shrink-0 flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      {/* Search */}
                      <div className="relative">
                        <input
                          type="text"
                          value={nodeSearchQuery}
                          onChange={(e) => setNodeSearchQuery(e.target.value)}
                          placeholder="Search nodes..."
                          className="w-48 bg-white border border-gray-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-black focus:outline-none focus:border-primary"
                        />
                        <IconMap.search className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                      </div>

                      {/* Bulk Controls */}
                      {Object.keys(selectedNodesForBulk).filter((k) => selectedNodesForBulk[k])
                        .length > 0 && (
                        <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-100 rounded-lg p-0.5 animate-fade-in">
                          <button
                            type="button"
                            onClick={() => handleBulkToggle(true)}
                            className="px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-white rounded transition-all cursor-pointer"
                          >
                            Enable
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBulkToggle(false)}
                            className="px-2 py-1 text-[10px] font-bold text-destructive hover:bg-white rounded transition-all cursor-pointer"
                          >
                            Disable
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleSelectAllForBulk}
                          className="text-[10px] text-gray-500 hover:text-primary font-bold hover:underline cursor-pointer"
                        >
                          Select All
                        </button>
                        <span className="text-gray-300 text-xs">|</span>
                        <button
                          type="button"
                          onClick={handleDeselectAllForBulk}
                          className="text-[10px] text-gray-500 hover:text-primary font-bold hover:underline cursor-pointer"
                        >
                          Deselect All
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleBulkEnableAll}
                          className="text-[10px] text-primary font-bold hover:underline cursor-pointer"
                        >
                          Enable All
                        </button>
                        <span className="text-gray-300 text-xs">|</span>
                        <button
                          type="button"
                          onClick={handleBulkDisableAll}
                          className="text-[10px] text-red-600 font-bold hover:underline cursor-pointer"
                        >
                          Disable All
                        </button>
                      </div>

                      {/* Layout Mode */}
                      <div className="flex items-center bg-gray-100 rounded-lg p-0.5 border">
                        <button
                          type="button"
                          onClick={() => setNodeViewMode('grid')}
                          className={`p-1 rounded cursor-pointer ${
                            nodeViewMode === 'grid'
                              ? 'bg-white shadow-xs text-primary'
                              : 'text-gray-400 hover:text-gray-655'
                          }`}
                        >
                          <IconMap.workflow className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setNodeViewMode('list')}
                          className={`p-1 rounded cursor-pointer ${
                            nodeViewMode === 'list'
                              ? 'bg-white shadow-xs text-primary'
                              : 'text-gray-400 hover:text-gray-655'
                          }`}
                        >
                          <IconMap.list className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Node Library Grid/List */}
                  <div className="flex-1 overflow-y-auto p-4">
                    {nodeViewMode === 'grid' ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {agents
                          .filter(
                            (n) =>
                              !nodeSearchQuery.trim() ||
                              n.name.toLowerCase().includes(nodeSearchQuery.toLowerCase()),
                          )
                          .map((node) => {
                            const isChecked = !!customerNodeAssignments[node.name];
                            const isSelectForBulk = !!selectedNodesForBulk[node.name];

                            return (
                              <div
                                key={node.name}
                                className={`border rounded-xl p-4 bg-white flex flex-col justify-between shadow-xs transition-all relative ${
                                  isChecked ? 'border-blue-200' : 'border-gray-200 opacity-75'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-4">
                                  <div className="flex gap-3">
                                    <input
                                      type="checkbox"
                                      checked={isSelectForBulk}
                                      onChange={(e) =>
                                        setSelectedNodesForBulk((prev) => ({
                                          ...prev,
                                          [node.name]: e.target.checked,
                                        }))
                                      }
                                      className="rounded border-gray-300 text-primary focus:ring-blue-500 mt-1 h-3.5 w-3.5"
                                    />
                                    <div className="h-10 w-10 bg-gray-50 border border-gray-100 rounded-lg flex items-center justify-center text-muted-foreground flex-shrink-0">
                                      {IconMap[node.icon] ? (
                                        React.createElement(IconMap[node.icon], {
                                          className: 'h-5 w-5',
                                        })
                                      ) : (
                                        <Info className="h-5 w-5" />
                                      )}
                                    </div>
                                    <div>
                                      <h5 className="text-sm font-bold text-black">
                                        {node.label || node.name}
                                      </h5>
                                      <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                                        {node.name}
                                      </p>
                                    </div>
                                  </div>

                                  {/* Toggle Node Allowed */}
                                  <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => handleToggleSingleAssignment(node.name)}
                                      className="sr-only peer"
                                    />
                                    <div className="w-8 h-4.5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-primary"></div>
                                  </label>
                                </div>

                                <div className="mt-3 text-xs text-gray-500 line-clamp-2 leading-relaxed">
                                  {node.description || 'No description available.'}
                                </div>

                                <div className="border-t mt-4 pt-3 flex justify-between items-center gap-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase border ${
                                        isChecked
                                          ? 'bg-success-container-50 text-green-700 border-green-100'
                                          : 'bg-red-50 text-red-700 border-red-100'
                                      }`}
                                    >
                                      {isChecked ? 'Allowed' : 'Disallowed'}
                                    </span>
                                    {/* BLOCK COMMENT: Testing Allowed toggle badge in Grid View */}
                                    <label
                                      className="flex items-center gap-1 cursor-pointer text-[10px] text-primary font-bold bg-primary/5 px-1.5 py-0.5 rounded border border-primary/20"
                                      title="Toggle isolated node testing (debug mode)"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={
                                          (customerNodeProperties[node.name] || {})
                                            .allow_node_testing === true
                                        }
                                        onChange={() => handleToggleTestingAllowed(node.name)}
                                        className="accent-primary h-3 w-3 cursor-pointer"
                                      />
                                      Testing
                                    </label>
                                  </div>
                                  {isChecked && (
                                    <button
                                      type="button"
                                      onClick={() => setConfiguringNode(node)}
                                      className="text-xs text-primary font-bold hover:underline cursor-pointer"
                                    >
                                      Configure Override
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    ) : (
                      /* List Mode */
                      <div className="rounded-table border border-border bg-card overflow-x-auto shadow-2xs">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 border-b">
                            <tr>
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase w-8"></th>
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase">
                                Node Type / ID
                              </th>
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase">
                                Description
                              </th>
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase text-center w-28">
                                Tenant Admin
                              </th>
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase text-center w-28">
                                User
                              </th>
                              {/* BLOCK COMMENT: Testing Allowed Column Header */}
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase text-center w-32">
                                Testing Allowed
                              </th>
                              <th className="px-4 py-2.5 font-bold text-gray-500 uppercase text-right w-36"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {agents
                              .filter(
                                (n) =>
                                  !nodeSearchQuery.trim() ||
                                  n.name.toLowerCase().includes(nodeSearchQuery.toLowerCase()),
                              )
                              .map((node) => {
                                const isChecked = !!customerNodeAssignments[node.name];
                                const isSelectForBulk = !!selectedNodesForBulk[node.name];

                                return (
                                  <tr key={node.name} className="hover:bg-surface-container">
                                    <td className="px-4 py-3">
                                      <input
                                        type="checkbox"
                                        checked={isSelectForBulk}
                                        onChange={(e) =>
                                          setSelectedNodesForBulk((prev) => ({
                                            ...prev,
                                            [node.name]: e.target.checked,
                                          }))
                                        }
                                        className="rounded border-gray-300 text-primary h-3.5 w-3.5"
                                      />
                                    </td>
                                    <td className="px-4 py-3">
                                      <div className="flex items-center gap-2">
                                        <div className="h-6 w-6 rounded bg-gray-50 flex items-center justify-center text-gray-400 border shrink-0">
                                          {IconMap[node.icon] ? (
                                            React.createElement(IconMap[node.icon], {
                                              className: 'h-3.5 w-3.5',
                                            })
                                          ) : (
                                            <Info className="h-3.5 w-3.5" />
                                          )}
                                        </div>
                                        <div>
                                          <div className="font-bold text-black">
                                            {node.label || node.name}
                                          </div>
                                          <div className="text-[9px] text-muted-foreground font-mono">
                                            {node.name}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-4 py-3 text-gray-500 truncate max-w-sm">
                                      {node.description}
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => handleToggleSingleAssignment(node.name)}
                                        className="rounded border-gray-300 text-primary w-4 h-4 cursor-pointer"
                                        title="Visible / Allowed for Tenant Admin"
                                      />
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                      <input
                                        type="checkbox"
                                        checked={
                                          (customerNodeProperties[node.name] || {})
                                            .show_in_palette !== false
                                        }
                                        disabled={!isChecked}
                                        onChange={() => handleToggleShowInPalette(node.name)}
                                        className="rounded border-gray-300 text-blue-600 w-4 h-4 cursor-pointer disabled:opacity-40"
                                        title="Visible to Workflow Designers in Canvas Palette"
                                      />
                                    </td>
                                    {/* BLOCK COMMENT: Testing Allowed toggle checkbox cell */}
                                    <td className="px-4 py-3 text-center">
                                      <input
                                        type="checkbox"
                                        checked={
                                          (customerNodeProperties[node.name] || {})
                                            .allow_node_testing === true
                                        }
                                        onChange={() => handleToggleTestingAllowed(node.name)}
                                        className="rounded border-gray-300 text-primary w-4 h-4 cursor-pointer"
                                        title="Toggle isolated node testing (debug mode) for this node"
                                      />
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      {isChecked && (
                                        <button
                                          type="button"
                                          onClick={() => setConfiguringNode(node)}
                                          className="text-primary hover:text-blue-800 font-bold cursor-pointer"
                                        >
                                          Configure
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            {!configuringNode && (
              <div className="border-t bg-surface-container px-4 py-3 flex justify-between shrink-0">
                <span className="text-[10px] text-gray-400 font-bold pt-2 uppercase">
                  {
                    Object.keys(customerNodeAssignments).filter((k) => customerNodeAssignments[k])
                      .length
                  }{' '}
                  Nodes Allowed
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNodesModal(false)}
                    className="border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 rounded-lg hover:bg-gray-50 shadow-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCustomerNodes}
                    disabled={savingNodes}
                    className="bg-primary hover:bg-primary/90 px-4 py-2 text-xs font-bold text-primary-foreground rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingNodes ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                    Save Node Assignments
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

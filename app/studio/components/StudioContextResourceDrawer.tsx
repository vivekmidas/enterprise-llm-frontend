'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FileText, Loader2, Save, X } from 'lucide-react';
import { api } from '@/lib/api';
import { studioQueries } from '@/lib/queries';
import { slugify, toTitleCase } from '@/lib/utils';
import type {
  ContextResourceDetailResponse,
  ContextResourceMimeType,
  ContextResourceSourceType,
} from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioContextResourceDrawerProps {
  open: boolean;
  onClose: () => void;
  customerId?: string | null;
  editResourceId?: string | null;
  onSaved?: (saved: ContextResourceDetailResponse) => void;
}

export default function StudioContextResourceDrawer({
  open,
  onClose,
  customerId,
  editResourceId,
  onSaved,
}: StudioContextResourceDrawerProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(open, onClose);
  const queryClient = useQueryClient();
  const isEdit = Boolean(editResourceId);

  const [sourceType, setSourceType] = useState<ContextResourceSourceType>('STATIC_DOC');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [uri, setUri] = useState('');
  const [uriTouched, setUriTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [mimeType, setMimeType] = useState<ContextResourceMimeType>('text/markdown');
  const [content, setContent] = useState('');
  const [kbId, setKbId] = useState('');
  const [isMcpExposed, setIsMcpExposed] = useState(true);
  const [isEnabled, setIsEnabled] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const detailQuery = useQuery({
    ...studioQueries.contextResourceDetail(editResourceId, customerId),
    enabled: open && isEdit,
  });
  const kbQuery = useQuery({
    ...studioQueries.resourceKnowledgeBases(customerId),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (!isEdit) {
      setSourceType('STATIC_DOC');
      setName('');
      setSlug('');
      setSlugTouched(false);
      setUri('');
      setUriTouched(false);
      setDescription('');
      setMimeType('text/markdown');
      setContent('');
      setKbId('');
      setIsMcpExposed(true);
      setIsEnabled(true);
    }
  }, [open, isEdit]);

  useEffect(() => {
    if (!open || !isEdit || !detailQuery.data) return;
    const d = detailQuery.data;
    setSourceType(d.source_type);
    setName(d.name);
    setSlug(d.slug);
    setSlugTouched(true);
    setUri(d.uri);
    setUriTouched(true);
    setDescription(d.description || '');
    setMimeType(d.mime_type);
    setContent(d.content || '');
    setKbId(d.knowledge_base_id || '');
    setIsMcpExposed(d.is_mcp_exposed);
    setIsEnabled(d.is_enabled);
  }, [open, isEdit, detailQuery.data]);

  const effectiveSlug = slug || slugify(name);
  const effectiveUri =
    uriTouched && uri.trim()
      ? uri.trim()
      : `${sourceType === 'KNOWLEDGE_BASE' ? 'kb://' : 'doc://'}${effectiveSlug || 'resource'}`;

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error('Name is required.');
      if (!effectiveSlug) throw new Error('Slug must start with a lowercase letter.');
      if (sourceType === 'STATIC_DOC' && !content.trim()) {
        throw new Error('Static document content is required.');
      }
      if (sourceType === 'KNOWLEDGE_BASE' && !kbId) {
        throw new Error('Select a Knowledge Base.');
      }

      if (isEdit && editResourceId) {
        return api.updateContextResource(
          editResourceId,
          {
            name: name.trim(),
            description: description.trim() || null,
            uri: effectiveUri,
            mime_type: sourceType === 'STATIC_DOC' ? mimeType : 'application/json',
            content: sourceType === 'STATIC_DOC' ? content : undefined,
            knowledge_base_id: sourceType === 'KNOWLEDGE_BASE' ? kbId : undefined,
            is_mcp_exposed: isMcpExposed,
            is_enabled: isEnabled,
          },
          customerId ?? undefined,
        );
      }

      return api.createContextResource({
        name: name.trim(),
        slug: effectiveSlug,
        description: description.trim() || null,
        uri: effectiveUri,
        source_type: sourceType,
        mime_type: sourceType === 'STATIC_DOC' ? mimeType : 'application/json',
        content: sourceType === 'STATIC_DOC' ? content : null,
        knowledge_base_id: sourceType === 'KNOWLEDGE_BASE' ? kbId : null,
        is_mcp_exposed: isMcpExposed,
        is_enabled: isEnabled,
        customer_id: customerId ?? undefined,
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'context-resources'] });
      await queryClient.invalidateQueries({ queryKey: [...studioQueries.all(), 'context-resource-detail'] });
      onSaved?.(saved);
      onClose();
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save resource.');
    },
  });

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex justify-end bg-scrim backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit context resource' : 'New context resource'}
    >
      <div className="w-full md:w-1/2 bg-surface-container-low border-l border-outline-variant/60 shadow-2xl h-full flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/40">
          <div>
            <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground">
              {isEdit ? 'Edit Context Resource' : 'New Context Resource'}
            </p>
            <h2 className="text-base font-semibold text-foreground">
              {isEdit ? detailQuery.data?.name || 'Loading...' : 'Read-Only Context for Host / Agent'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-field text-muted-foreground hover:bg-surface-container-high hover:text-foreground"
            aria-label="Close resource drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-sm">
          {errorMsg && (
            <div className="rounded-field border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive ">
              {errorMsg}
            </div>
          )}

          {isEdit && detailQuery.isLoading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-xs">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading resource...
            </div>
          ) : (
            <>
              {!isEdit && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Source Type (Phase 1)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSourceType('STATIC_DOC')}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-field border text-xs font-medium transition ${
                        sourceType === 'STATIC_DOC'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-outline-variant/60 bg-surface-container text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                      Static Doc / Policy
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceType('KNOWLEDGE_BASE')}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-field border text-xs font-medium transition ${
                        sourceType === 'KNOWLEDGE_BASE'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-outline-variant/60 bg-surface-container text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <BookOpen className="h-4 w-4" />
                      Knowledge Base
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Name</label>
                  <input
                    value={name}
                    onChange={(e) => {
                      const formatted = toTitleCase(e.target.value);
                      setName(formatted);
                      if (!slugTouched && !isEdit) setSlug(slugify(formatted));
                    }}
                    onBlur={() => setName((prev) => toTitleCase(prev))}
                    placeholder="Refund Policy 2026"
                    className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Slug</label>
                  <input
                    value={slug}
                    disabled={isEdit}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="refund_policy"
                    className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs font-mono text-foreground disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Resource URI (MCP <span className="font-mono">resources/read</span>)
                </label>
                <input
                  value={uriTouched ? uri : effectiveUri}
                  onChange={(e) => {
                    setUriTouched(true);
                    setUri(e.target.value);
                  }}
                  placeholder={sourceType === 'KNOWLEDGE_BASE' ? 'kb://support-runbooks' : 'doc://refund-policy'}
                  className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs font-mono text-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="When and why the host/agent should attach this context"
                  className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs text-foreground"
                />
              </div>

              {sourceType === 'STATIC_DOC' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">MIME Type</label>
                    <select
                      value={mimeType}
                      onChange={(e) => setMimeType(e.target.value as ContextResourceMimeType)}
                      className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs font-mono text-foreground"
                    >
                      <option value="text/markdown">text/markdown</option>
                      <option value="text/plain">text/plain</option>
                      <option value="application/json">application/json</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Content</label>
                    <textarea
                      rows={8}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="# Policy\nWrite stable reference context here..."
                      className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs font-mono text-foreground"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Knowledge Base</label>
                  <select
                    value={kbId}
                    onChange={(e) => setKbId(e.target.value)}
                    className="w-full rounded-field border border-outline-variant/60 bg-surface-container px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">Select a Knowledge Base...</option>
                    {(kbQuery.data?.items || []).map((kb) => (
                      <option key={kb.id} value={kb.id}>
                        {kb.name} {kb.is_system ? '(System)' : ''}
                      </option>
                    ))}
                  </select>
                  {kbQuery.isLoading && (
                    <p className="text-xs text-muted-foreground mt-1">Loading knowledge bases...</p>
                  )}
                </div>
              )}

              <div className="rounded-field border border-outline-variant/50 bg-surface-container p-3 space-y-2.5 text-xs">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span>
                    <span className="font-medium text-foreground block">Expose via MCP Server</span>
                    <span className="text-muted-foreground">
                      Available to external clients on <span className="font-mono">resources/list</span> &amp;{' '}
                      <span className="font-mono">resources/read</span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isMcpExposed}
                    onChange={(e) => setIsMcpExposed(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer pt-2 border-t border-outline-variant/30">
                  <span className="font-medium text-foreground">Enabled</span>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-outline-variant/40 bg-surface-container-low">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-field border border-outline-variant/60 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-field bg-primary text-on-primary text-xs font-medium hover:opacity-90 disabled:opacity-50"
          >
            {saveMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {isEdit ? 'Save Changes' : 'Create Resource'}
          </button>
        </div>
      </div>
    </div>
  );
}

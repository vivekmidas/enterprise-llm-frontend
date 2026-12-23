'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Plug, X } from 'lucide-react';
import { BACKEND_URL } from '@/lib/api';
import { useModalFocus } from './useModalFocus';

export interface McpModalTool {
  name: string;
  slug: string;
  description?: string | null;
  is_mcp_exposed: boolean;
  mcp_tool_spec?: Record<string, any> | null;
}

interface StudioToolMcpModalProps {
  tool: McpModalTool | null;
  onClose: () => void;
}

/**
 * Popup displaying formatted Anthropic MCP Tool JSON schema and Gateway MCP Server endpoint
 * with 1-click Copy buttons.
 */
export default function StudioToolMcpModal({ tool, onClose }: StudioToolMcpModalProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(tool), onClose);
  const [copiedField, setCopiedField] = useState<'url' | 'spec' | 'client' | null>(null);

  useEffect(() => {
    if (!tool) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tool, onClose]);

  if (!tool) return null;

  const mcpEndpointUrl = `${BACKEND_URL}/api/mcp`;
  const formattedToolSpec = JSON.stringify(
    tool.mcp_tool_spec ?? {
      name: tool.slug,
      description: tool.description,
      inputSchema: { type: 'object', properties: {} },
    },
    null,
    2,
  );
  const formattedClientConfig = JSON.stringify(
    {
      mcpServers: {
        'enterprise-llm-gateway': {
          type: 'http',
          url: mcpEndpointUrl,
          headers: {
            Authorization: 'Bearer <YOUR_TENANT_API_KEY>',
          },
        },
      },
    },
    null,
    2,
  );

  const handleCopy = async (text: string, key: 'url' | 'spec' | 'client') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Anthropic MCP Configuration for ${tool.name}`}
    >
      <div className="fixed inset-0 bg-foreground/40 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl bg-card text-card-foreground rounded-card shadow-2xl border border-border flex flex-col max-h-[88vh] overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-card bg-primary/10 text-primary shrink-0">
              <Plug className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-foreground truncate">
                Anthropic MCP Registry — {tool.name}
              </h2>
              <p className="text-xs font-mono text-muted-foreground truncate">{tool.slug}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close MCP JSON dialog"
            className="p-1.5 rounded-field text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Endpoint URL */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wider text-muted-foreground">
                Gateway MCP Server Endpoint (JSON-RPC 2.0)
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-semibold ${
                  tool.is_mcp_exposed
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-secondary text-muted-foreground'
                }`}
              >
                {tool.is_mcp_exposed ? 'Exposed to MCP' : 'Not Exposed'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-card bg-secondary border border-border">
              <code className="font-mono text-foreground truncate">{mcpEndpointUrl}</code>
              <button
                type="button"
                onClick={() => handleCopy(mcpEndpointUrl, 'url')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field bg-card border border-border font-semibold text-foreground hover:bg-secondary shrink-0 cursor-pointer"
              >
                {copiedField === 'url' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Copy URL</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Anthropic MCP Tool Schema */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wider text-muted-foreground">
                MCP Tool Definition (tools/list)
              </span>
              <button
                type="button"
                onClick={() => handleCopy(formattedToolSpec, 'spec')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field bg-card border border-border font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                {copiedField === 'spec' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 rounded-card bg-secondary border border-border font-mono text-foreground overflow-x-auto max-h-60 overflow-y-auto">
              {formattedToolSpec}
            </pre>
          </div>

          {/* Claude / Anthropic Client Snippet */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wider text-muted-foreground">
                Claude / MCP Client Configuration
              </span>
              <button
                type="button"
                onClick={() => handleCopy(formattedClientConfig, 'client')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field bg-card border border-border font-semibold text-foreground hover:bg-secondary cursor-pointer"
              >
                {copiedField === 'client' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Copy Config</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3.5 rounded-card bg-secondary border border-border font-mono text-foreground overflow-x-auto">
              {formattedClientConfig}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

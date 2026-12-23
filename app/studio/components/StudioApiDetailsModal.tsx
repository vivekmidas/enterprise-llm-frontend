'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Code2, Copy, Link2, Loader2, ShieldCheck, Terminal, X } from 'lucide-react';
import { api, BACKEND_URL } from '@/lib/api';
import type { StudioAssetType } from '@/lib/types/studio';
import { useModalFocus } from './useModalFocus';

interface StudioApiDetailsModalProps {
  asset: {
    id: string;
    name: string;
    asset_type: StudioAssetType;
    is_enabled: boolean;
  } | null;
  onClose: () => void;
}

export default function StudioApiDetailsModal({ asset, onClose }: StudioApiDetailsModalProps) {
  const dialogRef = useModalFocus<HTMLDivElement>(Boolean(asset), onClose);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const specQuery = useQuery({
    queryKey: ['studio', 'invocation-spec', asset?.id ?? 'none'] as const,
    queryFn: () => api.getWorkflowInvocationSpec(asset!.id),
    enabled: Boolean(asset?.id),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (!asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [asset, onClose]);

  if (!asset) return null;

  const spec = specQuery.data;
  const fullUrl = spec?.url_path ? `${BACKEND_URL}${spec.url_path}` : `${BACKEND_URL}/workflows/${asset.id}/execute`;
  const webhookUrl = spec?.webhook_path ? `${BACKEND_URL}${spec.webhook_path}` : null;
  const samplePayloadStr = JSON.stringify(spec?.sample_payload || {}, null, 2);

  const curlSnippet = [
    `curl -X POST "${fullUrl}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "X-API-Key: gw_live_<YOUR_API_KEY>" \\`,
    `  -d '${JSON.stringify(spec?.sample_payload || {})}'`,
  ].join('\n');

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div ref={dialogRef} className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`API details for ${asset.name}`}>
      <div className="fixed inset-0 bg-scrim backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-card rounded-card border border-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <Code2 className="h-5 w-5 text-primary shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-foreground truncate">
                API &amp; Webhook Integration — {asset.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                Tenant-scoped REST endpoint, headers, and sample request contract
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API details modal"
            className="p-1.5 rounded-field text-muted-foreground hover:text-foreground hover:bg-surface-container-high cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {specQuery.isPending ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Loading invocation specification...
            </div>
          ) : specQuery.isError ? (
            <div className="p-4 rounded-card bg-error-container border border-destructive/30 text-xs text-destructive">
              Failed to load invocation spec for this asset.
            </div>
          ) : (
            <>
              {/* Direct Execution URL */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5" />
                  Direct Execution Endpoint
                </div>
                <div className="flex items-center gap-2 p-2.5 rounded-card bg-surface-container border border-outline-variant">
                  <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-mono text-xs font-bold shrink-0">
                    POST
                  </span>
                  <code className="text-xs font-mono text-foreground truncate flex-1">{fullUrl}</code>
                  <button
                    type="button"
                    onClick={() => handleCopy('url', fullUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field bg-card border border-outline-variant text-xs font-semibold text-foreground hover:bg-surface-container-high cursor-pointer shrink-0"
                  >
                    {copiedKey === 'url' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Optional Webhook URL */}
              {webhookUrl && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Webhook Trigger Alias
                  </div>
                  <div className="flex items-center gap-2 p-2.5 rounded-card bg-warning-container/70 border border-warning/40">
                    <span className="px-2 py-0.5 rounded-md bg-warning-container text-on-warning-container font-mono text-xs font-bold shrink-0">
                      POST
                    </span>
                    <code className="text-xs font-mono text-foreground truncate flex-1">
                      {webhookUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy('webhook', webhookUrl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-field bg-card border border-warning/40 text-xs font-semibold text-on-warning-container hover:bg-warning-container cursor-pointer shrink-0"
                    >
                      {copiedKey === 'webhook' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'webhook' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              )}

              {/* Headers */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Required Headers
                </div>
                <div className="rounded-card border border-outline-variant divide-y divide-outline-variant text-xs">
                  {Object.entries(spec?.headers || {}).map(([k, v]) => (
                    <div key={k} className="px-3.5 py-2 flex items-center justify-between gap-4">
                      <span className="font-mono font-semibold text-foreground">{k}</span>
                      <span className="font-mono text-muted-foreground truncate">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample Payload */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Sample Request Payload
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('payload', samplePayloadStr)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 cursor-pointer"
                  >
                    {copiedKey === 'payload' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === 'payload' ? 'Copied JSON' : 'Copy JSON'}
                  </button>
                </div>
                <pre className="p-3.5 rounded-card bg-inverse-surface text-inverse-on-surface text-xs font-mono overflow-x-auto max-h-48">
                  {samplePayloadStr}
                </pre>
              </div>

              {/* cURL Snippet */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5" />
                    cURL Example
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('curl', curlSnippet)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 cursor-pointer"
                  >
                    {copiedKey === 'curl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === 'curl' ? 'Copied cURL' : 'Copy cURL'}
                  </button>
                </div>
                <pre className="p-3.5 rounded-card bg-inverse-surface text-success-container text-xs font-mono overflow-x-auto">
                  {curlSnippet}
                </pre>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import type { WebsiteItem } from '../types';

declare global {
  interface Window {
    SecureBotWidget?: {
      mount: (options: {
        widgetId: string;
        apiBase: string;
        container?: HTMLElement | null;
        startOpen?: boolean;
      }) => { destroy: () => void; open: () => void; close: () => void };
    };
  }
}

interface WidgetTabProps {
  website: WebsiteItem;
  onChatInteraction?: () => void;
}

export function WidgetTab({ website }: WidgetTabProps) {
  const [copied, setCopied] = useState(false);
  const [mountKey, setMountKey] = useState(0);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://YOUR-SECUREBOT-HOST';
  const snippet = `<script\n  src="${origin}/widget.js"\n  data-widget-id="${website.widgetId}"\n  data-api="${origin}"\n  async>\n</script>`;

  const testSiteUrl = `/test-site?widgetId=${encodeURIComponent(website.widgetId)}`;

  useEffect(() => {
    let instance: { destroy: () => void } | null = null;
    let cancelled = false;

    const mountPreview = () => {
      if (cancelled || !previewContainerRef.current || !window.SecureBotWidget) return;
      previewContainerRef.current.innerHTML = '';
      instance = window.SecureBotWidget.mount({
        widgetId: website.widgetId,
        apiBase: origin,
        container: previewContainerRef.current,
        startOpen: true,
      });
    };

    if (window.SecureBotWidget) {
      mountPreview();
    } else {
      const existing = document.querySelector('script[data-securebot-preview-loader="true"]');
      if (existing) {
        existing.addEventListener('load', mountPreview);
      } else {
        const script = document.createElement('script');
        script.src = `${origin}/widget.js`;
        script.async = true;
        script.setAttribute('data-securebot-preview-loader', 'true');
        script.addEventListener('load', mountPreview);
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (instance) instance.destroy();
    };
  }, [website.widgetId, origin, mountKey]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Embed Snippet & External Test Site Launcher */}
      <div className="xl:col-span-7 space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">Website Installation Snippet</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Paste this script right before the closing <code className="font-mono">&lt;/body&gt;</code> tag of {website.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copied ? 'Snippet Copied' : 'Copy Snippet'}
            </button>
          </div>

          <pre className="mt-4 p-4 rounded-lg bg-[#0B1120] text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
            <code>{snippet}</code>
          </pre>

          <dl className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-slate-500">Public Widget ID</dt>
              <dd className="mt-1 font-mono text-slate-900 break-all">{website.widgetId}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Allowed Website Origins</dt>
              <dd className="mt-1 font-mono text-slate-900 break-all">{website.allowedOrigins.join(', ')}</dd>
            </div>
          </dl>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Independent External Host Website Test</h2>
          <p className="mt-1 text-sm text-slate-600 leading-relaxed">
            Launch a standalone HTML page that loads the exact <code className="font-mono text-xs">/widget.js</code> script tag above alongside competing global CSS and a host form to verify Shadow DOM isolation, origin enforcement, and persistent open state.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              href={testSiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
            >
              Open External Test Website
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
            <span className="text-xs font-mono text-slate-500">{testSiteUrl}</span>
          </div>
        </section>
      </div>

      {/* Right: Live Shadow DOM Widget Preview */}
      <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Live Widget Preview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Real end-to-end Shadow DOM widget connected to {website.name}&apos;s RAG &amp; security backend.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMountKey((k) => k + 1)}
            aria-label="Reload widget preview"
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div
          ref={previewContainerRef}
          data-testid="widget-live-preview"
          className="mt-5 min-h-[490px] flex items-center justify-center bg-[#F8FAFC] rounded-xl p-4"
        />
      </section>
    </div>
  );
}

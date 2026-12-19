import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Mail, RefreshCw, Send } from 'lucide-react';
import { buildProductionEmbedSnippet, sendEmbedCodeEmail } from '../lib/embedService';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { AdminClientRecord } from '../types';

interface AdminWidgetTabProps {
  clients: AdminClientRecord[];
  selectedWebsiteId: string | null;
  onSelectWebsite: (websiteId: string) => void;
}

export function AdminWidgetTab({ clients, selectedWebsiteId, onSelectWebsite }: AdminWidgetTabProps) {
  const selectedClient = clients.find((c) => c.website.id === selectedWebsiteId) ?? clients[0] ?? null;

  const [copied, setCopied] = useState(false);
  const [mountKey, setMountKey] = useState(0);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailResult, setEmailResult] = useState<string | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const previewOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const { snippet, isLocalhost } = selectedClient
    ? buildProductionEmbedSnippet(selectedClient.website.widgetId)
    : { snippet: '', isLocalhost: false };

  useEffect(() => {
    if (!selectedClient) return;
    setRecipientEmail(selectedClient.owner.email);
    setSubject(`Your SecureBot Chatbot Integration Code for ${selectedClient.website.name}`);
    setMessage(
      `Hello ${selectedClient.owner.name},\n\nYour chatbot for ${selectedClient.website.name} (${selectedClient.website.url}) is ready. Paste this snippet before </body>:\n\n${snippet}\n\nBest regards,\nSecureBot Team`,
    );
    setEmailError(null);
    setEmailResult(null);
  }, [selectedClient?.website.id, snippet]);

  useEffect(() => {
    if (!selectedClient) return;
    let instance: { destroy: () => void } | null = null;
    let cancelled = false;

    const mountPreview = () => {
      if (cancelled || !previewContainerRef.current || !window.SecureBotWidget) return;
      previewContainerRef.current.innerHTML = '';
      instance = window.SecureBotWidget.mount({
        widgetId: selectedClient.website.widgetId,
        apiBase: previewOrigin,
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
        script.src = `${previewOrigin}/widget.js`;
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
  }, [selectedClient?.website.widgetId, previewOrigin, mountKey]);

  const handleCopy = async () => {
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || sending) return;
    setSending(true);
    setEmailError(null);
    setEmailResult(null);
    try {
      const res = await sendEmbedCodeEmail({
        websiteId: selectedClient.website.id,
        recipientEmail: recipientEmail.trim(),
        subject: subject.trim(),
        message: message.trim(),
        embedSnippet: snippet,
        clientName: selectedClient.owner.name,
        websiteName: selectedClient.website.name,
      });
      setEmailResult(
        `Accepted by Resend for ${res.recipientEmail}${res.providerId ? ` (ID: ${res.providerId})` : ''}.`,
      );
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Failed to send embed code email.');
    } finally {
      setSending(false);
    }
  };

  if (!selectedClient) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
        No registered client websites found yet.
      </div>
    );
  }

  return (
    <div>
      <TabStageHeader
        eyebrow="Admin Widget Studio"
        title="Generate and deliver"
        highlight="client embed codes."
      />
      <ScrollReveal>
        <div className="max-w-[1200px] mx-auto space-y-6 pb-8 -mt-44 relative z-30">
        <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Select Client Website</h2>
          </div>
          <select
            aria-label="Select client website"
            value={selectedClient.website.id}
            onChange={(e) => onSelectWebsite(e.target.value)}
            className="h-10 min-w-[260px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          >
            {clients.map((c) => (
              <option key={c.website.id} value={c.website.id}>
                {c.website.name} ({c.owner.email})
              </option>
            ))}
          </select>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 space-y-6">
            <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">
                    Embed Code for {selectedClient.website.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {selectedClient.website.widgetId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="prism-btn h-9 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy Snippet'}
                </button>
              </div>

              <pre className="mt-4 p-4 rounded-xl bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto border border-slate-800">
                <code>{snippet}</code>
              </pre>
              {isLocalhost && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                  <span>
                    Set <code className="font-mono font-semibold">VITE_PRODUCTION_APP_URL</code> in <code className="font-mono">.env</code> to your HTTPS production domain before sending to clients.
                  </span>
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-base font-semibold text-slate-900">Send Embed Code via Email</h2>
              </div>

              {emailError && (
                <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {emailError}
                </div>
              )}

              {emailResult && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{emailResult}</span>
                </div>
              )}

              <form onSubmit={handleSendEmail} className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="admin-email-to" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Client Email
                  </label>
                  <input
                    id="admin-email-to"
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="admin-email-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Subject
                  </label>
                  <input
                    id="admin-email-subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="admin-email-body" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="admin-email-body"
                    required
                    rows={6}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="prism-btn h-10 px-5 rounded-xl text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {sending ? 'Sending...' : 'Send Embed Code via Email'}
                </button>
              </form>
            </section>
          </div>

          <section className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Live Chatbot Preview</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedClient.config?.botName ?? selectedClient.website.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMountKey((k) => k + 1)}
                className="h-8 px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Reload
              </button>
            </div>
            <div ref={previewContainerRef} className="mt-4 min-h-[520px] flex items-center justify-center bg-slate-50 rounded-xl border border-slate-200 p-3" />
          </section>
        </div>
      </div>
      </ScrollReveal>
      <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
        <RibbonWaveCanvas />
      </div>
    </div>
  );
}

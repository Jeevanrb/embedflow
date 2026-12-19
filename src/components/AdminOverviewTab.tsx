import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  Mail,
  Send,
  ShieldAlert,
  User,
} from 'lucide-react';
import { buildProductionEmbedSnippet, sendEmbedCodeEmail } from '../lib/embedService';
import { PrismCanvas } from './PrismCanvas';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import type { AdminClientRecord, AdminOverviewResponse } from '../types';

interface AdminOverviewTabProps {
  overview: AdminOverviewResponse | null;
  loading: boolean;
  selectedWebsiteId: string | null;
  onSelectWebsite: (websiteId: string) => void;
  onOpenWidgetTab: (websiteId: string) => void;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function AdminOverviewTab({
  overview,
  loading,
  selectedWebsiteId,
  onSelectWebsite,
  onOpenWidgetTab,
}: AdminOverviewTabProps) {
  const [generatedSnippetForId, setGeneratedSnippetForId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{
    websiteId: string;
    message: string;
  } | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    setEmailError(null);
  }, [selectedWebsiteId]);

  if (loading && !overview) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 py-12 space-y-6">
        <div className="h-72 rounded-3xl bg-white/10 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/10 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const totals = overview?.totals ?? {
    totalClients: 0,
    totalWebsites: 0,
    totalKnowledgeDocuments: 0,
    totalThreats: 0,
  };
  const clients = overview?.clients ?? [];
  const recentThreats = overview?.recentThreats ?? [];

  const selectedClient: AdminClientRecord | null =
    clients.find((c) => c.website.id === selectedWebsiteId) ?? clients[0] ?? null;

  const buildSnippet = (widgetId: string) => buildProductionEmbedSnippet(widgetId).snippet;

  const handleCopySnippet = async (snippet: string) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendEmail = async (client: AdminClientRecord) => {
    if (sendingEmail) return;
    setSendingEmail(true);
    setEmailError(null);
    setEmailStatus(null);
    try {
      const snippet = buildSnippet(client.website.widgetId);
      const res = await sendEmbedCodeEmail({
        websiteId: client.website.id,
        recipientEmail: client.owner.email,
        subject: `Your EmbedFlow Chatbot Integration Code for ${client.website.name}`,
        message: `Your chatbot for ${client.website.name} (${client.website.url}) is ready for integration.`,
        embedSnippet: snippet,
        clientName: client.owner.name,
        websiteName: client.website.name,
      });
      setGeneratedSnippetForId(client.website.id);
      setEmailStatus({
        websiteId: client.website.id,
        message: `Accepted by Resend for ${res.recipientEmail}${res.providerId ? ` (ID: ${res.providerId})` : ''}.`,
      });
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Failed to send embed code email.');
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="-mx-4 lg:-mx-8 -mt-4 lg:-mt-8">
      {/* SECTION 1: Dark Volumetric Prism Hero */}
      <section className="relative min-h-[72vh] bg-[#07060F] text-white overflow-hidden flex flex-col items-center justify-center text-center px-6 pt-12 pb-20">
        <PrismCanvas direction="up" />

        <div className="relative z-10 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide gradient-text-prism mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
            Admin Console · Multi-Tenant Control
          </div>

          <h1 className="text-4xl sm:text-6xl font-medium tracking-[-0.03em] leading-[1.04] text-white headline-balance">
            Oversee every client, threat, and deployment.
          </h1>

          <p className="mt-5 text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            Inspect registered clients, chatbot configs, knowledge files, suspicious statements, and deliver website embed codes.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                document.getElementById('admin-live-directory')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="prism-btn h-11 px-6 rounded-xl text-sm font-medium inline-flex items-center gap-2"
            >
              Inspect Clients
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {selectedClient && (
              <button
                type="button"
                onClick={() => onOpenWidgetTab(selectedClient.website.id)}
                className="h-11 px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-medium transition-colors"
              >
                Widget &amp; Embed
              </button>
            )}
          </div>
        </div>

        {/* Luminous flare bridge into white section */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent via-purple-200/35 to-white"
        />
      </section>

      {/* SECTION 2: Bright White Canvas — KPIs + Registered Clients + Details */}
      <section id="admin-live-directory" className="scroll-mt-24 bg-white text-slate-900 px-4 sm:px-8 pt-14 pb-12">
        <div className="max-w-[1280px] mx-auto space-y-10">
          {/* Top KPI Strip */}
          <ScrollReveal>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500">Registered Clients</div>
                <div className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
                  {totals.totalClients}
                </div>
                <div className="mt-1 text-xs text-slate-500 tabular-nums">
                  {totals.totalWebsites} registered websites
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500">Knowledge Base Files</div>
                <div className="mt-2 text-3xl font-semibold text-indigo-600 font-mono tabular-nums">
                  {totals.totalKnowledgeDocuments}
                </div>
                <div className="mt-1 text-xs text-slate-500">Indexed documents &amp; URLs</div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500">Threats &amp; Suspicious Prompts</div>
                <div className="mt-2 text-3xl font-semibold text-rose-600 font-mono tabular-nums">
                  {totals.totalThreats}
                </div>
                <div className="mt-1 text-xs text-slate-500">Flagged or blocked</div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500">Active Integrations</div>
                <div className="mt-2 text-3xl font-semibold text-emerald-600 font-mono tabular-nums">
                  {clients.filter((c) => c.website.accessPermissionGranted).length}
                </div>
                <div className="mt-1 text-xs text-slate-500">Authorized websites</div>
              </div>
            </div>
          </ScrollReveal>

          {/* Registered Clients Directory + Specific Client Detail View */}
          <ScrollReveal delayMs={80}>
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left: Registered Clients List */}
              <section className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/60">
                  <h2 className="text-base font-semibold text-slate-900">Registered Clients &amp; Websites</h2>
                </div>

                {clients.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No clients have registered a website yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
                    {clients.map((item) => {
                      const isSelected = selectedClient?.website.id === item.website.id;
                      const threatCount = item.security.flaggedCount + item.security.blockedCount;
                      return (
                        <button
                          key={item.website.id}
                          type="button"
                          onClick={() => onSelectWebsite(item.website.id)}
                          className={`w-full text-left px-5 py-4 transition-colors ${
                            isSelected
                              ? 'bg-indigo-50/70 border-l-4 border-l-indigo-600'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">{item.website.name}</div>
                              <div className="text-xs text-slate-500 truncate">{item.website.url}</div>
                            </div>
                            {threatCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                                {threatCount} {threatCount === 1 ? 'threat' : 'threats'}
                              </span>
                            )}
                          </div>
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                              <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              {item.owner.name}
                            </span>
                            <span className="truncate">{item.owner.email}</span>
                          </div>
                          <div className="mt-1.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
                            <span>{item.knowledge.totalDocuments} KB files</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.conversationCount} chats</span>
                            {item.owner.contactDetails && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.owner.contactDetails}</span>
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Right: Specific Registered Client Details */}
              <section className="xl:col-span-7">
                {!selectedClient ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
                    Select a registered client to view full details.
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">{selectedClient.website.name}</h2>
                        <p className="text-xs text-slate-500 mt-0.5">{selectedClient.website.url}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setGeneratedSnippetForId(selectedClient.website.id)}
                          className="prism-btn h-9 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Generate Embed Code
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWidgetTab(selectedClient.website.id)}
                          className="h-9 px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          Open Widget Studio
                        </button>
                      </div>
                    </div>

                    {/* Client Identity & Contact Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                        <div className="text-xs font-medium text-slate-500">Registered Client</div>
                        <div className="mt-1 font-semibold text-slate-900">{selectedClient.owner.name}</div>
                        <div className="mt-0.5 text-xs text-slate-600">{selectedClient.owner.email}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                        <div className="text-xs font-medium text-slate-500">Contact Details</div>
                        <div className="mt-1 font-semibold text-slate-900">
                          {selectedClient.owner.contactDetails || 'Not provided'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          Registered: {formatDate(selectedClient.owner.createdAt)}
                        </div>
                      </div>
                    </div>

                    {/* Generated Embed Code Snippet for THIS Specific Client's Website */}
                    {generatedSnippetForId === selectedClient.website.id && (
                      <div className="rounded-xl border border-indigo-200 bg-slate-950 text-slate-100 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-indigo-300">
                              Embed Code for {selectedClient.website.name} Only
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              Widget ID: {selectedClient.website.widgetId}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopySnippet(buildSnippet(selectedClient.website.widgetId))}
                              className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                            >
                              {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedSnippet ? 'Copied' : 'Copy Code'}
                            </button>
                            <button
                              type="button"
                              disabled={sendingEmail}
                              onClick={() => void handleSendEmail(selectedClient)}
                              className="prism-btn h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                            >
                              <Send className="w-3.5 h-3.5" aria-hidden="true" />
                              {sendingEmail ? 'Sending...' : `Send to ${selectedClient.owner.email}`}
                            </button>
                          </div>
                        </div>

                        <pre className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto">
                          <code>{buildSnippet(selectedClient.website.widgetId)}</code>
                        </pre>

                        {emailError && (
                          <div role="alert" className="rounded-lg bg-red-950/60 border border-red-800 px-3 py-2 text-xs text-red-200">
                            {emailError}
                          </div>
                        )}

                        {emailStatus && emailStatus.websiteId === selectedClient.website.id && (
                          <div role="status" className="rounded-lg bg-emerald-950/60 border border-emerald-800 px-3 py-2 text-xs text-emerald-200 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{emailStatus.message}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Chatbot Config Details */}
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 mb-2.5">Chatbot Configuration</h3>
                      {selectedClient.config ? (
                        <dl className="divide-y divide-slate-100 text-xs border border-slate-200 rounded-xl px-4">
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500">Bot Name</dt>
                            <dd className="font-medium text-slate-900 text-right">{selectedClient.config.botName}</dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500">Brand Color</dt>
                            <dd className="font-mono text-slate-900 inline-flex items-center gap-1.5">
                              <span
                                className="w-3 h-3 rounded-sm border border-slate-300 inline-block"
                                style={{ backgroundColor: selectedClient.config.brandColor }}
                              />
                              {selectedClient.config.brandColor}
                            </dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500 shrink-0">Welcome Message</dt>
                            <dd className="text-slate-800 text-right max-w-md">{selectedClient.config.welcomeMessage}</dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500 shrink-0">System Instructions</dt>
                            <dd className="text-slate-800 text-right max-w-md">{selectedClient.config.systemInstructions}</dd>
                          </div>
                          <div className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500">Security Policy</dt>
                            <dd className="font-mono text-slate-800 capitalize">
                              {selectedClient.config.securityStrictness} (Flag {selectedClient.config.flagThreshold} / Block{' '}
                              {selectedClient.config.blockThreshold})
                            </dd>
                          </div>
                        </dl>
                      ) : (
                        <p className="text-xs text-slate-500">No configuration saved yet.</p>
                      )}
                    </div>

                    {/* Knowledge Base Files Summary */}
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <h3 className="text-sm font-semibold text-slate-900">
                          Knowledge Base Files ({selectedClient.knowledge.totalDocuments})
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {selectedClient.knowledge.fileCount} files · {selectedClient.knowledge.manualCount} manual ·{' '}
                          {selectedClient.knowledge.crawlCount} crawled
                        </span>
                      </div>
                      {selectedClient.knowledge.documents.length === 0 ? (
                        <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-3">
                          No knowledge base files added yet.
                        </p>
                      ) : (
                        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto">
                          {selectedClient.knowledge.documents.map((doc) => (
                            <div key={doc.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate">{doc.title}</div>
                                <div className="text-[11px] text-slate-500 truncate">{doc.sourceRef}</div>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 capitalize shrink-0">
                                {doc.sourceType}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Threats & Suspicious Statements for This Client */}
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-rose-600" aria-hidden="true" />
                          Threats &amp; Suspicious Statements ({selectedClient.security.flaggedCount + selectedClient.security.blockedCount})
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {selectedClient.security.blockedCount} blocked · {selectedClient.security.flaggedCount} flagged
                        </span>
                      </div>
                      {selectedClient.security.threats.length === 0 ? (
                        <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-3">
                          No threats or suspicious statements detected.
                        </p>
                      ) : (
                        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                          {selectedClient.security.threats.map((ev) => (
                            <div key={ev.id} className="px-3.5 py-2.5 text-xs space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`font-semibold uppercase text-[11px] ${
                                    ev.decision === 'block' ? 'text-rose-700' : 'text-amber-700'
                                  }`}
                                >
                                  {ev.decision} · Risk {ev.riskScore}/100
                                </span>
                                <span className="text-[11px] text-slate-500 font-mono">{formatDate(ev.createdAt)}</span>
                              </div>
                              <p className="text-slate-800 font-medium">{ev.promptText}</p>
                              <p className="text-[11px] text-slate-500">{ev.reasons[0] ?? ev.mlLabel}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </ScrollReveal>

          {/* Platform-Wide Threats & Suspicious Statements Table */}
          <ScrollReveal delayMs={120}>
            <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60">
                <h2 className="text-base font-semibold text-slate-900">All Threats &amp; Suspicious Statements</h2>
              </div>

              {recentThreats.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No threats or suspicious statements recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-2.5 px-6">Decision</th>
                        <th className="py-2.5 px-4">Client / Website</th>
                        <th className="py-2.5 px-4 text-right">Risk</th>
                        <th className="py-2.5 px-4">Suspicious Statement</th>
                        <th className="py-2.5 px-4">Reason</th>
                        <th className="py-2.5 px-6 text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentThreats.map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50/70">
                          <td
                            className={`py-3 px-6 text-xs font-semibold capitalize whitespace-nowrap ${
                              ev.decision === 'block' ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            {ev.decision}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                            <div className="font-medium text-slate-900">{ev.websiteName}</div>
                            <div className="text-[11px] text-slate-500">{ev.clientEmail}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                            {ev.riskScore}/100
                          </td>
                          <td className="py-3 px-4 text-slate-800 max-w-md truncate">{ev.promptText}</td>
                          <td className="py-3 px-4 text-xs text-slate-500 max-w-xs truncate">
                            {ev.reasons[0] ?? ev.mlLabel}
                          </td>
                          <td className="py-3 px-6 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDate(ev.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </ScrollReveal>
        </div>

        <div className="h-36 w-full mt-8">
          <RibbonWaveCanvas />
        </div>
      </section>
    </div>
  );
}

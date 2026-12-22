import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Mail,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../api';
import { buildProductionEmbedSnippet, sendEmbedCodeEmail } from '../lib/embedService';
import { ColoredSnippet } from './ColoredSnippet';
import { PrismCanvas } from './PrismCanvas';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import type { AdminClientRecord, AdminOverviewResponse } from '../types';

interface AdminOverviewTabProps {
  overview: AdminOverviewResponse | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  selectedWebsiteId: string | null;
  onSelectWebsite: (websiteId: string) => void;
  onOpenWidgetTab: (websiteId: string) => void;
  onClientDeleted?: () => void;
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
  error,
  onRetry,
  selectedWebsiteId,
  onSelectWebsite,
  onOpenWidgetTab,
  onClientDeleted,
}: AdminOverviewTabProps) {
  const [generatedSnippetForId, setGeneratedSnippetForId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(null);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{
    websiteId: string;
    message: string;
  } | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    setEmailError(null);
    setDetailsOpen(false);
    setActionMenuOpen(false);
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

  const selectedClient: AdminClientRecord | null =
    clients.find((c) => c.website.id === selectedWebsiteId) ?? clients[0] ?? null;

  const handleToggleService = async (client: AdminClientRecord) => {
    if (togglingServiceId) return;
    const nextStatus: 'active' | 'paused' = client.website.serviceStatus === 'paused' ? 'active' : 'paused';
    setTogglingServiceId(client.website.id);
    setActionMenuOpen(false);
    setEmailError(null);
    try {
      await api.setAdminClientServiceStatus(client.website.id, nextStatus);
      setEmailStatus({
        websiteId: client.website.id,
        message:
          nextStatus === 'paused'
            ? `Chatbot service for ${client.website.name} has been paused for maintenance.`
            : `Chatbot service for ${client.website.name} has been resumed.`,
      });
      onClientDeleted?.();
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Failed to update client service status.');
    } finally {
      setTogglingServiceId(null);
    }
  };

  const handleDeleteClient = async (client: AdminClientRecord) => {
    if (deletingId) return;
    if (!window.confirm(`Remove client "${client.owner.name}" (${client.website.name})? This cannot be undone.`)) {
      return;
    }
    setDeletingId(client.website.id);
    setEmailError(null);
    try {
      await api.deleteAdminClient(client.website.id);
      onClientDeleted?.();
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Failed to remove client.');
    } finally {
      setDeletingId(null);
    }
  };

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
        message: `The embed code has been sent to ${res.recipientEmail} successfully.`,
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
                <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">Registered Clients &amp; Websites</h2>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      disabled={loading}
                      aria-label="Refresh registered clients"
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                      Refresh
                    </button>
                  )}
                </div>

                {error && (
                  <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-3">
                    <span>{error}</span>
                    {onRetry && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 shrink-0 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {clients.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {loading ? 'Loading registered clients...' : error ? 'Could not load clients.' : 'No clients have registered a website yet.'}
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

                {overview?.registeredAccounts && overview.registeredAccounts.length > 0 && (
                  <div className="border-t border-slate-200 bg-slate-50/50">
                    <div className="px-5 py-3 border-b border-slate-200/70 flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Registered Accounts (Pending Website)
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500">
                        {overview.registeredAccounts.length}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {overview.registeredAccounts.map((acct) => (
                        <div key={`${acct.source}-${acct.id}`} className="px-5 py-3.5 bg-white/80">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">{acct.name}</div>
                              <div className="text-xs text-slate-600 truncate">{acct.email}</div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 border ${
                                acct.status === 'awaiting_verification'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {acct.status === 'awaiting_verification' ? 'Awaiting OTP' : 'No Website Yet'}
                            </span>
                          </div>
                          {acct.contactDetails && (
                            <div className="mt-1 text-[11px] text-slate-500">{acct.contactDetails}</div>
                          )}
                        </div>
                      ))}
                    </div>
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
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-semibold text-slate-900">{selectedClient.website.name}</h2>
                          {selectedClient.website.serviceStatus === 'paused' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                              Paused (Maintenance)
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{selectedClient.website.url}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenWidgetTab(selectedClient.website.id)}
                          className="prism-btn h-9 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          Open Widget Studio
                        </button>
                        <div className="relative inline-flex rounded-xl border border-rose-200 bg-rose-50/70">
                          <button
                            type="button"
                            disabled={deletingId === selectedClient.website.id}
                            onClick={() => void handleDeleteClient(selectedClient)}
                            aria-label={`Remove ${selectedClient.owner.name}`}
                            className="h-9 px-3 rounded-l-xl hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            {deletingId === selectedClient.website.id ? 'Removing...' : 'Remove Client'}
                          </button>
                          <button
                            type="button"
                            aria-label="Client service actions"
                            aria-expanded={actionMenuOpen}
                            onClick={() => setActionMenuOpen((prev) => !prev)}
                            className="h-9 px-2 rounded-r-xl border-l border-rose-200 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                          >
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          {actionMenuOpen && (
                            <div className="absolute right-0 top-10 z-30 w-52 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 text-xs">
                              <button
                                type="button"
                                disabled={togglingServiceId === selectedClient.website.id}
                                onClick={() => void handleToggleService(selectedClient)}
                                className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-medium text-slate-800 cursor-pointer disabled:opacity-50"
                              >
                                {selectedClient.website.serviceStatus === 'paused' ? (
                                  <>
                                    <PlayCircle className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                    <span>Resume Service</span>
                                  </>
                                ) : (
                                  <>
                                    <PauseCircle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                                    <span>Pause Service</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === selectedClient.website.id}
                                onClick={() => {
                                  setActionMenuOpen(false);
                                  void handleDeleteClient(selectedClient);
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-center gap-2 font-medium text-rose-700 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Remove Client</span>
                              </button>
                            </div>
                          )}
                        </div>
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

                    {/* Generated Embed Code Snippet for THIS Specific Client's Website (Light IDE Theme) */}
                    {generatedSnippetForId === selectedClient.website.id && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 text-slate-900 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-indigo-800">
                              Embed Code for {selectedClient.website.name} Only
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              Widget ID: {selectedClient.website.widgetId}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopySnippet(buildSnippet(selectedClient.website.widgetId))}
                              className="h-8 px-3 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedSnippet ? 'Copied' : 'Copy Code'}
                            </button>
                            <button
                              type="button"
                              disabled={sendingEmail}
                              onClick={() => void handleSendEmail(selectedClient)}
                              className="prism-btn h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" aria-hidden="true" />
                              {sendingEmail ? 'Sending...' : `Send to ${selectedClient.owner.email}`}
                            </button>
                          </div>
                        </div>

                        <ColoredSnippet snippet={buildSnippet(selectedClient.website.widgetId)} />

                        {emailError && (
                          <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                            {emailError}
                          </div>
                        )}

                        {emailStatus && emailStatus.websiteId === selectedClient.website.id && (
                          <div role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                            <span>{emailStatus.message}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Collapsible Dropdown for Chatbot Config & Knowledge Base */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={detailsOpen}
                        onClick={() => setDetailsOpen((prev) => !prev)}
                        className="w-full px-4 py-3 bg-slate-50/80 hover:bg-slate-100/80 flex items-center justify-between text-left transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            Chatbot Configuration &amp; Knowledge Base
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {selectedClient.config?.botName || 'Default Bot'} · {selectedClient.knowledge.totalDocuments} KB files
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${detailsOpen ? 'rotate-180' : ''}`}
                          aria-hidden="true"
                        />
                      </button>

                      {detailsOpen && (
                        <div className="p-4 space-y-5 border-t border-slate-200 bg-white">
                          {/* Chatbot Config Details */}
                          <div>
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                              Chatbot Configuration
                            </h3>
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
                                {selectedClient.config.fallbackReply && (
                                  <div className="py-2.5 flex justify-between gap-4">
                                    <dt className="text-slate-500 shrink-0">Fallback Reply</dt>
                                    <dd className="text-slate-800 text-right max-w-md">{selectedClient.config.fallbackReply}</dd>
                                  </div>
                                )}
                                <div className="py-2.5 flex justify-between gap-4">
                                  <dt className="text-slate-500 shrink-0">System Instructions</dt>
                                  <dd className="text-slate-800 text-right max-w-md">{selectedClient.config.systemInstructions}</dd>
                                </div>
                              </dl>
                            ) : (
                              <p className="text-xs text-slate-500">No configuration saved yet.</p>
                            )}
                          </div>

                          {/* Knowledge Base Files Summary */}
                          <div>
                            <div className="flex items-center justify-between mb-2.5">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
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
                        </div>
                      )}
                    </div>

                    {/* Threats & Suspicious Statements for ONLY This Selected Client */}
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-rose-600" aria-hidden="true" />
                          Threats Found for {selectedClient.website.name} ({selectedClient.security.flaggedCount + selectedClient.security.blockedCount})
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {selectedClient.security.blockedCount} blocked · {selectedClient.security.flaggedCount} flagged
                        </span>
                      </div>
                      {selectedClient.security.threats.length === 0 ? (
                        <p className="text-xs text-slate-500 border border-slate-200 rounded-xl p-3">
                          No threats or suspicious statements detected for this client.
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
        </div>

        <div className="h-36 w-full mt-8">
          <RibbonWaveCanvas />
        </div>
      </section>
    </div>
  );
}

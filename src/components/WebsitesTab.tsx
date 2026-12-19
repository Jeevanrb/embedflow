import React, { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { WebsiteItem } from '../types';

interface WebsitesTabProps {
  websites: WebsiteItem[];
  activeWebsiteId: string | null;
  onSelectWebsite: (id: string) => void;
  onWebsitesChanged: (selectId?: string) => Promise<void>;
  onGoToKnowledge?: () => void;
}

export function WebsitesTab({
  websites,
  activeWebsiteId,
  onSelectWebsite,
  onWebsitesChanged,
  onGoToKnowledge,
}: WebsitesTabProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState<{ websiteName: string; key: string; widgetId: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setActionMsg(null);
    if (!permissionGranted) {
      setError('Please grant permission to access your website URL.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createWebsite({
        name,
        url,
        accessPermissionGranted: true,
      });
      setRevealedKey({
        websiteName: res.website.name,
        key: res.ownerApiKey,
        widgetId: res.website.widgetId,
      });
      setName('');
      setUrl('');
      setPermissionGranted(false);
      setActionMsg(`"${res.website.name}" registered successfully! Next, train your chatbot's Knowledge Base.`);
      await onWebsitesChanged(res.website.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register website.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (site: WebsiteItem) => {
    setEditingId(site.id);
    setEditName(site.name);
    setEditUrl(site.url);
    setError(null);
    setActionMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setError(null);
    setSubmitting(true);
    try {
      await api.updateWebsite(editingId, { name: editName, url: editUrl });
      setEditingId(null);
      setActionMsg('Website details saved.');
      await onWebsitesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update website.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRotateKey = async (site: WebsiteItem) => {
    setError(null);
    setActionMsg(null);
    try {
      const res = await api.rotateWebsiteKey(site.id);
      setRevealedKey({
        websiteName: site.name,
        key: res.ownerApiKey,
        widgetId: site.widgetId,
      });
      await onWebsitesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rotate API key.');
    }
  };

  const handleDelete = async (site: WebsiteItem) => {
    setError(null);
    setActionMsg(null);
    try {
      await api.deleteWebsite(site.id);
      setActionMsg(`Removed ${site.name}.`);
      await onWebsitesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete website.');
    }
  };

  return (
    <div>
      <TabStageHeader
        eyebrow="Website Management"
        title="Connect and authorize"
        highlight="your websites."
      />
      <div className="max-w-[1200px] mx-auto space-y-6 pb-8 -mt-44 relative z-30">
      {revealedKey && (
        <section
          role="status"
          className="rounded-2xl bg-white/95 backdrop-blur-xl text-slate-900 border border-indigo-200 p-6 shadow-md"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Website Registered Successfully · {revealedKey.websiteName}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Copy your secret Owner API Key now. It will not be shown again.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRevealedKey(null)}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-3.5">
              <div className="text-xs font-medium text-slate-600">Public Widget ID</div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="text-xs font-semibold text-indigo-700 break-all">{revealedKey.widgetId}</code>
                <button
                  type="button"
                  onClick={() => handleCopy(revealedKey.widgetId, 'new-widget')}
                  aria-label="Copy public widget ID"
                  className="p-1.5 rounded-lg bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0 cursor-pointer"
                >
                  {copiedId === 'new-widget' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5">
              <div className="text-xs font-medium text-slate-600">Secret Owner API Key</div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="text-xs font-semibold text-amber-800 break-all">{revealedKey.key}</code>
                <button
                  type="button"
                  onClick={() => handleCopy(revealedKey.key, 'new-secret')}
                  aria-label="Copy secret owner API key"
                  className="p-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-800 border border-amber-200 shrink-0 cursor-pointer"
                >
                  {copiedId === 'new-secret' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}

      <ScrollReveal>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Show Registration form ONLY when the client has 0 websites (1 website per login) */}
          {websites.length === 0 ? (
            <section className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Register Your Website</h2>
              <p className="mt-1 text-xs text-slate-500">
                One website can be connected per client account.
              </p>

              <form onSubmit={handleRegister} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="reg-site-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Website Name
                  </label>
                  <input
                    id="reg-site-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter website name"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="reg-site-url" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Website URL
                  </label>
                  <input
                    id="reg-site-url"
                    type="url"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://yourwebsite.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                  <label htmlFor="reg-site-permission" className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      id="reg-site-permission"
                      type="checkbox"
                      checked={permissionGranted}
                      onChange={(e) => setPermissionGranted(e.target.checked)}
                      required
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                    />
                    <span className="text-xs text-slate-700 leading-relaxed">
                      <strong className="font-semibold text-slate-900 block mb-0.5">
                        Website Access Permission
                      </strong>
                      I authorize EmbedFlow to access and index this website URL.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !permissionGranted}
                  className="prism-btn w-full h-11 px-4 rounded-xl text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {submitting ? 'Registering...' : 'Register Website'}
                </button>
              </form>
            </section>
          ) : null}

          {/* Registered Website Panel */}
          <section className={`${websites.length === 0 ? 'xl:col-span-7' : 'xl:col-span-12'} rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden`}>
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Registered Websites</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {websites.length} {websites.length === 1 ? 'website' : 'websites'}
                </p>
              </div>
            </div>

            {websites.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No websites registered yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {websites.map((site) => {
                  const isSelected = site.id === activeWebsiteId;
                  const isEditing = editingId === site.id;

                  return (
                    <div key={site.id} className="p-6 hover:bg-slate-50/50 transition-colors">
                      {isEditing ? (
                        <form onSubmit={handleSaveEdit} className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label htmlFor={`edit-name-${site.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                                Website Name
                              </label>
                              <input
                                id={`edit-name-${site.id}`}
                                type="text"
                                required
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-url-${site.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                                Website URL
                              </label>
                              <input
                                id={`edit-url-${site.id}`}
                                type="url"
                                required
                                value={editUrl}
                                onChange={(e) => setEditUrl(e.target.value)}
                                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                              />
                            </div>
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="submit"
                              disabled={submitting}
                              className="h-9 px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                            >
                              Save Changes
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="h-9 px-3.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <h3 className="text-base font-semibold text-slate-900">{site.name}</h3>
                              {site.accessPermissionGranted !== false && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  Access Permitted
                                </span>
                              )}
                              {isSelected && (
                                <span className="text-xs font-semibold text-indigo-600">· Active</span>
                              )}
                            </div>
                            <div className="mt-1.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span>{site.url}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-slate-700">Widget: {site.widgetId}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {!isSelected && (
                              <button
                                type="button"
                                onClick={() => onSelectWebsite(site.id)}
                                className="h-8 px-3.5 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 whitespace-nowrap"
                              >
                                Switch To
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEdit(site)}
                              className="h-8 px-3 rounded-xl border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRotateKey(site)}
                              aria-label={`Rotate API key for ${site.name}`}
                              className="h-8 px-3 rounded-xl border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                              Rotate Key
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(site.widgetId, site.id)}
                              aria-label={`Copy widget ID for ${site.name}`}
                              className="h-8 px-3 rounded-xl border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              {copiedId === site.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  Copy ID
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(site)}
                              aria-label={`Delete ${site.name}`}
                              className="p-1.5 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {websites.length > 0 && onGoToKnowledge && (
          <div className="mt-6 rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-amber-50/70 border border-indigo-200/80 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Website Registered Successfully</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Next step: feed your website&apos;s knowledge base to train your chatbot.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToKnowledge}
              className="prism-btn h-10 px-5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              Train Knowledge Base
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </ScrollReveal>
      </div>
      <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
        <RibbonWaveCanvas />
      </div>
    </div>
  );
}

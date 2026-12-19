import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, Globe, Upload } from 'lucide-react';
import { api } from '../api';
import { RibbonWaveCanvas } from './RibbonWaveCanvas';
import { ScrollReveal } from './ScrollReveal';
import { TabStageHeader } from './TabStageHeader';
import type { WebsiteItem } from '../types';

interface KnowledgeTabProps {
  website: WebsiteItem;
  onChanged: () => void;
  onGoToConfig?: () => void;
}

type IngestMode = 'manual' | 'file' | 'crawl';

export function KnowledgeTab({ website, onChanged, onGoToConfig }: KnowledgeTabProps) {
  const [mode, setMode] = useState<IngestMode>('manual');

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileTitle, setFileTitle] = useState('');

  const [crawlUrl, setCrawlUrl] = useState(website.url || '');
  const [crawlPermissionConfirmed, setCrawlPermissionConfirmed] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setCrawlUrl(website.url || '');
  }, [website.id, website.url]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.addKnowledgeText(website.id, { title, content });
      setTitle('');
      setContent('');
      setSuccess(`Indexed "${res.document.title}".`);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add manual knowledge.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please choose a TXT, PDF, Markdown, or CSV file.');
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.uploadKnowledgeFile(website.id, selectedFile, fileTitle.trim() || undefined);
      setSelectedFile(null);
      setFileTitle('');
      setSuccess(`Indexed "${res.document.title}".`);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCrawlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!crawlPermissionConfirmed) {
      setError('Please confirm permission to crawl this URL.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.crawlKnowledgeUrl(website.id, crawlUrl);
      setSuccess(`Indexed "${res.document.title}".`);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Website crawl failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <TabStageHeader
        eyebrow={`Knowledge Base · ${website.name}`}
        title="Train your assistant on"
        highlight="real knowledge."
      />
      <ScrollReveal>
        <div className="max-w-2xl mx-auto space-y-6 pb-8 -mt-44 relative z-30">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {success}
          </div>
        )}

        <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Add Knowledge</h2>

          <div
            className="mt-4 flex p-1 bg-slate-100 rounded-xl"
            role="tablist"
            aria-label="Knowledge ingestion methods"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manual'}
              onClick={() => {
                setMode('manual');
                setError(null);
              }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                mode === 'manual' ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              Manual Text
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'file'}
              onClick={() => {
                setMode('file');
                setError(null);
              }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                mode === 'file' ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload File
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'crawl'}
              onClick={() => {
                setMode('crawl');
                setError(null);
              }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                mode === 'crawl' ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              Crawl URL
            </button>
          </div>

          {mode === 'manual' && (
            <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="kb-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Document Title
                </label>
                <input
                  id="kb-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document title"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="kb-content" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Knowledge Content
                </label>
                <textarea
                  id="kb-content"
                  required
                  rows={7}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste FAQs, policies, or product details..."
                  className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="prism-btn w-full h-11 px-4 rounded-xl text-sm font-medium disabled:opacity-50"
              >
                {submitting ? 'Indexing...' : 'Index Manual Document'}
              </button>
            </form>
          )}

          {mode === 'file' && (
            <form onSubmit={handleFileSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="kb-file-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Custom Title (optional)
                </label>
                <input
                  id="kb-file-title"
                  type="text"
                  value={fileTitle}
                  onChange={(e) => setFileTitle(e.target.value)}
                  placeholder="Defaults to filename"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="kb-file-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Knowledge File (TXT, PDF, Markdown, CSV · max 5 MB)
                </label>
                <input
                  id="kb-file-input"
                  type="file"
                  accept=".txt,.md,.markdown,.csv,.pdf"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-800 hover:file:bg-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedFile}
                className="prism-btn w-full h-11 px-4 rounded-xl text-sm font-medium disabled:opacity-50"
              >
                {submitting ? 'Indexing...' : 'Upload & Index File'}
              </button>
            </form>
          )}

          {mode === 'crawl' && (
            <form onSubmit={handleCrawlSubmit} className="mt-5 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  Authorized for <strong className="font-semibold">{website.name}</strong> ({website.url})
                </span>
              </div>

              <div>
                <label htmlFor="kb-crawl-url" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Public Webpage URL
                </label>
                <input
                  id="kb-crawl-url"
                  type="url"
                  required
                  value={crawlUrl}
                  onChange={(e) => setCrawlUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/faq"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={crawlPermissionConfirmed}
                  onChange={(e) => setCrawlPermissionConfirmed(e.target.checked)}
                  required
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                />
                <span>I confirm permission to crawl and index this URL.</span>
              </label>

              <button
                type="submit"
                disabled={submitting || !crawlPermissionConfirmed}
                className="prism-btn w-full h-11 px-4 rounded-xl text-sm font-medium disabled:opacity-50"
              >
                {submitting ? 'Crawling...' : 'Crawl & Index Webpage'}
              </button>
            </form>
          )}
        </section>

        {success && onGoToConfig && (
          <div className="rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-amber-50/70 border border-indigo-200/80 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Knowledge Base Updated</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Next step: customize your chatbot identity, fallback reply, and 3D avatar.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToConfig}
              className="prism-btn h-10 px-5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              Configure Chatbot
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
        </div>
      </ScrollReveal>
      <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
        <RibbonWaveCanvas />
      </div>
    </div>
  );
}

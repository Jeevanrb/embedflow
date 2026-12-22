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
  const [fullSiteDiscovery, setFullSiteDiscovery] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<{
    stage: string;
    pct: number;
    pagesProcessed: number;
    pagesDiscovered: number;
  } | null>(null);
  const [intelligence, setIntelligence] = useState<{
    metadata: {
      source_count: number;
      entity_count: number;
      fact_count: number;
      relationship_count: number;
      conflict_count: number;
    };
    topics: string[];
    conflicts: {
      id: string;
      entity_name: string;
      attribute_name: string;
      value_a: string;
      value_b: string;
    }[];
    coverage: { totalQuestions: number; answeredWithEvidence: number; coveragePct: number } | null;
    jobs?: {
      id: string;
      jobType: string;
      targetRef: string;
      status: string;
      stage: string;
      progressPct: number;
      pagesDiscovered: number;
      pagesProcessed: number;
      warnings: string[];
      report?: {
        totalPagesDiscovered: number;
        pagesProcessed: number;
        pagesSkipped: Array<{ url: string; reason: string }>;
        jsRenderedPages: number;
        staticFallbackPages: number;
        pdfPagesProcessed: number;
        ocrPagesProcessed: number;
        ocrConfidenceAvg: number | null;
        failedPages: Array<{ url: string; error: string }>;
        limitsReached: string[];
      } | null;
      errorMessage: string | null;
    }[];
  } | null>(null);

  const refreshIntelligence = React.useCallback(() => {
    void api
      .getKnowledgeIntelligence(website.id)
      .then((res) => setIntelligence(res))
      .catch(() => {});
  }, [website.id]);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setJobProgress(null);
    setCrawlUrl(website.url || '');
    refreshIntelligence();
  }, [website.id, website.url, refreshIntelligence]);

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
      refreshIntelligence();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add manual knowledge.');
    } finally {
      setSubmitting(false);
    }
  };

  const pollBackgroundJob = async (initialJob: {
    id: string;
    status: string;
    stage: string;
    progressPct: number;
    pages_discovered?: number;
    pages_processed?: number;
    entities_count?: number;
    facts_count?: number;
    error_message?: string | null;
    report?: { limitsReached?: string[] } | null;
  }) => {
    const handleJobState = (j: {
      status: string;
      stage: string;
      progressPct?: number;
      progress_pct?: number;
      pages_processed?: number;
      pages_discovered?: number;
      entities_count?: number;
      facts_count?: number;
      error_message?: string | null;
      report?: { limitsReached?: string[] } | null;
    }): 'done' | 'continue' => {
      setJobProgress({
        stage: j.stage,
        pct: j.progress_pct ?? j.progressPct ?? 0,
        pagesProcessed: j.pages_processed ?? 0,
        pagesDiscovered: j.pages_discovered ?? 1,
      });
      if (j.status === 'completed' || j.status === 'partially_completed' || j.status === 'ready') {
        const limitNote =
          j.report?.limitsReached && j.report.limitsReached.length > 0
            ? ` (limits applied: ${j.report.limitsReached.join(', ')})`
            : '';
        setSuccess(
          `Processed ${j.pages_processed ?? 0} page(s), ${j.entities_count ?? 0} entities, and ${j.facts_count ?? 0} structured facts${limitNote}.`,
        );
        refreshIntelligence();
        onChanged();
        return 'done';
      }
      if (j.status === 'cancelled') {
        setError('Background processing job was cancelled.');
        refreshIntelligence();
        return 'done';
      }
      if (j.status === 'failed') {
        throw new Error(j.error_message || 'Background knowledge job failed.');
      }
      return 'continue';
    };

    if (handleJobState(initialJob) === 'done') return;

    while (true) {
      await new Promise((r) => setTimeout(r, 1200));
      const poll = await api.getKnowledgeJob(website.id, initialJob.id);
      if (handleJobState(poll.job) === 'done') return;
    }
  };

  const handleFileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please choose a supported file (PDF, DOC, DOCX, TXT, MD, XLS, XLSX, CSV, PPT, PPTX, HTML, or image).');
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const lower = selectedFile.name.toLowerCase();
      const useAsyncOcr = /\.(pdf|png|jpe?g|webp|bmp)$/i.test(lower);
      if (useAsyncOcr) {
        const started = await api.uploadKnowledgeFileAsync(website.id, selectedFile, fileTitle.trim() || undefined);
        await pollBackgroundJob(started.job);
        setSelectedFile(null);
        setFileTitle('');
      } else {
        const res = await api.uploadKnowledgeFile(website.id, selectedFile, fileTitle.trim() || undefined);
        setSelectedFile(null);
        setFileTitle('');
        setSuccess(`Indexed "${res.document.title}".`);
        refreshIntelligence();
        onChanged();
      }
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
      if (fullSiteDiscovery) {
        const started = await api.crawlKnowledgeSite(website.id, crawlUrl, 50, 4);
        await pollBackgroundJob(started.job);
        return;
      } else {
        const res = await api.crawlKnowledgeUrl(website.id, crawlUrl);
        setSuccess(`Indexed "${res.document.title}".`);
        refreshIntelligence();
        onChanged();
      }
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
                  Knowledge File (PDF, DOC/DOCX, TXT, MD, XLS/XLSX, CSV, PPT/PPTX, HTML, JSON, Images · max 15 MB)
                </label>
                <input
                  id="kb-file-input"
                  type="file"
                  accept=".txt,.md,.markdown,.csv,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.html,.htm,.json,.png,.jpg,.jpeg,.webp,.bmp"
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
                  checked={fullSiteDiscovery}
                  onChange={(e) => setFullSiteDiscovery(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                />
                <span>Autonomous Multi-Page Discovery (crawl internal pages, sitemap &amp; structured JSON entities)</span>
              </label>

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

              {jobProgress && submitting && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-indigo-900">
                    <span className="truncate">{jobProgress.stage}</span>
                    <span className="font-mono shrink-0 ml-2">{jobProgress.pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-indigo-100 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-300"
                      style={{ width: `${jobProgress.pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-indigo-700 tabular-nums">
                    Discovered: {jobProgress.pagesDiscovered} · Processed: {jobProgress.pagesProcessed}
                  </div>
                </div>
              )}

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

        {intelligence && intelligence.metadata.source_count > 0 && (
          <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Universal Knowledge Intelligence Report</h3>
              {intelligence.coverage && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                  {intelligence.coverage.coveragePct}% Retrieval Coverage
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
                  {intelligence.metadata.source_count}
                </div>
                <div className="text-[11px] text-slate-500">Sources</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-lg font-semibold text-indigo-600 font-mono tabular-nums">
                  {intelligence.metadata.entity_count}
                </div>
                <div className="text-[11px] text-slate-500">Entities Linked</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-lg font-semibold text-slate-900 font-mono tabular-nums">
                  {intelligence.metadata.fact_count}
                </div>
                <div className="text-[11px] text-slate-500">Structured Facts</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-lg font-semibold text-amber-600 font-mono tabular-nums">
                  {intelligence.conflicts.length}
                </div>
                <div className="text-[11px] text-slate-500">Conflicts Flagged</div>
              </div>
            </div>

            {intelligence.topics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {intelligence.topics.slice(0, 10).map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px] font-medium"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            {intelligence.conflicts.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1.5">
                <div className="text-xs font-semibold text-amber-900">
                  Detected Knowledge Conflicts ({intelligence.conflicts.length})
                </div>
                {intelligence.conflicts.slice(0, 3).map((c) => (
                  <div key={c.id} className="text-[11px] text-amber-800">
                    <strong>{c.entity_name}</strong> ({c.attribute_name}): &ldquo;{c.value_a}&rdquo; vs &ldquo;{c.value_b}&rdquo;
                  </div>
                ))}
              </div>
            )}

            {(() => {
              const latestWithReport = intelligence.jobs?.find((j) => j.report);
              const rep = latestWithReport?.report;
              if (!rep) return null;
              return (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 text-[11px] text-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      Latest Crawl &amp; OCR Execution Report ({latestWithReport?.status})
                    </span>
                    {rep.limitsReached.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                        Limits reached: {rep.limitsReached.join(', ')}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>Discovered: <strong>{rep.totalPagesDiscovered}</strong></div>
                    <div>Processed: <strong>{rep.pagesProcessed}</strong></div>
                    <div>Skipped: <strong>{rep.pagesSkipped.length}</strong></div>
                    <div>JS Rendered: <strong>{rep.jsRenderedPages}</strong></div>
                    <div>Static Fallback: <strong>{rep.staticFallbackPages}</strong></div>
                    <div>PDF / OCR Pages: <strong>{rep.pdfPagesProcessed} / {rep.ocrPagesProcessed}</strong></div>
                  </div>
                  {rep.ocrConfidenceAvg !== null && (
                    <div>Average OCR Confidence: <strong>{rep.ocrConfidenceAvg}%</strong></div>
                  )}
                  {rep.pagesSkipped.length > 0 && (
                    <div className="text-slate-600">
                      Skipped sample: {rep.pagesSkipped.slice(0, 2).map((s) => `${s.url} (${s.reason})`).join('; ')}
                    </div>
                  )}
                  {rep.failedPages.length > 0 && (
                    <div className="text-rose-700">
                      Failed ({rep.failedPages.length}): {rep.failedPages.slice(0, 2).map((f) => `${f.url} (${f.error})`).join('; ')}
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        )}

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

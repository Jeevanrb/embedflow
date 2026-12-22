import { generateId } from '../crypto';
import type { DatabaseClient } from '../db';
import { crawlWebsiteAutonomously } from './crawler';
import { getCrawlerLimits, getWorkerLimits } from './limits';
import { normalizeKnowledgeForRag } from './normalizer';
import { parseUploadedKnowledgeFile } from './parser';
import { ingestKnowledgeDocument } from './retriever';
import { indexUkieSource, rebuildTenantKnowledgeGraph } from './ukie';

export type JobStatus = 'queued' | 'processing' | 'completed' | 'partially_completed' | 'failed' | 'cancelled';

export interface KnowledgeJobReport {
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
}

export interface CrawlJobPayload {
  url: string;
  maxPages?: number;
  maxDepth?: number;
  enablePlaywright?: boolean;
  concurrency?: number;
}

export function isServerlessRuntime(): boolean {
  return Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL);
}

export interface FileJobPayload {
  originalName: string;
  title?: string;
  bufferBase64: string;
}

interface ActiveQueueItem {
  jobId: string;
  websiteId: string;
  run: () => Promise<void>;
}

const activeQueue: ActiveQueueItem[] = [];
let runningCount = 0;

function scheduleDrain(): void {
  const { maxConcurrentJobs } = getWorkerLimits();
  while (runningCount < maxConcurrentJobs && activeQueue.length > 0) {
    const next = activeQueue.shift()!;
    runningCount += 1;
    void next
      .run()
      .catch((err) => {
        console.error(`[UKIE Job ${next.jobId}] Unhandled worker error:`, err);
      })
      .finally(() => {
        runningCount = Math.max(0, runningCount - 1);
        scheduleDrain();
      });
  }
}

export async function recoverStaleJobs(db: DatabaseClient): Promise<number> {
  const { staleJobTimeoutMs } = getWorkerLimits();
  const cutoff = new Date(Date.now() - staleJobTimeoutMs).toISOString();
  const now = new Date().toISOString();

  const stale = await db.query<{ id: string }>(
    `SELECT id FROM knowledge_jobs
     WHERE status IN ('processing', 'running', 'queued') AND updated_at < ?`,
    [cutoff],
  );

  for (const row of stale) {
    await db.run(
      `UPDATE knowledge_jobs
       SET status = 'failed',
           stage = 'Recovered after worker interruption',
           error_message = COALESCE(error_message, 'Worker process stopped before job finished. You may safely retry.'),
           updated_at = ?
       WHERE id = ?`,
      [now, row.id],
    );
  }
  return stale.length;
}

async function updateJobRecord(
  db: DatabaseClient,
  jobId: string,
  fields: {
    status?: JobStatus;
    stage: string;
    progressPct: number;
    pagesDiscovered?: number;
    pagesProcessed?: number;
    entitiesCount?: number;
    factsCount?: number;
    conflictsCount?: number;
    warnings?: string[];
    report?: KnowledgeJobReport;
    errorMessage?: string | null;
  },
): Promise<void> {
  await db.run(
    `UPDATE knowledge_jobs SET
      status = COALESCE(?, status),
      stage = ?,
      progress_pct = ?,
      pages_discovered = COALESCE(?, pages_discovered),
      pages_processed = COALESCE(?, pages_processed),
      entities_count = COALESCE(?, entities_count),
      facts_count = COALESCE(?, facts_count),
      conflicts_count = COALESCE(?, conflicts_count),
      warnings_json = COALESCE(?, warnings_json),
      report_json = COALESCE(?, report_json),
      error_message = COALESCE(?, error_message),
      updated_at = ?
     WHERE id = ?`,
    [
      fields.status ?? null,
      fields.stage,
      Math.max(0, Math.min(100, Math.round(fields.progressPct))),
      fields.pagesDiscovered ?? null,
      fields.pagesProcessed ?? null,
      fields.entitiesCount ?? null,
      fields.factsCount ?? null,
      fields.conflictsCount ?? null,
      fields.warnings ? JSON.stringify(fields.warnings.slice(0, 30)) : null,
      fields.report ? JSON.stringify(fields.report) : null,
      fields.errorMessage ?? null,
      new Date().toISOString(),
      jobId,
    ],
  );
}

async function isJobCancelled(db: DatabaseClient, jobId: string): Promise<boolean> {
  const row = await db.get<{ status: string }>('SELECT status FROM knowledge_jobs WHERE id = ?', [jobId]);
  return row?.status === 'cancelled';
}

export async function runCrawlJob(db: DatabaseClient, jobId: string, websiteId: string, payload: CrawlJobPayload): Promise<void> {
  const limits = getCrawlerLimits({
    maxPagesPerWebsite: payload.maxPages,
    maxCrawlDepth: payload.maxDepth,
  });

  try {
    if (await isJobCancelled(db, jobId)) return;

    await updateJobRecord(db, jobId, {
      status: 'processing',
      stage: 'Launching Playwright / discovering pages',
      progressPct: 12,
    });

    const crawl = await crawlWebsiteAutonomously(payload.url, {
      maxPages: limits.maxPagesPerWebsite,
      maxDepth: limits.maxCrawlDepth,
      concurrency: payload.concurrency ?? limits.maxConcurrentBrowserPages,
      pageTimeoutMs: limits.pageNavigationTimeoutMs,
      totalDurationMs: limits.totalCrawlDurationMs,
      maxRedirects: limits.maxRedirectsPerUrl,
      maxContentBytesPerPage: limits.maxExtractedContentBytesPerPage,
      retryFailedPages: limits.retryFailedPages,
      enablePlaywright: payload.enablePlaywright ?? limits.enablePlaywright,
      isCancelled: () => isJobCancelled(db, jobId),
      onProgress: (info) => {
        const pct = 15 + Math.min(45, Math.round((info.processed / limits.maxPagesPerWebsite) * 45));
        void updateJobRecord(db, jobId, {
          stage: `Crawling (${info.processed}/${info.discovered} pages · JS:${info.jsRendered} Static:${info.staticFallback})`,
          progressPct: pct,
          pagesDiscovered: info.discovered,
          pagesProcessed: info.processed,
        });
      },
    });

    if (await isJobCancelled(db, jobId)) return;

    if (crawl.pages.length === 0) {
      const report: KnowledgeJobReport = {
        totalPagesDiscovered: crawl.discoveredCount,
        pagesProcessed: 0,
        pagesSkipped: crawl.skippedPages,
        jsRenderedPages: crawl.jsRenderedPages,
        staticFallbackPages: crawl.staticFallbackPages,
        pdfPagesProcessed: 0,
        ocrPagesProcessed: 0,
        ocrConfidenceAvg: null,
        failedPages: crawl.failedUrls.map((f) => ({ url: f.url, error: f.reason })),
        limitsReached: crawl.limitsReached,
      };
      await updateJobRecord(db, jobId, {
        status: 'failed',
        stage: 'Crawl failed',
        progressPct: 100,
        pagesDiscovered: crawl.discoveredCount,
        pagesProcessed: 0,
        warnings: [...crawl.warnings, ...crawl.failedUrls.map((f) => `${f.url}: ${f.reason}`)],
        report,
        errorMessage: crawl.failedUrls[0]?.reason ?? 'No readable pages could be extracted from that URL.',
      });
      return;
    }

    await updateJobRecord(db, jobId, {
      stage: 'Structuring JSON knowledge & indexing chunks',
      progressPct: 65,
      pagesDiscovered: crawl.discoveredCount,
      pagesProcessed: crawl.pages.length,
    });

    let lastGraph = { entitiesCount: 0, factsCount: 0, conflictsCount: 0 };
    for (let i = 0; i < crawl.pages.length; i++) {
      if (await isJobCancelled(db, jobId)) return;
      const page = crawl.pages[i];
      const normalized = normalizeKnowledgeForRag(page.title, page.content);
      const doc = await ingestKnowledgeDocument(db, {
        websiteId,
        title: page.title,
        sourceType: 'crawl',
        sourceRef: page.url,
        content: normalized.normalizedContent,
      });

      const ukieRes = await indexUkieSource(
        db,
        {
          websiteId,
          documentId: doc.id,
          title: page.title,
          sourceType: 'crawl',
          sourceRef: page.url,
          content: normalized.repairedSourceText,
          mimeType: 'text/html',
          warnings: crawl.warnings.slice(0, 5),
          metadata: {
            renderMode: page.renderMode,
            headingsCount: page.headings.length,
            linksCount: page.internalLinks.length,
          },
        },
        { skipGraphRebuild: i < crawl.pages.length - 1 },
      );
      lastGraph = {
        entitiesCount: ukieRes.entitiesCount,
        factsCount: ukieRes.factsCount,
        conflictsCount: ukieRes.conflictsCount,
      };
    }

    const finalGraph = await rebuildTenantKnowledgeGraph(db, websiteId);
    const finalMeta = finalGraph.graph.knowledge_base.processing_metadata;
    const hasPartialIssues = crawl.failedUrls.length > 0 || crawl.limitsReached.length > 0;
    const report: KnowledgeJobReport = {
      totalPagesDiscovered: crawl.discoveredCount,
      pagesProcessed: crawl.pages.length,
      pagesSkipped: crawl.skippedPages,
      jsRenderedPages: crawl.jsRenderedPages,
      staticFallbackPages: crawl.staticFallbackPages,
      pdfPagesProcessed: 0,
      ocrPagesProcessed: 0,
      ocrConfidenceAvg: null,
      failedPages: crawl.failedUrls.map((f) => ({ url: f.url, error: f.reason })),
      limitsReached: crawl.limitsReached,
    };

    await updateJobRecord(db, jobId, {
      status: hasPartialIssues ? 'partially_completed' : 'completed',
      stage: hasPartialIssues ? 'Completed with limits/warnings' : 'Ready',
      progressPct: 100,
      pagesDiscovered: crawl.discoveredCount,
      pagesProcessed: crawl.pages.length,
      entitiesCount: finalMeta.entity_count || lastGraph.entitiesCount,
      factsCount: finalMeta.fact_count || lastGraph.factsCount,
      conflictsCount: finalMeta.conflict_count || lastGraph.conflictsCount,
      warnings: [...crawl.warnings, ...crawl.failedUrls.slice(0, 10).map((f) => `${f.url}: ${f.reason}`)],
      report,
    });
  } catch (err) {
    await updateJobRecord(db, jobId, {
      status: 'failed',
      stage: 'Failed',
      progressPct: 100,
      errorMessage: err instanceof Error ? err.message : 'Autonomous crawl job failed.',
    });
  }
}

export async function runFileJob(db: DatabaseClient, jobId: string, websiteId: string, payload: FileJobPayload): Promise<void> {
  try {
    if (await isJobCancelled(db, jobId)) return;

    await updateJobRecord(db, jobId, {
      status: 'processing',
      stage: 'Extracting text & running local OCR if scanned',
      progressPct: 18,
    });

    const buffer = Buffer.from(payload.bufferBase64, 'base64');
    const parsed = await parseUploadedKnowledgeFile(payload.originalName, buffer, {
      onProgress: (info) => {
        const pct = 20 + Math.min(45, Math.round((info.processedPages / Math.max(1, info.totalPages)) * 45));
        void updateJobRecord(db, jobId, {
          stage: info.stage,
          progressPct: pct,
          pagesDiscovered: info.totalPages,
          pagesProcessed: info.processedPages,
        });
      },
    });

    if (await isJobCancelled(db, jobId)) return;

    await updateJobRecord(db, jobId, {
      stage: 'Structuring JSON knowledge & indexing chunks',
      progressPct: 75,
      pagesDiscovered: parsed.pageCount,
      pagesProcessed: parsed.pdfPagesProcessed ?? parsed.pageCount,
    });

    const finalTitle = payload.title?.trim() || parsed.title;
    const normalized = normalizeKnowledgeForRag(finalTitle, parsed.content);
    const doc = await ingestKnowledgeDocument(db, {
      websiteId,
      title: finalTitle,
      sourceType: 'file',
      sourceRef: payload.originalName,
      content: normalized.normalizedContent,
    });

    const ukie = await indexUkieSource(db, {
      websiteId,
      documentId: doc.id,
      title: doc.title,
      sourceType: 'file',
      sourceRef: payload.originalName,
      content: normalized.repairedSourceText,
      mimeType: parsed.mimeType,
      pageCount: parsed.pageCount,
      warnings: parsed.warnings,
      metadata: {
        extension: parsed.extension,
        ocrUsed: parsed.ocrUsed,
        ocrConfidenceAvg: parsed.ocrConfidenceAvg ?? null,
        tablesCount: parsed.tables.length,
        headingsCount: parsed.headings.length,
      },
    });

    const failedPages = (parsed.failedPages ?? []).map((fp) => ({
      url: `${payload.originalName}#page-${fp.page}`,
      error: fp.error,
    }));
    const limitsReached = parsed.limitsReached ?? [];
    const hasPartial = failedPages.length > 0 || limitsReached.length > 0;

    const report: KnowledgeJobReport = {
      totalPagesDiscovered: parsed.pageCount,
      pagesProcessed: parsed.pdfPagesProcessed ?? parsed.pageCount,
      pagesSkipped: [],
      jsRenderedPages: 0,
      staticFallbackPages: 0,
      pdfPagesProcessed: parsed.pdfPagesProcessed ?? parsed.pageCount,
      ocrPagesProcessed: parsed.ocrPagesProcessed ?? (parsed.ocrUsed ? parsed.pageCount : 0),
      ocrConfidenceAvg: parsed.ocrConfidenceAvg ?? null,
      failedPages,
      limitsReached,
    };

    await updateJobRecord(db, jobId, {
      status: hasPartial ? 'partially_completed' : 'completed',
      stage: hasPartial ? 'Completed with page limits/warnings' : 'Ready',
      progressPct: 100,
      pagesDiscovered: parsed.pageCount,
      pagesProcessed: parsed.pdfPagesProcessed ?? parsed.pageCount,
      entitiesCount: ukie.entitiesCount,
      factsCount: ukie.factsCount,
      conflictsCount: ukie.conflictsCount,
      warnings: parsed.warnings,
      report,
    });
  } catch (err) {
    await updateJobRecord(db, jobId, {
      status: 'failed',
      stage: 'Failed',
      progressPct: 100,
      errorMessage: err instanceof Error ? err.message : 'Document OCR/ingestion failed.',
    });
  }
}

export async function enqueueCrawlJob(
  db: DatabaseClient,
  websiteId: string,
  payload: CrawlJobPayload,
): Promise<{
  jobId: string;
  status: JobStatus;
  reused: boolean;
  stage?: string;
  progressPct?: number;
  pagesDiscovered?: number;
  pagesProcessed?: number;
  entitiesCount?: number;
  factsCount?: number;
  conflictsCount?: number;
  errorMessage?: string | null;
  report?: KnowledgeJobReport | null;
}> {
  // Idempotency: return active job if the same tenant already has a queued/processing crawl for this URL
  const existing = await db.get<{ id: string; status: string }>(
    `SELECT id, status FROM knowledge_jobs
     WHERE website_id = ? AND job_type = 'autonomous_crawl' AND target_ref = ? AND status IN ('queued', 'processing', 'running')
     ORDER BY created_at DESC LIMIT 1`,
    [websiteId, payload.url.slice(0, 300)],
  );
  if (existing && !isServerlessRuntime()) {
    return { jobId: existing.id, status: existing.status as JobStatus, reused: true };
  }

  const jobId = generateId('job');
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO knowledge_jobs (id, website_id, job_type, target_ref, status, stage, progress_pct, created_at, updated_at)
     VALUES (?, ?, 'autonomous_crawl', ?, 'queued', 'Queued for background crawl', 5, ?, ?)`,
    [jobId, websiteId, payload.url.slice(0, 300), now, now],
  );

  // Serverless platforms (Netlify Functions / AWS Lambda) freeze background promises after HTTP response.
  // Execute fast batched static+SPA crawl before returning so jobs never freeze at 75%.
  if (isServerlessRuntime()) {
    await runCrawlJob(db, jobId, websiteId, {
      ...payload,
      enablePlaywright: false,
      concurrency: 4,
    });
    const done = await db.get<Record<string, unknown>>('SELECT * FROM knowledge_jobs WHERE id = ?', [jobId]);
    let report: KnowledgeJobReport | null = null;
    if (done?.report_json) {
      try {
        report = JSON.parse(String(done.report_json)) as KnowledgeJobReport;
      } catch {
        report = null;
      }
    }
    return {
      jobId,
      status: (String(done?.status ?? 'completed') as JobStatus),
      reused: false,
      stage: String(done?.stage ?? 'Ready'),
      progressPct: Number(done?.progress_pct ?? 100),
      pagesDiscovered: Number(done?.pages_discovered ?? 0),
      pagesProcessed: Number(done?.pages_processed ?? 0),
      entitiesCount: Number(done?.entities_count ?? 0),
      factsCount: Number(done?.facts_count ?? 0),
      conflictsCount: Number(done?.conflicts_count ?? 0),
      errorMessage: done?.error_message ? String(done.error_message) : null,
      report,
    };
  }

  activeQueue.push({
    jobId,
    websiteId,
    run: () => runCrawlJob(db, jobId, websiteId, payload),
  });
  scheduleDrain();

  return { jobId, status: 'queued', reused: false };
}

export async function enqueueFileUploadJob(
  db: DatabaseClient,
  websiteId: string,
  payload: FileJobPayload,
): Promise<{
  jobId: string;
  status: JobStatus;
  reused: boolean;
  stage?: string;
  progressPct?: number;
  pagesDiscovered?: number;
  pagesProcessed?: number;
  entitiesCount?: number;
  factsCount?: number;
  conflictsCount?: number;
  errorMessage?: string | null;
  report?: KnowledgeJobReport | null;
}> {
  const jobId = generateId('job');
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO knowledge_jobs (id, website_id, job_type, target_ref, status, stage, progress_pct, created_at, updated_at)
     VALUES (?, ?, 'document_ocr_ingest', ?, 'queued', 'Queued for document extraction & OCR', 5, ?, ?)`,
    [jobId, websiteId, payload.originalName.slice(0, 300), now, now],
  );

  if (isServerlessRuntime()) {
    await runFileJob(db, jobId, websiteId, payload);
    const done = await db.get<Record<string, unknown>>('SELECT * FROM knowledge_jobs WHERE id = ?', [jobId]);
    let report: KnowledgeJobReport | null = null;
    if (done?.report_json) {
      try {
        report = JSON.parse(String(done.report_json)) as KnowledgeJobReport;
      } catch {
        report = null;
      }
    }
    return {
      jobId,
      status: (String(done?.status ?? 'completed') as JobStatus),
      reused: false,
      stage: String(done?.stage ?? 'Ready'),
      progressPct: Number(done?.progress_pct ?? 100),
      pagesDiscovered: Number(done?.pages_discovered ?? 0),
      pagesProcessed: Number(done?.pages_processed ?? 0),
      entitiesCount: Number(done?.entities_count ?? 0),
      factsCount: Number(done?.facts_count ?? 0),
      conflictsCount: Number(done?.conflicts_count ?? 0),
      errorMessage: done?.error_message ? String(done.error_message) : null,
      report,
    };
  }

  activeQueue.push({
    jobId,
    websiteId,
    run: () => runFileJob(db, jobId, websiteId, payload),
  });
  scheduleDrain();

  return { jobId, status: 'queued', reused: false };
}

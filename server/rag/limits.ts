/**
 * Centralized, configurable resource limits for UKIE Website Crawling,
 * Playwright JavaScript Rendering, Scanned-PDF OCR, and Background Workers.
 */

function envInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export interface CrawlerResourceLimits {
  maxPagesPerWebsite: number;
  maxCrawlDepth: number;
  maxConcurrentBrowserPages: number;
  pageNavigationTimeoutMs: number;
  totalCrawlDurationMs: number;
  maxRedirectsPerUrl: number;
  maxExtractedContentBytesPerPage: number;
  retryFailedPages: number;
  enablePlaywright: boolean;
}

export interface PdfOcrResourceLimits {
  maxPdfPagesPerUpload: number;
  maxConcurrentOcrPages: number;
  ocrBatchSize: number;
  ocrTimeoutMs: number;
  minTextCharsPerPageForTextLayer: number;
  renderScale: number;
}

export interface WorkerResourceLimits {
  maxConcurrentJobs: number;
  pollIntervalMs: number;
  staleJobTimeoutMs: number;
}

export function getCrawlerLimits(overrides?: Partial<CrawlerResourceLimits>): CrawlerResourceLimits {
  const defaults: CrawlerResourceLimits = {
    maxPagesPerWebsite: envInt('UKIE_CRAWL_MAX_PAGES', 20, 1, 50),
    maxCrawlDepth: envInt('UKIE_CRAWL_MAX_DEPTH', 3, 0, 5),
    maxConcurrentBrowserPages: envInt('UKIE_CRAWL_CONCURRENCY', 2, 1, 4),
    pageNavigationTimeoutMs: envInt('UKIE_CRAWL_PAGE_TIMEOUT_MS', 20_000, 2_000, 60_000),
    totalCrawlDurationMs: envInt('UKIE_CRAWL_TOTAL_TIMEOUT_MS', 5 * 60_000, 10_000, 15 * 60_000),
    maxRedirectsPerUrl: envInt('UKIE_CRAWL_MAX_REDIRECTS', 5, 0, 10),
    maxExtractedContentBytesPerPage: envInt('UKIE_CRAWL_MAX_PAGE_BYTES', 2 * 1024 * 1024, 32_768, 5 * 1024 * 1024),
    retryFailedPages: envInt('UKIE_CRAWL_RETRIES', 1, 0, 3),
    enablePlaywright: process.env.UKIE_ENABLE_PLAYWRIGHT !== 'false',
  };

  return {
    maxPagesPerWebsite: Math.max(1, Math.min(defaults.maxPagesPerWebsite, overrides?.maxPagesPerWebsite ?? defaults.maxPagesPerWebsite)),
    maxCrawlDepth: Math.max(0, Math.min(defaults.maxCrawlDepth, overrides?.maxCrawlDepth ?? defaults.maxCrawlDepth)),
    maxConcurrentBrowserPages: Math.max(1, Math.min(defaults.maxConcurrentBrowserPages, overrides?.maxConcurrentBrowserPages ?? defaults.maxConcurrentBrowserPages)),
    pageNavigationTimeoutMs: Math.max(1_000, Math.min(defaults.pageNavigationTimeoutMs, overrides?.pageNavigationTimeoutMs ?? defaults.pageNavigationTimeoutMs)),
    totalCrawlDurationMs: Math.max(5_000, Math.min(defaults.totalCrawlDurationMs, overrides?.totalCrawlDurationMs ?? defaults.totalCrawlDurationMs)),
    maxRedirectsPerUrl: Math.max(0, Math.min(defaults.maxRedirectsPerUrl, overrides?.maxRedirectsPerUrl ?? defaults.maxRedirectsPerUrl)),
    maxExtractedContentBytesPerPage: Math.max(16_384, Math.min(defaults.maxExtractedContentBytesPerPage, overrides?.maxExtractedContentBytesPerPage ?? defaults.maxExtractedContentBytesPerPage)),
    retryFailedPages: Math.max(0, Math.min(defaults.retryFailedPages, overrides?.retryFailedPages ?? defaults.retryFailedPages)),
    enablePlaywright: overrides?.enablePlaywright ?? defaults.enablePlaywright,
  };
}

export function getPdfOcrLimits(overrides?: Partial<PdfOcrResourceLimits>): PdfOcrResourceLimits {
  const defaults: PdfOcrResourceLimits = {
    maxPdfPagesPerUpload: envInt('UKIE_PDF_MAX_PAGES', 30, 1, 100),
    maxConcurrentOcrPages: envInt('UKIE_PDF_OCR_CONCURRENCY', 2, 1, 4),
    ocrBatchSize: envInt('UKIE_PDF_OCR_BATCH_SIZE', 4, 1, 10),
    ocrTimeoutMs: envInt('UKIE_PDF_OCR_TIMEOUT_MS', 180_000, 10_000, 600_000),
    minTextCharsPerPageForTextLayer: envInt('UKIE_PDF_MIN_TEXT_CHARS_PER_PAGE', 40, 10, 200),
    renderScale: 1.75,
  };

  return {
    maxPdfPagesPerUpload: Math.max(1, Math.min(defaults.maxPdfPagesPerUpload, overrides?.maxPdfPagesPerUpload ?? defaults.maxPdfPagesPerUpload)),
    maxConcurrentOcrPages: Math.max(1, Math.min(defaults.maxConcurrentOcrPages, overrides?.maxConcurrentOcrPages ?? defaults.maxConcurrentOcrPages)),
    ocrBatchSize: Math.max(1, Math.min(defaults.ocrBatchSize, overrides?.ocrBatchSize ?? defaults.ocrBatchSize)),
    ocrTimeoutMs: Math.max(5_000, Math.min(defaults.ocrTimeoutMs, overrides?.ocrTimeoutMs ?? defaults.ocrTimeoutMs)),
    minTextCharsPerPageForTextLayer: overrides?.minTextCharsPerPageForTextLayer ?? defaults.minTextCharsPerPageForTextLayer,
    renderScale: overrides?.renderScale ?? defaults.renderScale,
  };
}

export function getWorkerLimits(): WorkerResourceLimits {
  return {
    maxConcurrentJobs: envInt('UKIE_WORKER_CONCURRENCY', 2, 1, 4),
    pollIntervalMs: envInt('UKIE_WORKER_POLL_MS', 1500, 250, 30_000),
    staleJobTimeoutMs: envInt('UKIE_WORKER_STALE_MS', 6 * 60_000, 30_000, 30 * 60_000),
  };
}

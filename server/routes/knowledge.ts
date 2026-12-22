import { Router } from 'express';
import multer from 'multer';
import { generateId } from '../crypto';
import type { DatabaseClient } from '../db';
import { createOwnerAuthMiddleware, createWebsiteOwnershipMiddleware } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { crawlWebsiteSafely } from '../rag/crawler';
import { enqueueCrawlJob, enqueueFileUploadJob } from '../rag/jobRunner';
import { getCrawlerLimits } from '../rag/limits';
import { normalizeKnowledgeForRag } from '../rag/normalizer';
import { parseUploadedKnowledgeFile } from '../rag/parser';
import { ingestKnowledgeDocument, retrieveTenantChunks } from '../rag/retriever';
import {
  deleteUkieSourceForDocument,
  indexUkieSource,
  retrieveStructuredFactsForQuery,
} from '../rag/ukie';
import type { KnowledgeDocumentRecord } from '../types';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB max for multi-format PDF/DOCX/XLSX/PPTX/OCR uploads
  },
});

export function createKnowledgeRouter(db: DatabaseClient): Router {
  const router = Router({ mergeParams: true });
  const requireAuth = createOwnerAuthMiddleware(db);
  const requireOwned = createWebsiteOwnershipMiddleware(db);
  const crawlLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'crawl' });

  router.get('/', requireAuth, requireOwned, async (req, res) => {
    try {
      const docs = await db.query<KnowledgeDocumentRecord>(
        `SELECT id, website_id, title, source_type, source_ref, content, chunk_count, char_count, created_at
         FROM knowledge_documents WHERE website_id = ? ORDER BY created_at DESC`,
        [req.website!.id],
      );

      res.json({
        documents: docs.map((d) => ({
          id: d.id,
          title: d.title,
          sourceType: d.source_type,
          sourceRef: d.source_ref,
          preview: d.content.slice(0, 220),
          chunkCount: d.chunk_count,
          charCount: d.char_count,
          createdAt: d.created_at,
        })),
      });
    } catch (err) {
      console.error('[Knowledge GET Error]', err);
      res.status(500).json({ error: 'Failed to load knowledge documents.' });
    }
  });

  // UKIE Intelligence Summary: topics, entities, facts, conflicts, coverage report & background jobs
  router.get('/intelligence', requireAuth, requireOwned, async (req, res) => {
    try {
      const websiteId = req.website!.id;
      const [graphRow, conflicts, jobs] = await Promise.all([
        db.get<{ version: number; schema_version: string; graph_json: string; coverage_report_json: string | null; updated_at: string }>(
          'SELECT version, schema_version, graph_json, coverage_report_json, updated_at FROM knowledge_graphs WHERE website_id = ?',
          [websiteId],
        ),
        db.query<{
          id: string;
          entity_name: string;
          attribute_name: string;
          value_a: string;
          value_b: string;
          source_a_ref: string;
          source_b_ref: string;
          status: string;
          created_at: string;
        }>('SELECT * FROM knowledge_conflicts WHERE website_id = ? ORDER BY created_at DESC LIMIT 30', [websiteId]),
        db.query<{
          id: string;
          job_type: string;
          target_ref: string;
          status: string;
          stage: string;
          progress_pct: number;
          pages_discovered: number;
          pages_processed: number;
          entities_count: number;
          facts_count: number;
          conflicts_count: number;
          warnings_json: string;
          report_json: string | null;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        }>('SELECT * FROM knowledge_jobs WHERE website_id = ? ORDER BY created_at DESC LIMIT 10', [websiteId]),
      ]);

      let graph: Record<string, unknown> | null = null;
      let coverage: Record<string, unknown> | null = null;
      if (graphRow?.graph_json) {
        try {
          graph = JSON.parse(graphRow.graph_json) as Record<string, unknown>;
        } catch {
          graph = null;
        }
      }
      if (graphRow?.coverage_report_json) {
        try {
          coverage = JSON.parse(graphRow.coverage_report_json) as Record<string, unknown>;
        } catch {
          coverage = null;
        }
      }

      const kb = (graph?.knowledge_base as Record<string, unknown> | undefined) ?? null;
      res.json({
        version: graphRow?.version ?? 0,
        schemaVersion: graphRow?.schema_version ?? 'ukie-1.0',
        metadata: kb?.processing_metadata ?? {
          source_count: 0,
          entity_count: 0,
          fact_count: 0,
          relationship_count: 0,
          conflict_count: conflicts.length,
        },
        topics: kb?.topics ?? [],
        entities: Array.isArray(kb?.entities) ? (kb.entities as unknown[]).slice(0, 24) : [],
        conflicts,
        coverage,
        jobs: jobs.map((j) => {
          let warnings: string[] = [];
          try {
            warnings = JSON.parse(j.warnings_json) as string[];
          } catch {
            warnings = [];
          }
          let report: Record<string, unknown> | null = null;
          if (j.report_json) {
            try {
              report = JSON.parse(j.report_json) as Record<string, unknown>;
            } catch {
              report = null;
            }
          }
          return {
            id: j.id,
            jobType: j.job_type,
            targetRef: j.target_ref,
            status: j.status,
            stage: j.stage,
            progressPct: j.progress_pct,
            pagesDiscovered: j.pages_discovered,
            pagesProcessed: j.pages_processed,
            entitiesCount: j.entities_count,
            factsCount: j.facts_count,
            conflictsCount: j.conflicts_count,
            warnings,
            report,
            errorMessage: j.error_message,
            createdAt: j.created_at,
            updatedAt: j.updated_at,
          };
        }),
      });
    } catch (err) {
      console.error('[Knowledge Intelligence Error]', err);
      res.status(500).json({ error: 'Failed to load knowledge intelligence summary.' });
    }
  });

  router.get('/jobs/:jobId', requireAuth, requireOwned, async (req, res) => {
    try {
      const row = await db.get<Record<string, unknown>>(
        'SELECT * FROM knowledge_jobs WHERE id = ? AND website_id = ?',
        [req.params.jobId, req.website!.id],
      );
      if (!row) {
        res.status(404).json({ error: 'Processing job not found.' });
        return;
      }
      let warnings: string[] = [];
      let report: Record<string, unknown> | null = null;
      try {
        warnings = JSON.parse(String(row.warnings_json ?? '[]')) as string[];
      } catch {
        warnings = [];
      }
      if (row.report_json) {
        try {
          report = JSON.parse(String(row.report_json)) as Record<string, unknown>;
        } catch {
          report = null;
        }
      }
      res.json({
        job: {
          ...row,
          warnings,
          report,
          progressPct: row.progress_pct,
          pagesDiscovered: row.pages_discovered,
          pagesProcessed: row.pages_processed,
          entitiesCount: row.entities_count,
          factsCount: row.facts_count,
          conflictsCount: row.conflicts_count,
          errorMessage: row.error_message,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to fetch job status.' });
    }
  });

  router.post('/jobs/:jobId/cancel', requireAuth, requireOwned, async (req, res) => {
    try {
      const job = await db.get<{ id: string; status: string }>(
        'SELECT id, status FROM knowledge_jobs WHERE id = ? AND website_id = ?',
        [req.params.jobId, req.website!.id],
      );
      if (!job) {
        res.status(404).json({ error: 'Processing job not found.' });
        return;
      }
      if (job.status === 'queued' || job.status === 'processing' || job.status === 'running') {
        await db.run(
          `UPDATE knowledge_jobs SET status = 'cancelled', stage = 'Cancelled by user', updated_at = ? WHERE id = ? AND website_id = ?`,
          [new Date().toISOString(), job.id, req.website!.id],
        );
      }
      res.json({ ok: true, id: job.id, status: 'cancelled' });
    } catch {
      res.status(500).json({ error: 'Failed to cancel processing job.' });
    }
  });

  router.post('/text', requireAuth, requireOwned, async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim();
      const content = String(req.body?.content ?? '').trim();

      if (!title || title.length < 2) {
        res.status(400).json({ error: 'Please provide a document title.' });
        return;
      }
      if (!content || content.length < 15) {
        res.status(400).json({ error: 'Knowledge content must be at least 15 characters long.' });
        return;
      }
      if (content.length > 100_000) {
        res.status(400).json({ error: 'Manual text entry cannot exceed 100,000 characters.' });
        return;
      }

      const normalized = normalizeKnowledgeForRag(title, content);
      const doc = await ingestKnowledgeDocument(db, {
        websiteId: req.website!.id,
        title,
        sourceType: 'manual',
        sourceRef: 'manual-entry',
        content: normalized.normalizedContent,
      });

      const ukie = await indexUkieSource(db, {
        websiteId: req.website!.id,
        documentId: doc.id,
        title: doc.title,
        sourceType: 'manual',
        sourceRef: `manual:${doc.id}`,
        content: normalized.repairedSourceText,
      });

      res.status(201).json({
        document: {
          id: doc.id,
          title: doc.title,
          sourceType: doc.source_type,
          sourceRef: doc.source_ref,
          preview: doc.content.slice(0, 220),
          chunkCount: doc.chunk_count,
          charCount: doc.char_count,
          createdAt: doc.created_at,
        },
        ukie,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to ingest text.' });
    }
  });

  router.post('/upload', requireAuth, requireOwned, upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          error: 'Please upload a supported file (PDF, DOC, DOCX, TXT, MD, XLS, XLSX, CSV, PPT, PPTX, HTML, JSON, or image).',
        });
        return;
      }

      const parsed = await parseUploadedKnowledgeFile(file.originalname, file.buffer);
      const customTitle = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : parsed.title;
      const normalized = normalizeKnowledgeForRag(customTitle, parsed.content);

      const doc = await ingestKnowledgeDocument(db, {
        websiteId: req.website!.id,
        title: customTitle,
        sourceType: 'file',
        sourceRef: file.originalname,
        content: normalized.normalizedContent,
      });

      const ukie = await indexUkieSource(db, {
        websiteId: req.website!.id,
        documentId: doc.id,
        title: doc.title,
        sourceType: 'file',
        sourceRef: file.originalname,
        content: normalized.repairedSourceText,
        mimeType: parsed.mimeType,
        pageCount: parsed.pageCount,
        warnings: parsed.warnings,
        metadata: {
          extension: parsed.extension,
          ocrUsed: parsed.ocrUsed,
          tablesCount: parsed.tables.length,
          headingsCount: parsed.headings.length,
        },
      });

      res.status(201).json({
        document: {
          id: doc.id,
          title: doc.title,
          sourceType: doc.source_type,
          sourceRef: doc.source_ref,
          preview: doc.content.slice(0, 220),
          chunkCount: doc.chunk_count,
          charCount: doc.char_count,
          createdAt: doc.created_at,
        },
        ukie: {
          ...ukie,
          warnings: parsed.warnings,
          ocrUsed: parsed.ocrUsed,
          pageCount: parsed.pageCount,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process uploaded file.' });
    }
  });

  // Single-page crawl (backward compatible)
  router.post('/crawl', requireAuth, requireOwned, crawlLimiter, async (req, res) => {
    try {
      const url = String(req.body?.url ?? '').trim();
      if (!url) {
        res.status(400).json({ error: 'Please enter a public HTTP or HTTPS URL to crawl.' });
        return;
      }

      const crawled = await crawlWebsiteSafely(url);
      const normalized = normalizeKnowledgeForRag(crawled.title, crawled.content);
      const doc = await ingestKnowledgeDocument(db, {
        websiteId: req.website!.id,
        title: crawled.title,
        sourceType: 'crawl',
        sourceRef: crawled.url,
        content: normalized.normalizedContent,
      });

      const ukie = await indexUkieSource(db, {
        websiteId: req.website!.id,
        documentId: doc.id,
        title: doc.title,
        sourceType: 'crawl',
        sourceRef: crawled.url,
        content: normalized.repairedSourceText,
        mimeType: 'text/html',
      });

      res.status(201).json({
        document: {
          id: doc.id,
          title: doc.title,
          sourceType: doc.source_type,
          sourceRef: doc.source_ref,
          preview: doc.content.slice(0, 220),
          chunkCount: doc.chunk_count,
          charCount: doc.char_count,
          createdAt: doc.created_at,
        },
        ukie,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Website crawl failed.' });
    }
  });

  // Asynchronous Document & Scanned-PDF OCR Upload (returns jobId immediately)
  router.post('/upload-async', requireAuth, requireOwned, upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          error: 'Please upload a supported file (PDF, DOC, DOCX, TXT, MD, XLS, XLSX, CSV, PPT, PPTX, HTML, JSON, or image).',
        });
        return;
      }
      const customTitle = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : undefined;
      const queued = await enqueueFileUploadJob(db, req.website!.id, {
        originalName: file.originalname,
        title: customTitle,
        bufferBase64: file.buffer.toString('base64'),
      });
      const isDone = queued.status === 'completed' || queued.status === 'partially_completed' || queued.status === 'failed';
      res.status(isDone ? 200 : 202).json({
        job: {
          id: queued.jobId,
          status: queued.status,
          reused: queued.reused,
          stage: queued.stage ?? 'Queued for document extraction & OCR',
          progressPct: queued.progressPct ?? 5,
          pages_discovered: queued.pagesDiscovered ?? 0,
          pages_processed: queued.pagesProcessed ?? 0,
          entities_count: queued.entitiesCount ?? 0,
          facts_count: queued.factsCount ?? 0,
          conflicts_count: queued.conflictsCount ?? 0,
          error_message: queued.errorMessage ?? null,
          report: queued.report ?? null,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to queue file upload.' });
    }
  });

  // Autonomous Multi-Page Website Discovery & Background Job
  router.post('/crawl-site', requireAuth, requireOwned, crawlLimiter, async (req, res) => {
    try {
      const url = String(req.body?.url ?? '').trim();
      if (!url) {
        res.status(400).json({ error: 'Please enter a starting website URL.' });
        return;
      }
      const limits = getCrawlerLimits();
      const maxPages = Math.max(1, Math.min(limits.maxPagesPerWebsite, Number(req.body?.maxPages ?? limits.maxPagesPerWebsite)));
      const maxDepth = Math.max(0, Math.min(limits.maxCrawlDepth, Number(req.body?.maxDepth ?? limits.maxCrawlDepth)));

      const queued = await enqueueCrawlJob(db, req.website!.id, { url, maxPages, maxDepth });
      const isDone = queued.status === 'completed' || queued.status === 'partially_completed' || queued.status === 'failed';
      res.status(isDone ? 200 : 202).json({
        job: {
          id: queued.jobId,
          status: queued.status,
          reused: queued.reused,
          stage: queued.stage ?? (queued.reused ? 'Already processing in background' : 'Queued for background crawl'),
          progressPct: queued.progressPct ?? (queued.reused ? 25 : 5),
          pages_discovered: queued.pagesDiscovered ?? 0,
          pages_processed: queued.pagesProcessed ?? 0,
          entities_count: queued.entitiesCount ?? 0,
          facts_count: queued.factsCount ?? 0,
          conflicts_count: queued.conflictsCount ?? 0,
          error_message: queued.errorMessage ?? null,
          report: queued.report ?? null,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to start autonomous crawl.' });
    }
  });

  router.post('/search', requireAuth, requireOwned, async (req, res) => {
    const query = String(req.body?.query ?? '').trim();
    if (!query) {
      res.status(400).json({ error: 'Search query cannot be empty.' });
      return;
    }
    const topK = Math.max(1, Math.min(8, Number(req.body?.topK ?? 4)));
    const [chunks, facts] = await Promise.all([
      retrieveTenantChunks(db, req.website!.id, query, topK),
      retrieveStructuredFactsForQuery(db, req.website!.id, query, 3),
    ]);
    res.json({ results: chunks, structuredFacts: facts });
  });

  router.delete('/:docId', requireAuth, requireOwned, async (req, res) => {
    try {
      const result = await db.run(
        'DELETE FROM knowledge_documents WHERE id = ? AND website_id = ?',
        [req.params.docId, req.website!.id],
      );
      if (result.changes === 0) {
        res.status(404).json({ error: 'Knowledge document not found.' });
        return;
      }
      await deleteUkieSourceForDocument(db, req.website!.id, req.params.docId);
      res.json({ deleted: true, id: req.params.docId });
    } catch (err) {
      console.error('[Knowledge DELETE Error]', err);
      res.status(500).json({ error: 'Failed to delete knowledge document.' });
    }
  });

  return router;
}

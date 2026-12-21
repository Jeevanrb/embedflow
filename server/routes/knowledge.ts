import { Router } from 'express';
import multer from 'multer';
import type { DatabaseClient } from '../db';
import { createOwnerAuthMiddleware, createWebsiteOwnershipMiddleware } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { crawlWebsiteSafely } from '../rag/crawler';
import { parseUploadedKnowledgeFile } from '../rag/parser';
import { ingestKnowledgeDocument, retrieveTenantChunks } from '../rag/retriever';
import type { KnowledgeDocumentRecord } from '../types';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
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

      const doc = await ingestKnowledgeDocument(db, {
        websiteId: req.website!.id,
        title,
        sourceType: 'manual',
        sourceRef: 'manual-entry',
        content,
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
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to ingest text.' });
    }
  });

  router.post('/upload', requireAuth, requireOwned, upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please upload a TXT, PDF, Markdown, or CSV file.' });
        return;
      }

      const parsed = await parseUploadedKnowledgeFile(file.originalname, file.buffer);
      const customTitle = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : parsed.title;

      const doc = await ingestKnowledgeDocument(db, {
        websiteId: req.website!.id,
        title: customTitle,
        sourceType: 'file',
        sourceRef: file.originalname,
        content: parsed.content,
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
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process uploaded file.' });
    }
  });

  router.post('/crawl', requireAuth, requireOwned, crawlLimiter, async (req, res) => {
    try {
      const url = String(req.body?.url ?? '').trim();
      if (!url) {
        res.status(400).json({ error: 'Please enter a public HTTP or HTTPS URL to crawl.' });
        return;
      }

      const crawled = await crawlWebsiteSafely(url);
      const doc = await ingestKnowledgeDocument(db, {
        websiteId: req.website!.id,
        title: crawled.title,
        sourceType: 'crawl',
        sourceRef: crawled.url,
        content: crawled.content,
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
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Website crawl failed.' });
    }
  });

  router.post('/search', requireAuth, requireOwned, async (req, res) => {
    const query = String(req.body?.query ?? '').trim();
    if (!query) {
      res.status(400).json({ error: 'Search query cannot be empty.' });
      return;
    }
    const topK = Math.max(1, Math.min(8, Number(req.body?.topK ?? 4)));
    const chunks = await retrieveTenantChunks(db, req.website!.id, query, topK);
    res.json({ results: chunks });
  });

  router.delete('/:docId', requireAuth, requireOwned, async (req, res) => {
    const result = await db.run(
      'DELETE FROM knowledge_documents WHERE id = ? AND website_id = ?',
      [req.params.docId, req.website!.id],
    );
    if (result.changes === 0) {
      res.status(404).json({ error: 'Knowledge document not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.docId });
  });

  return router;
}

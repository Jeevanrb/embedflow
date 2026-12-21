import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import type { DatabaseClient } from './db';
import { blockSensitivePathsMiddleware, securityHeadersMiddleware } from './middleware/securityHeaders';
import { createAdminRouter } from './routes/admin';
import { createAuthRouter } from './routes/auth';
import { createConfigRouter } from './routes/config';
import { createConversationsRouter } from './routes/conversations';
import { createKnowledgeRouter } from './routes/knowledge';
import { createModelAdminRouter, createSecurityRouter } from './routes/security';
import { createWebsitesRouter } from './routes/websites';
import { createWidgetPublicRouter } from './routes/widget';
import { getTrainedModel } from './security/mlClassifier';

export function createSecureBotApp(db: DatabaseClient): Express {
  // Ensure the ML Logistic Regression security classifier is trained on startup
  getTrainedModel();

  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(blockSensitivePathsMiddleware);
  app.use(express.json({ limit: '16mb' }));

  // Allow configured frontend origin (e.g. Netlify SPA) to call authenticated dashboard APIs
  const allowedFrontendOrigins = (process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, '').toLowerCase())
    .filter(Boolean);
  if (allowedFrontendOrigins.length > 0) {
    app.use('/api', (req, res, next) => {
      const origin = req.headers.origin?.trim().replace(/\/$/, '').toLowerCase();
      if (origin && allowedFrontendOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin!);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Owner-Api-Key');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
      next();
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: db.dialect,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/SecureBot-Project-Guide.pdf', (_req, res) => {
    const pdfPath = path.resolve(process.cwd(), 'public', 'SecureBot-Project-Guide.pdf');
    if (!fs.existsSync(pdfPath)) {
      res.status(404).json({ error: 'Project guide PDF not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="SecureBot-Project-Guide.pdf"');
    res.sendFile(pdfPath);
  });

  app.get('/SecureBot_Model_Training_Colab.ipynb', (_req, res) => {
    const nbPath = path.resolve(process.cwd(), 'public', 'SecureBot_Model_Training_Colab.ipynb');
    if (!fs.existsSync(nbPath)) {
      res.status(404).json({ error: 'Colab notebook not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/x-ipynb+json');
    res.setHeader('Content-Disposition', 'attachment; filename="SecureBot_Model_Training_Colab.ipynb"');
    res.sendFile(nbPath);
  });

  app.get('/SecureBot-Complete-Project.zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'public', 'SecureBot-Complete-Project.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Complete project archive not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="SecureBot-Complete-Project.zip"');
    res.sendFile(zipPath);
  });

  app.get('/SecureBot-Colab-Tests.zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'public', 'SecureBot-Colab-Tests.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Colab tests archive not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="SecureBot-Colab-Tests.zip"');
    res.sendFile(zipPath);
  });

  // Public embeddable widget script, external test page, and CORS-enforced widget API
  app.use('/', createWidgetPublicRouter(db));

  // Authenticated multi-tenant dashboard APIs (no wildcard CORS)
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/admin', createAdminRouter(db));
  app.use('/api/websites', createWebsitesRouter(db));
  app.use('/api/websites/:websiteId/knowledge', createKnowledgeRouter(db));
  app.use('/api/websites/:websiteId/config', createConfigRouter(db));
  app.use('/api/websites/:websiteId/conversations', createConversationsRouter(db));
  app.use('/api/websites/:websiteId/security', createSecurityRouter(db));
  app.use('/api/security', createModelAdminRouter(db));

  // Global safe error handler (never leak internal DB/stack details in 500 responses)
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status >= 500) {
      console.error('[SecureBot Error]', err);
      res.status(500).json({ error: 'Internal server error' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Request failed';
    res.status(status).json({ error: message });
  });

  return app;
}

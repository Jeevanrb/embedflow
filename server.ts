import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createSecureBotApp } from './server/app';
import { createDatabaseClient } from './server/db';
import { seedDemoWorkspaceIfEmpty } from './server/db/seed';
import { recoverStaleJobs } from './server/rag/jobRunner';

async function startServer() {
  const db = await createDatabaseClient();
  await seedDemoWorkspaceIfEmpty(db);
  await recoverStaleJobs(db);

  const app = createSecureBotApp(db);
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { dotfiles: 'deny', index: false }));
    app.get(/^(?!\/api\/).*/, (req, res) => {
      if (req.path.startsWith('/admin') || req.path.startsWith('/auth')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Frontend build not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SecureBot server running on http://0.0.0.0:${port} (db: ${db.dialect})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SecureBot server:', err);
  process.exit(1);
});

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createSecureBotApp } from './app';
import { createDatabaseClient } from './db';
import { seedDemoWorkspaceIfEmpty } from './db/seed';

let appPromise: Promise<Express> | null = null;

function getApp(): Promise<Express> {
  if (!appPromise) {
    appPromise = (async () => {
      // On Vercel serverless, use DATABASE_URL (PostgreSQL / Supabase Postgres) for persistence.
      // Fallback to /tmp SQLite if DATABASE_URL is not configured yet.
      const db = await createDatabaseClient({
        sqlitePath: process.env.DATABASE_URL ? undefined : '/tmp/embedflow.db',
      });
      await seedDemoWorkspaceIfEmpty(db);
      return createSecureBotApp(db);
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await getApp();
    return app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server initialization error';
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: message }));
  }
}

import serverless from 'serverless-http';
import { createSecureBotApp } from '../../server/app';
import { createDatabaseClient } from '../../server/db';
import { seedDemoWorkspaceIfEmpty } from '../../server/db/seed';

let cachedHandler: ReturnType<typeof serverless> | null = null;

async function getHandler() {
  if (!cachedHandler) {
    const db = await createDatabaseClient({
      sqlitePath: process.env.DATABASE_URL ? undefined : '/tmp/embedflow.db',
    });
    await seedDemoWorkspaceIfEmpty(db);
    const app = createSecureBotApp(db);
    cachedHandler = serverless(app, {
      binary: ['image/*', 'application/pdf', 'application/zip', 'application/octet-stream'],
    });
  }
  return cachedHandler;
}

export async function handler(event: unknown, context: unknown) {
  try {
    const fn = await getHandler();
    return await fn(event as Parameters<typeof fn>[0], context as Parameters<typeof fn>[1]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Netlify function initialization failed';
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: message }),
    };
  }
}

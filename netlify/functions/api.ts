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
    cachedHandler = serverless(app);
  }
  return cachedHandler;
}

export async function handler(event: unknown, context: unknown) {
  const fn = await getHandler();
  return fn(event as Parameters<typeof fn>[0], context as Parameters<typeof fn>[1]);
}

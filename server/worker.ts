import 'dotenv/config';
import { createDatabaseClient } from './db';
import { getWorkerLimits } from './rag/limits';
import { recoverStaleJobs } from './rag/jobRunner';

/**
 * Standalone persistent background worker entry point (`npm run worker`)
 * for production deployments where the API runs separately or serverless.
 * Recovers interrupted jobs on startup and monitors queue health.
 */
async function startWorker() {
  const db = await createDatabaseClient();
  const { pollIntervalMs } = getWorkerLimits();
  const recovered = await recoverStaleJobs(db);
  console.log(`[UKIE Worker] Started (db: ${db.dialect}, recovered stale jobs: ${recovered}, poll: ${pollIntervalMs}ms)`);

  const interval = setInterval(async () => {
    try {
      await recoverStaleJobs(db);
    } catch (err) {
      console.error('[UKIE Worker] Poll recovery error:', err);
    }
  }, Math.max(10_000, pollIntervalMs * 10));

  const shutdown = () => {
    clearInterval(interval);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker().catch((err) => {
  console.error('[UKIE Worker] Fatal startup error:', err);
  process.exit(1);
});

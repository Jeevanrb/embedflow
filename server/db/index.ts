import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { SCHEMA_STATEMENTS } from './schema';

export type SqlParam = string | number | null;

export interface DatabaseClient {
  dialect: 'sqlite' | 'postgres';
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  close(): Promise<void>;
}

function convertPlaceholdersToPg(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

export async function createDatabaseClient(options?: {
  databaseUrl?: string;
  sqlitePath?: string;
}): Promise<DatabaseClient> {
  const databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL?.trim();

  if (databaseUrl && (databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://'))) {
    const isLocalPg = /localhost|127\.0\.0\.1/i.test(databaseUrl);
    const pool = new Pool({
      connectionString: databaseUrl,
      // Keep pool compact for Supabase Transaction Pooler (eu-west-1 cold SSL handshake ~4.5s, warm query ~200ms)
      max: 3,
      min: 1,
      idleTimeoutMillis: 300_000,
      connectionTimeoutMillis: 25_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      ssl: isLocalPg ? undefined : { rejectUnauthorized: false },
    });
    pool.on('error', (err) => {
      console.error('[Postgres Pool Error]', err.message);
    });
    // Fast-path schema check: skip 23 sequential DDL round-trips when Postgres schema is already initialized
    let schemaReady = false;
    try {
      const check = await pool.query<{ ready: string | null; cols: boolean }>(
        `SELECT to_regclass('public.knowledge_graphs')::text AS ready,
                EXISTS (
                  SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'chatbot_configs' AND column_name = 'fallback_reply'
                ) AND EXISTS (
                  SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'websites' AND column_name = 'service_status'
                ) AS cols`,
      );
      schemaReady = Boolean(check.rows[0]?.ready && check.rows[0]?.cols);
    } catch {
      schemaReady = false;
    }

    if (!schemaReady) {
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
      await pool.query(`ALTER TABLE owners ADD COLUMN IF NOT EXISTS contact_details TEXT`);
      await pool.query(`ALTER TABLE websites ADD COLUMN IF NOT EXISTS access_permission_granted INTEGER NOT NULL DEFAULT 1`);
      await pool.query(`ALTER TABLE websites ADD COLUMN IF NOT EXISTS permission_granted_at TEXT`);
      await pool.query(`ALTER TABLE websites ADD COLUMN IF NOT EXISTS service_status TEXT NOT NULL DEFAULT 'active'`);
      await pool.query(`ALTER TABLE chatbot_configs ADD COLUMN IF NOT EXISTS avatar_id TEXT NOT NULL DEFAULT 'astra-orb'`);
      await pool.query(`ALTER TABLE chatbot_configs ADD COLUMN IF NOT EXISTS custom_avatar_url TEXT`);
      await pool.query(`ALTER TABLE chatbot_configs ADD COLUMN IF NOT EXISTS fallback_reply TEXT`);
    }
    return {
      dialect: 'postgres',
      async query<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
        const res = await pool.query(convertPlaceholdersToPg(sql), params);
        return res.rows as T[];
      },
      async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
        const res = await pool.query(convertPlaceholdersToPg(sql), params);
        return res.rows[0] as T | undefined;
      },
      async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
        const res = await pool.query(convertPlaceholdersToPg(sql), params);
        return { changes: res.rowCount ?? 0 };
      },
      async close(): Promise<void> {
        await pool.end();
      },
    };
  }

  const sqlitePath = options?.sqlitePath ?? process.env.SQLITE_PATH?.trim() ?? path.resolve(process.cwd(), 'data', 'securebot.db');
  if (sqlitePath !== ':memory:') {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }

  const { default: Database } = await import('better-sqlite3');
  const sqlite = new Database(sqlitePath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  for (const stmt of SCHEMA_STATEMENTS) {
    sqlite.exec(stmt);
  }

  const ownerColumns = sqlite.prepare(`PRAGMA table_info(owners)`).all() as { name: string }[];
  const ownerColNames = new Set(ownerColumns.map((c) => c.name));
  if (!ownerColNames.has('contact_details')) {
    sqlite.exec(`ALTER TABLE owners ADD COLUMN contact_details TEXT`);
  }

  const websiteColumns = sqlite.prepare(`PRAGMA table_info(websites)`).all() as { name: string }[];
  const websiteColNames = new Set(websiteColumns.map((c) => c.name));
  if (!websiteColNames.has('access_permission_granted')) {
    sqlite.exec(`ALTER TABLE websites ADD COLUMN access_permission_granted INTEGER NOT NULL DEFAULT 1`);
  }
  if (!websiteColNames.has('permission_granted_at')) {
    sqlite.exec(`ALTER TABLE websites ADD COLUMN permission_granted_at TEXT`);
  }
  if (!websiteColNames.has('service_status')) {
    sqlite.exec(`ALTER TABLE websites ADD COLUMN service_status TEXT NOT NULL DEFAULT 'active'`);
  }

  const configColumns = sqlite.prepare(`PRAGMA table_info(chatbot_configs)`).all() as { name: string }[];
  const configColNames = new Set(configColumns.map((c) => c.name));
  if (!configColNames.has('avatar_id')) {
    sqlite.exec(`ALTER TABLE chatbot_configs ADD COLUMN avatar_id TEXT NOT NULL DEFAULT 'astra-orb'`);
  }
  if (!configColNames.has('custom_avatar_url')) {
    sqlite.exec(`ALTER TABLE chatbot_configs ADD COLUMN custom_avatar_url TEXT`);
  }
  if (!configColNames.has('fallback_reply')) {
    sqlite.exec(`ALTER TABLE chatbot_configs ADD COLUMN fallback_reply TEXT`);
  }

  return {
    dialect: 'sqlite',
    async query<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      return sqlite.prepare(sql).get(...params) as T | undefined;
    },
    async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const info = sqlite.prepare(sql).run(...params);
      return { changes: info.changes };
    },
    async close(): Promise<void> {
      sqlite.close();
    },
  };
}

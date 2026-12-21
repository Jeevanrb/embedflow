import { Router } from 'express';
import { generateId, generateOwnerApiKey, generateWidgetId } from '../crypto';
import type { DatabaseClient } from '../db';
import { createOwnerAuthMiddleware, createWebsiteOwnershipMiddleware } from '../middleware/auth';
import type { WebsiteRecord } from '../types';

export function normalizeAllowedOrigins(input: unknown, fallbackUrl?: string): string[] {
  let list: string[] = [];
  if (Array.isArray(input)) {
    list = input.map((v) => String(v).trim()).filter(Boolean);
  } else if (typeof input === 'string') {
    list = input
      .split(/[\n,]+/)
      .map((v) => v.trim())
      .filter(Boolean);
  }

  const normalized: string[] = [];
  for (const item of list) {
    if (item === '*') {
      normalized.push('*');
      continue;
    }
    try {
      const parsed = new URL(item);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        normalized.push(parsed.origin);
      }
    } catch {
      // ignore invalid origin strings
    }
  }

  if (normalized.length === 0) {
    if (fallbackUrl) {
      try {
        const parsed = new URL(fallbackUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return [parsed.origin];
        }
      } catch {
        // fall through
      }
    }
    return ['*'];
  }

  return Array.from(new Set(normalized));
}

function serializeWebsite(row: WebsiteRecord) {
  let origins: string[] = ['*'];
  try {
    origins = JSON.parse(row.allowed_origins) as string[];
  } catch {
    origins = ['*'];
  }
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    widgetId: row.widget_id,
    ownerApiKeyPrefix: row.owner_api_key_prefix,
    allowedOrigins: origins,
    accessPermissionGranted: Boolean(row.access_permission_granted ?? 1),
    permissionGrantedAt: row.permission_granted_at ?? row.created_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createWebsitesRouter(db: DatabaseClient): Router {
  const router = Router();
  const requireAuth = createOwnerAuthMiddleware(db);
  const requireOwned = createWebsiteOwnershipMiddleware(db);

  router.get('/', requireAuth, async (req, res) => {
    try {
      const rows = await db.query<WebsiteRecord>(
        'SELECT * FROM websites WHERE owner_id = ? ORDER BY created_at DESC',
        [req.auth!.ownerId],
      );
      res.json({ websites: rows.map(serializeWebsite) });
    } catch (err) {
      console.error('[Websites GET Error]', err);
      res.status(500).json({ error: 'Failed to load websites.' });
    }
  });

  router.post('/', requireAuth, async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const rawUrl = String(req.body?.url ?? '').trim();

      if (!name || name.length < 2 || name.length > 120) {
        res.status(400).json({ error: 'Website name must be between 2 and 120 characters.' });
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`);
        if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
          throw new Error('Invalid protocol');
        }
      } catch {
        res.status(400).json({ error: 'Please provide a valid HTTP or HTTPS website URL.' });
        return;
      }

      if (req.body?.accessPermissionGranted === false) {
        res.status(400).json({ error: 'Permission to access your website URL is required to use this service.' });
        return;
      }

      const allowedOrigins = normalizeAllowedOrigins(req.body?.allowedOrigins, parsedUrl.origin);
      const websiteId = generateId('web');
      const widgetId = generateWidgetId();
      const { rawKey, prefix, hash } = generateOwnerApiKey();
      const now = new Date().toISOString();

      await db.run(
        `INSERT INTO websites (id, owner_id, name, url, widget_id, owner_api_key_hash, owner_api_key_prefix, allowed_origins, access_permission_granted, permission_granted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          websiteId,
          req.auth!.ownerId,
          name,
          parsedUrl.toString().replace(/\/$/, ''),
          widgetId,
          hash,
          prefix,
          JSON.stringify(allowedOrigins),
          1,
          now,
          now,
          now,
        ],
      );

      const defaultProvider = 'knowledge_only';

      await db.run(
        `INSERT INTO chatbot_configs (
          website_id, bot_name, welcome_message, brand_color, ai_provider, model,
          encrypted_api_key, api_key_hint, temperature, security_strictness,
          flag_threshold, block_threshold, system_instructions, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          websiteId,
          `${name} Assistant`,
          `Hi! I'm the ${name} AI assistant. Ask me anything about our products, services, or policies.`,
          '#2563EB',
          defaultProvider,
          'local-extractive-rag',
          null,
          null,
          0.3,
          'balanced',
          35,
          68,
          `Answer visitor questions politely using only verified knowledge from ${name}.`,
          now,
        ],
      );

      const created = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [websiteId]);
      res.status(201).json({
        website: serializeWebsite(created!),
        ownerApiKey: rawKey, // Returned once upon creation
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to register website.' });
    }
  });

  router.patch('/:websiteId', requireAuth, requireOwned, async (req, res) => {
    try {
      const current = req.website!;
      const name = req.body?.name !== undefined ? String(req.body.name).trim() : current.name;
      const rawUrl = req.body?.url !== undefined ? String(req.body.url).trim() : current.url;

      if (!name || name.length < 2 || name.length > 120) {
        res.status(400).json({ error: 'Website name must be between 2 and 120 characters.' });
        return;
      }

      let cleanUrl = current.url;
      if (rawUrl) {
        try {
          const parsed = new URL(rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Invalid protocol');
          }
          cleanUrl = parsed.toString().replace(/\/$/, '');
        } catch {
          res.status(400).json({ error: 'Please provide a valid HTTP or HTTPS website URL.' });
          return;
        }
      }

      let allowedOriginsJson = current.allowed_origins;
      if (req.body?.allowedOrigins !== undefined) {
        allowedOriginsJson = JSON.stringify(normalizeAllowedOrigins(req.body.allowedOrigins, cleanUrl));
      } else if (req.body?.url !== undefined) {
        // Automatically lock widget snippet to the updated registered website origin
        allowedOriginsJson = JSON.stringify(normalizeAllowedOrigins([], cleanUrl));
      }

      const now = new Date().toISOString();
      await db.run(
        `UPDATE websites SET name = ?, url = ?, allowed_origins = ?, updated_at = ? WHERE id = ? AND owner_id = ?`,
        [name, cleanUrl, allowedOriginsJson, now, current.id, req.auth!.ownerId],
      );

      const updated = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [current.id]);
      res.json({ website: serializeWebsite(updated!) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update website.' });
    }
  });

  router.post('/:websiteId/rotate-key', requireAuth, requireOwned, async (req, res) => {
    const current = req.website!;
    const { rawKey, prefix, hash } = generateOwnerApiKey();
    const now = new Date().toISOString();

    await db.run(
      `UPDATE websites SET owner_api_key_hash = ?, owner_api_key_prefix = ?, updated_at = ? WHERE id = ? AND owner_id = ?`,
      [hash, prefix, now, current.id, req.auth!.ownerId],
    );

    const updated = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [current.id]);
    res.json({
      website: serializeWebsite(updated!),
      ownerApiKey: rawKey,
    });
  });

  router.delete('/:websiteId', requireAuth, requireOwned, async (req, res) => {
    const current = req.website!;
    await db.run('DELETE FROM websites WHERE id = ? AND owner_id = ?', [current.id, req.auth!.ownerId]);
    res.json({ deleted: true, id: current.id });
  });

  return router;
}

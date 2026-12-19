import type { NextFunction, Request, Response } from 'express';
import { verifySecret, verifySessionToken } from '../crypto';
import type { DatabaseClient } from '../db';
import type { WebsiteRecord } from '../types';

export interface AuthContext {
  ownerId: string;
  email: string;
  name: string;
  authType: 'bearer' | 'api_key';
  scopedWebsiteId?: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      website?: WebsiteRecord;
    }
  }
}

export function createOwnerAuthMiddleware(db: DatabaseClient) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const payload = verifySessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
        return;
      }
      req.auth = {
        ownerId: payload.ownerId,
        email: payload.email,
        name: payload.name,
        authType: 'bearer',
      };
      next();
      return;
    }

    // Support programmatic owner API key authentication (scoped strictly to that website)
    const apiKey = req.headers['x-owner-api-key'];
    const websiteIdParam = req.params.websiteId;
    if (typeof apiKey === 'string' && apiKey.startsWith('sb_live_') && websiteIdParam) {
      const website = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [websiteIdParam]);
      if (website && verifySecret(apiKey, website.owner_api_key_hash)) {
        const owner = await db.get<{ id: string; email: string; name: string }>(
          'SELECT id, email, name FROM owners WHERE id = ?',
          [website.owner_id],
        );
        if (owner) {
          req.auth = {
            ownerId: owner.id,
            email: owner.email,
            name: owner.name,
            authType: 'api_key',
            scopedWebsiteId: website.id,
          };
          next();
          return;
        }
      }
      res.status(401).json({ error: 'Invalid owner API key for this website.' });
      return;
    }

    res.status(401).json({ error: 'Authentication required.' });
  };
}

export function createWebsiteOwnershipMiddleware(db: DatabaseClient) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const websiteId = req.params.websiteId;
    if (!websiteId) {
      res.status(400).json({ error: 'Missing website ID.' });
      return;
    }

    if (req.auth.scopedWebsiteId && req.auth.scopedWebsiteId !== websiteId) {
      res.status(403).json({ error: 'API key is not authorized to access this website.' });
      return;
    }

    const website = await db.get<WebsiteRecord>(
      'SELECT * FROM websites WHERE id = ? AND owner_id = ?',
      [websiteId, req.auth.ownerId],
    );

    if (!website) {
      res.status(404).json({ error: 'Website not found or access denied.' });
      return;
    }

    req.website = website;
    next();
  };
}

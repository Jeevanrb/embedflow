import { Router } from 'express';
import { generateId, hashSecret, signSessionToken, verifySecret } from '../crypto';
import type { DatabaseClient } from '../db';
import { DEMO_OWNER_EMAIL } from '../db/seed';
import { createOwnerAuthMiddleware } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import type { OwnerRecord } from '../types';

export function createAuthRouter(db: DatabaseClient): Router {
  const router = Router();
  const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'auth' });
  const requireAuth = createOwnerAuthMiddleware(db);

  router.post('/register', authLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const name = String(req.body?.name ?? '').trim();
      const contactDetails = String(req.body?.contactDetails ?? '').trim();
      const password = String(req.body?.password ?? '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (!name || name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }

      const existing = await db.get<{ id: string }>('SELECT id FROM owners WHERE email = ?', [email]);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const ownerId = generateId('own');
      const now = new Date().toISOString();
      const passwordHash = hashSecret(password);

      await db.run(
        'INSERT INTO owners (id, email, name, contact_details, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [ownerId, email, name, contactDetails || null, passwordHash, now],
      );

      const token = signSessionToken({ ownerId, email, name, role: 'owner' });
      res.status(201).json({
        token,
        owner: { id: ownerId, email, name, contactDetails: contactDetails || null, createdAt: now },
        managedGeminiAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  router.post('/login', authLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const owner = await db.get<OwnerRecord>('SELECT * FROM owners WHERE email = ?', [email]);
      if (!owner || !verifySecret(password, owner.password_hash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signSessionToken({ ownerId: owner.id, email: owner.email, name: owner.name, role: 'owner' });
      res.json({
        token,
        owner: {
          id: owner.id,
          email: owner.email,
          name: owner.name,
          contactDetails: owner.contact_details ?? null,
          createdAt: owner.created_at,
        },
        managedGeminiAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sign-in failed.' });
    }
  });

  router.post('/demo', authLimiter, async (_req, res) => {
    try {
      const owner = await db.get<OwnerRecord>('SELECT * FROM owners WHERE email = ?', [DEMO_OWNER_EMAIL]);
      if (!owner) {
        res.status(404).json({ error: 'Demo workspace is not initialized.' });
        return;
      }
      const token = signSessionToken({ ownerId: owner.id, email: owner.email, name: owner.name, role: 'owner' });
      res.json({
        token,
        owner: {
          id: owner.id,
          email: owner.email,
          name: owner.name,
          contactDetails: owner.contact_details ?? null,
          createdAt: owner.created_at,
        },
        managedGeminiAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not open demo workspace.' });
    }
  });

  router.get('/me', requireAuth, async (req, res) => {
    const owner = await db.get<{ id: string; email: string; name: string; created_at: string }>(
      'SELECT id, email, name, created_at FROM owners WHERE id = ?',
      [req.auth!.ownerId],
    );
    if (!owner) {
      res.status(404).json({ error: 'Owner account not found.' });
      return;
    }
    res.json({
      owner: { id: owner.id, email: owner.email, name: owner.name, createdAt: owner.created_at },
      managedGeminiAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Exchange a verified Supabase Auth JWT for a SecureBot tenant session token
  router.post('/supabase-exchange', authLimiter, async (req, res) => {
    try {
      const accessToken = String(req.body?.accessToken ?? '').trim();
      const contactDetails = String(req.body?.contactDetails ?? '').trim();
      const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
      const supabaseAnonKey = (process.env.VITE_SUPABASE_ANON_KEY || '').trim();

      if (!accessToken) {
        res.status(400).json({ error: 'Supabase access token is required.' });
        return;
      }
      if (!supabaseUrl || !supabaseAnonKey) {
        res.status(500).json({ error: 'Supabase environment variables are not configured on the server.' });
        return;
      }

      const verifyRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: supabaseAnonKey,
        },
      });

      if (!verifyRes.ok) {
        res.status(401).json({ error: 'Invalid or expired Supabase session.' });
        return;
      }

      const sbUser = (await verifyRes.json()) as {
        id?: string;
        email?: string;
        email_confirmed_at?: string | null;
        user_metadata?: { full_name?: string; contact_details?: string };
      };

      const email = String(sbUser.email ?? '').trim().toLowerCase();
      if (!email) {
        res.status(400).json({ error: 'Verified email address is missing from Supabase user.' });
        return;
      }
      if (!sbUser.email_confirmed_at) {
        res.status(403).json({ error: 'Please verify your email address before accessing your workspace.' });
        return;
      }

      const nameFromMeta = String(sbUser.user_metadata?.full_name ?? '').trim();
      const contactFromMeta = String(sbUser.user_metadata?.contact_details ?? contactDetails ?? '').trim();
      const displayName = nameFromMeta.length >= 2 ? nameFromMeta : email.split('@')[0];

      let owner = await db.get<OwnerRecord>('SELECT * FROM owners WHERE email = ?', [email]);
      if (!owner) {
        const ownerId = generateId('own');
        const now = new Date().toISOString();
        const placeholderHash = hashSecret(generateId('sb_ext'));
        await db.run(
          'INSERT INTO owners (id, email, name, contact_details, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [ownerId, email, displayName, contactFromMeta || null, placeholderHash, now],
        );
        owner = await db.get<OwnerRecord>('SELECT * FROM owners WHERE id = ?', [ownerId]);
      }

      if (!owner) {
        res.status(500).json({ error: 'Failed to provision workspace owner.' });
        return;
      }

      const token = signSessionToken({
        ownerId: owner.id,
        email: owner.email,
        name: owner.name,
        role: 'owner',
      });

      res.json({
        token,
        owner: {
          id: owner.id,
          email: owner.email,
          name: owner.name,
          contactDetails: owner.contact_details ?? null,
          createdAt: owner.created_at,
        },
        managedGeminiAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Supabase session exchange failed.' });
    }
  });

  return router;
}

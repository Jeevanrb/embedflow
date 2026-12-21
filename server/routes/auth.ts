import crypto from 'node:crypto';
import { Router } from 'express';
import { generateId, hashSecret, signSessionToken, verifySecret } from '../crypto';
import type { DatabaseClient } from '../db';
import { DEMO_OWNER_EMAIL } from '../db/seed';
import { buildOtpEmail, EmailDeliveryError, sendEmail } from '../email/mailer';
import { createOwnerAuthMiddleware } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import type { OwnerRecord } from '../types';

export function createAuthRouter(db: DatabaseClient): Router {
  const router = Router();
  const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'auth' });
  const requireAuth = createOwnerAuthMiddleware(db);
  const otpLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'otp' });

  // Step 1: Request a real 6-digit email verification code (no account is created until verified)
  router.post('/request-otp', otpLimiter, async (req, res) => {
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
      if (!contactDetails || contactDetails.replace(/\D/g, '').length < 6) {
        res.status(400).json({ error: 'A valid mobile number is required.' });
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

      const code = String(crypto.randomInt(100000, 1000000));
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      const codeHash = hashSecret(code);
      const passwordHash = hashSecret(password);

      // Deliver the 6-digit OTP email BEFORE saving the pending verification row
      const mail = buildOtpEmail({ name, code, email });
      const sent = await sendEmail({
        to: email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });

      await db.run('DELETE FROM email_verification_codes WHERE email = ?', [email]);
      await db.run(
        `INSERT INTO email_verification_codes (email, name, contact_details, password_hash, code_hash, expires_at, attempts, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
        [email, name, contactDetails || null, passwordHash, codeHash, expiresAt, now.toISOString()],
      );

      res.json({
        sent: true,
        email,
        provider: sent.provider,
        expiresInSeconds: 600,
      });
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send verification code.' });
    }
  });

  // Step 2: Resend a fresh 6-digit code for a pending email verification
  router.post('/resend-otp', otpLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!email) {
        res.status(400).json({ error: 'Email address is required.' });
        return;
      }

      const pending = await db.get<{ email: string; name: string }>(
        'SELECT email, name FROM email_verification_codes WHERE email = ?',
        [email],
      );
      if (!pending) {
        res.status(404).json({ error: 'No pending verification found for this email. Please register again.' });
        return;
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const mail = buildOtpEmail({ name: pending.name, code, email });
      const sent = await sendEmail({
        to: email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });

      await db.run(
        'UPDATE email_verification_codes SET code_hash = ?, expires_at = ?, attempts = 0 WHERE email = ?',
        [hashSecret(code), expiresAt, email],
      );

      res.json({
        sent: true,
        email,
        provider: sent.provider,
        expiresInSeconds: 600,
      });
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to resend verification code.' });
    }
  });

  // Step 3: Verify the 6-digit code and create the verified client account
  router.post('/verify-otp', otpLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const code = String(req.body?.code ?? '').replace(/\D/g, '');

      if (!email || code.length !== 6) {
        res.status(400).json({ error: 'Please enter the full 6-digit verification code.' });
        return;
      }

      const pending = await db.get<{
        email: string;
        name: string;
        contact_details: string | null;
        password_hash: string;
        code_hash: string;
        expires_at: string;
        attempts: number;
      }>('SELECT * FROM email_verification_codes WHERE email = ?', [email]);

      if (!pending) {
        res.status(404).json({ error: 'No pending verification code found. Please register again.' });
        return;
      }
      if (new Date(pending.expires_at).getTime() < Date.now()) {
        await db.run('DELETE FROM email_verification_codes WHERE email = ?', [email]);
        res.status(410).json({ error: 'This verification code has expired. Please request a new code.' });
        return;
      }
      if (Number(pending.attempts ?? 0) >= 5) {
        await db.run('DELETE FROM email_verification_codes WHERE email = ?', [email]);
        res.status(429).json({ error: 'Too many invalid attempts. Please register again to get a new code.' });
        return;
      }

      if (!verifySecret(code, pending.code_hash)) {
        await db.run('UPDATE email_verification_codes SET attempts = attempts + 1 WHERE email = ?', [email]);
        res.status(401).json({ error: 'Incorrect 6-digit verification code. Please check your email and try again.' });
        return;
      }

      const existing = await db.get<{ id: string }>('SELECT id FROM owners WHERE email = ?', [email]);
      if (existing) {
        await db.run('DELETE FROM email_verification_codes WHERE email = ?', [email]);
        res.status(409).json({ error: 'This email is already registered. Please sign in.' });
        return;
      }

      const ownerId = generateId('own');
      const now = new Date().toISOString();
      await db.run(
        'INSERT INTO owners (id, email, name, contact_details, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [ownerId, email, pending.name, pending.contact_details || null, pending.password_hash, now],
      );
      await db.run('DELETE FROM email_verification_codes WHERE email = ?', [email]);

      const token = signSessionToken({ ownerId, email, name: pending.name, role: 'owner' });
      res.status(201).json({
        token,
        owner: {
          id: ownerId,
          email,
          name: pending.name,
          contactDetails: pending.contact_details || null,
          createdAt: now,
        },
        managedGeminiAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Verification failed.' });
    }
  });

  // Step 4: Forgot Password -> Send 6-digit reset OTP to registered owner email
  router.post('/forgot-password', otpLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const owner = await db.get<OwnerRecord>('SELECT id, name, email FROM owners WHERE email = ?', [email]);
      if (owner) {
        const code = String(crypto.randomInt(100000, 1000000));
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
        const subject = `${code} is your EmbedFlow password reset code`;
        const text = `Hello ${owner.name},\n\nYour EmbedFlow 6-digit password reset code is: ${code}\n\nThis code expires in 10 minutes.`;
        const mail = buildOtpEmail({ name: owner.name, code, email });
        await sendEmail({
          to: email,
          subject,
          html: mail.html.replace('activate your EmbedFlow workspace', 'reset your EmbedFlow password'),
          text,
        });
        const resetKey = `reset:${email}`;
        await db.run('DELETE FROM email_verification_codes WHERE email = ?', [resetKey]);
        await db.run(
          `INSERT INTO email_verification_codes (email, name, contact_details, password_hash, code_hash, expires_at, attempts, created_at)
           VALUES (?, ?, NULL, 'reset', ?, ?, 0, ?)`,
          [resetKey, owner.name, hashSecret(code), expiresAt, now.toISOString()],
        );
      }

      // Never disclose whether an email exists
      res.json({ sent: true });
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to process password reset request.' });
    }
  });

  // Step 5: Verify 6-digit reset OTP and update password in owners table
  router.post('/reset-password', otpLimiter, async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const code = String(req.body?.code ?? '').replace(/\D/g, '');
      const newPassword = String(req.body?.newPassword ?? '');

      if (!email || code.length !== 6) {
        res.status(400).json({ error: 'Please enter the 6-digit reset code from your email.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      const resetKey = `reset:${email}`;
      const pending = await db.get<{
        code_hash: string;
        expires_at: string;
        attempts: number;
      }>('SELECT code_hash, expires_at, attempts FROM email_verification_codes WHERE email = ?', [resetKey]);

      if (!pending) {
        res.status(404).json({ error: 'No pending password reset found. Please request a new reset code.' });
        return;
      }
      if (new Date(pending.expires_at).getTime() < Date.now()) {
        await db.run('DELETE FROM email_verification_codes WHERE email = ?', [resetKey]);
        res.status(410).json({ error: 'This reset code has expired. Please request a new one.' });
        return;
      }
      if (Number(pending.attempts ?? 0) >= 5) {
        await db.run('DELETE FROM email_verification_codes WHERE email = ?', [resetKey]);
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new reset code.' });
        return;
      }
      if (!verifySecret(code, pending.code_hash)) {
        await db.run('UPDATE email_verification_codes SET attempts = attempts + 1 WHERE email = ?', [resetKey]);
        res.status(401).json({ error: 'Incorrect 6-digit reset code.' });
        return;
      }

      await db.run('UPDATE owners SET password_hash = ? WHERE email = ?', [hashSecret(newPassword), email]);
      await db.run('DELETE FROM email_verification_codes WHERE email = ?', [resetKey]);

      res.json({ updated: true });
    } catch {
      res.status(500).json({ error: 'Failed to update password.' });
    }
  });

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
    try {
      const owner = await db.get<{ id: string; email: string; name: string; contact_details: string | null; created_at: string }>(
        'SELECT id, email, name, contact_details, created_at FROM owners WHERE id = ?',
        [req.auth!.ownerId],
      );
      if (!owner) {
        res.status(404).json({ error: 'Owner account not found.' });
        return;
      }
      res.json({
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
      console.error('[Auth /me Error]', err);
      res.status(500).json({ error: 'Failed to load profile.' });
    }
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
      } else if (!owner.contact_details && contactFromMeta) {
        await db.run('UPDATE owners SET contact_details = ? WHERE id = ?', [contactFromMeta, owner.id]);
        owner = { ...owner, contact_details: contactFromMeta };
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

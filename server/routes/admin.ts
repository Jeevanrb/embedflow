import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { generateId, signSessionToken, verifySessionToken } from '../crypto';
import type { DatabaseClient } from '../db';
import { createRateLimiter } from '../middleware/rateLimit';
import type {
  ChatbotConfigRecord,
  KnowledgeDocumentRecord,
  OwnerRecord,
  SecurityEventRecord,
  WebsiteRecord,
} from '../types';

function getAdminCredentials(): { email: string; password: string } {
  return {
    email: (process.env.ADMIN_EMAIL?.trim() || 'admin@securebot.local').toLowerCase(),
    password: process.env.ADMIN_PASSWORD?.trim() || 'Admin@123456',
  };
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAdminMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  req.auth = {
    ownerId: payload.ownerId,
    email: payload.email,
    name: payload.name,
    authType: 'bearer',
  };
  next();
}

export function createAdminRouter(db: DatabaseClient): Router {
  const router = Router();
  const loginLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'admin-login' });

  router.post('/login', loginLimiter, (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const expected = getAdminCredentials();

    if (!email || !password) {
      res.status(400).json({ error: 'Admin email and password are required.' });
      return;
    }

    if (!safeTimingEqual(email, expected.email) || !safeTimingEqual(password, expected.password)) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const token = signSessionToken({
      ownerId: 'admin_root',
      email: expected.email,
      name: 'Platform Administrator',
      role: 'admin',
    });

    res.json({
      token,
      admin: {
        id: 'admin_root',
        email: expected.email,
        name: 'Platform Administrator',
      },
    });
  });

  router.get('/overview', requireAdminMiddleware, async (_req, res) => {
    try {
      const owners = await db.query<OwnerRecord>('SELECT * FROM owners ORDER BY created_at DESC');
      const websites = await db.query<WebsiteRecord>('SELECT * FROM websites ORDER BY created_at DESC');
      const configs = await db.query<ChatbotConfigRecord>('SELECT * FROM chatbot_configs');
      const docs = await db.query<KnowledgeDocumentRecord>(
        'SELECT id, website_id, title, source_type, source_ref, chunk_count, char_count, created_at FROM knowledge_documents ORDER BY created_at DESC',
      );
      const events = await db.query<SecurityEventRecord>(
        'SELECT * FROM security_events ORDER BY created_at DESC LIMIT 200',
      );
      const convCounts = await db.query<{ website_id: string; count: number }>(
        'SELECT website_id, COUNT(*) as count FROM conversations GROUP BY website_id',
      );

      const ownerMap = new Map(owners.map((o) => [o.id, o]));
      const configMap = new Map(configs.map((c) => [c.website_id, c]));
      const convCountMap = new Map(convCounts.map((c) => [c.website_id, Number(c.count)]));

      const docsByWebsite = new Map<string, KnowledgeDocumentRecord[]>();
      for (const d of docs) {
        const list = docsByWebsite.get(d.website_id) ?? [];
        list.push(d);
        docsByWebsite.set(d.website_id, list);
      }

      const eventsByWebsite = new Map<string, SecurityEventRecord[]>();
      for (const e of events) {
        const list = eventsByWebsite.get(e.website_id) ?? [];
        list.push(e);
        eventsByWebsite.set(e.website_id, list);
      }

      const serializeEvent = (ev: SecurityEventRecord, siteName?: string, clientEmail?: string) => {
        let reasons: string[] = [];
        try {
          reasons = JSON.parse(ev.reasons_json) as string[];
        } catch {
          reasons = [];
        }
        return {
          id: ev.id,
          websiteId: ev.website_id,
          websiteName: siteName ?? '',
          clientEmail: clientEmail ?? '',
          promptText: ev.prompt_text,
          decision: ev.decision,
          riskScore: ev.risk_score,
          mlLabel: ev.ml_label,
          reasons,
          outputRedacted: Boolean(ev.output_redacted),
          createdAt: ev.created_at,
        };
      };

      const clients = websites.map((site) => {
        const owner = ownerMap.get(site.owner_id);
        const cfg = configMap.get(site.id);
        const siteDocs = docsByWebsite.get(site.id) ?? [];
        const siteEvents = eventsByWebsite.get(site.id) ?? [];

        const allowedCount = siteEvents.filter((e) => e.decision === 'allow').length;
        const flaggedCount = siteEvents.filter((e) => e.decision === 'flag').length;
        const blockedCount = siteEvents.filter((e) => e.decision === 'block').length;
        const threats = siteEvents
          .filter((e) => e.decision === 'flag' || e.decision === 'block')
          .slice(0, 25)
          .map((e) => serializeEvent(e, site.name, owner?.email));

        return {
          website: {
            id: site.id,
            name: site.name,
            url: site.url,
            widgetId: site.widget_id,
            accessPermissionGranted: Boolean(site.access_permission_granted ?? 1),
            permissionGrantedAt: site.permission_granted_at ?? site.created_at,
            createdAt: site.created_at,
          },
          owner: {
            id: owner?.id ?? site.owner_id,
            name: owner?.name ?? 'Unknown Client',
            email: owner?.email ?? '',
            contactDetails: owner?.contact_details ?? null,
            createdAt: owner?.created_at ?? site.created_at,
          },
          config: cfg
            ? {
                botName: cfg.bot_name,
                welcomeMessage: cfg.welcome_message,
                brandColor: cfg.brand_color,
                avatarId: cfg.avatar_id ?? 'astra-orb',
                customAvatarUrl: cfg.custom_avatar_url ?? null,
                fallbackReply: cfg.fallback_reply ?? null,
                aiProvider: cfg.ai_provider,
                model: cfg.model,
                securityStrictness: cfg.security_strictness,
                flagThreshold: cfg.flag_threshold,
                blockThreshold: cfg.block_threshold,
                systemInstructions: cfg.system_instructions,
                updatedAt: cfg.updated_at,
              }
            : null,
          knowledge: {
            totalDocuments: siteDocs.length,
            totalChunks: siteDocs.reduce((sum, d) => sum + d.chunk_count, 0),
            manualCount: siteDocs.filter((d) => d.source_type === 'manual').length,
            fileCount: siteDocs.filter((d) => d.source_type === 'file').length,
            crawlCount: siteDocs.filter((d) => d.source_type === 'crawl').length,
            documents: siteDocs.map((d) => ({
              id: d.id,
              title: d.title,
              sourceType: d.source_type,
              sourceRef: d.source_ref,
              chunkCount: d.chunk_count,
              createdAt: d.created_at,
            })),
          },
          security: {
            totalInspected: siteEvents.length,
            allowedCount,
            flaggedCount,
            blockedCount,
            threats,
          },
          conversationCount: convCountMap.get(site.id) ?? 0,
        };
      });

      const websiteMap = new Map(websites.map((w) => [w.id, w]));
      const recentThreats = events
        .filter((e) => e.decision === 'flag' || e.decision === 'block')
        .slice(0, 40)
        .map((e) => {
          const site = websiteMap.get(e.website_id);
          const owner = site ? ownerMap.get(site.owner_id) : undefined;
          return serializeEvent(e, site?.name, owner?.email);
        });

      res.json({
        totals: {
          totalClients: owners.length,
          totalWebsites: websites.length,
          totalKnowledgeDocuments: docs.length,
          totalThreats: events.filter((e) => e.decision === 'flag' || e.decision === 'block').length,
        },
        clients,
        recentThreats,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load admin overview.' });
    }
  });

  router.post('/websites/:websiteId/send-embed-email', requireAdminMiddleware, async (req, res) => {
    try {
      const website = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [req.params.websiteId]);
      if (!website) {
        res.status(404).json({ error: 'Website not found.' });
        return;
      }

      const owner = await db.get<OwnerRecord>('SELECT * FROM owners WHERE id = ?', [website.owner_id]);
      const recipientEmail = String(req.body?.recipientEmail ?? owner?.email ?? '').trim();
      if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
        res.status(400).json({ error: 'A valid client email address is required.' });
        return;
      }

      const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
      const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() ?? '';
      if (!resendApiKey || !fromEmail) {
        res.status(503).json({
          error:
            'Real email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL (or deploy the Supabase send-embed-email Edge Function).',
        });
        return;
      }

      const productionOrigin = (
        process.env.APP_URL?.trim() ||
        String(req.body?.origin ?? '')
      ).replace(/\/$/, '');

      const embedSnippet =
        String(req.body?.embedSnippet ?? '').trim() ||
        `<script\n  src="${productionOrigin}/widget.js"\n  data-widget-id="${website.widget_id}"\n  async\n></script>`;

      const subject =
        String(req.body?.subject ?? '').trim() || `Your SecureBot Chatbot Integration Code for ${website.name}`;
      const messageText = String(req.body?.message ?? '').trim();
      if (!messageText || messageText.length < 5) {
        res.status(400).json({ error: 'Email message is required.' });
        return;
      }

      const escapeHtml = (s: string) =>
        s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const htmlBody = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#0f172a;padding:24px 28px;color:#ffffff;">
          <strong style="font-size:18px;">SecureBot</strong>
          <span style="display:block;font-size:12px;color:#94a3b8;margin-top:4px;">Website Chatbot Integration</span>
        </td></tr>
        <tr><td style="padding:28px;">
          <p style="margin:0 0 14px;font-size:15px;">Hello ${escapeHtml(owner?.name ?? 'Client')},</p>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(messageText).replace(/\n/g, '<br />')}</p>
          <pre style="margin:0 0 16px;padding:16px;background:#0f172a;color:#6ee7b7;border-radius:10px;font-family:ui-monospace,monospace;font-size:12px;white-space:pre-wrap;word-break:break-all;"><code>${escapeHtml(embedSnippet)}</code></pre>
          <p style="margin:0;font-size:13px;color:#475569;">Paste the script above right before the closing &lt;/body&gt; tag on ${escapeHtml(website.url)}.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipientEmail],
          subject,
          html: htmlBody,
          text: `${messageText}\n\n${embedSnippet}`,
        }),
      });

      const resendData = (await resendRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!resendRes.ok) {
        res.status(resendRes.status).json({
          error: typeof resendData.message === 'string' ? resendData.message : 'Resend rejected the email request.',
        });
        return;
      }

      const now = new Date().toISOString();
      const id = generateId('mail');

      await db.run(
        `INSERT INTO email_outbox (id, website_id, recipient_email, subject, body, embed_snippet, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, website.id, recipientEmail, subject, messageText, embedSnippet, 'accepted', now],
      );

      res.json({
        sent: true,
        provider: 'resend',
        providerId: resendData.id ?? id,
        recipientEmail,
        subject,
        embedSnippet,
        sentAt: now,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send embed email.' });
    }
  });

  // Delete a registered client website (and remove owner if no other websites remain & not demo)
  router.delete('/websites/:websiteId', requireAdminMiddleware, async (req, res) => {
    try {
      const websiteId = String(req.params.websiteId ?? '').trim();
      const website = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [websiteId]);
      if (!website) {
        res.status(404).json({ error: 'Client website not found.' });
        return;
      }

      await db.run('DELETE FROM websites WHERE id = ?', [websiteId]);

      const remaining = await db.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM websites WHERE owner_id = ?',
        [website.owner_id],
      );
      if (Number(remaining?.count ?? 0) === 0) {
        const owner = await db.get<OwnerRecord>('SELECT * FROM owners WHERE id = ?', [website.owner_id]);
        if (owner && owner.email.toLowerCase() !== 'demo@securebot.dev') {
          await db.run('DELETE FROM owners WHERE id = ?', [owner.id]);
        }
      }

      res.json({ deleted: true, websiteId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to remove client.' });
    }
  });

  return router;
}

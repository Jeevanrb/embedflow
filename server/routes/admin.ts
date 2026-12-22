import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { generateId, signSessionToken, verifySessionToken } from '../crypto';
import type { DatabaseClient } from '../db';
import { EmailDeliveryError, escapeHtml, sendEmail } from '../email/mailer';
import { createRateLimiter } from '../middleware/rateLimit';
import type {
  ChatbotConfigRecord,
  KnowledgeDocumentRecord,
  OwnerRecord,
  SecurityEventRecord,
  WebsiteRecord,
} from '../types';

function cleanEnvCredential(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim()
    .normalize('NFC');
}

function getAdminCredentials(): { email: string; password: string } | null {
  const email = cleanEnvCredential(process.env.ADMIN_EMAIL).toLowerCase();
  const password = cleanEnvCredential(process.env.ADMIN_PASSWORD);
  if (email && password) {
    return { email, password };
  }
  return null;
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
    const email = String(req.body?.email ?? '').trim().toLowerCase().normalize('NFC');
    const password = String(req.body?.password ?? '').trim().normalize('NFC');
    const expected = getAdminCredentials();
    if (!expected) {
      res.status(503).json({ error: 'Admin authentication is not configured on this server.' });
      return;
    }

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
      // Fetch all core admin data in a single round-trip on Postgres (avoids multi-connection SSL storms)
      let owners: OwnerRecord[] = [];
      let websites: WebsiteRecord[] = [];
      let configs: ChatbotConfigRecord[] = [];
      let docs: KnowledgeDocumentRecord[] = [];
      let events: SecurityEventRecord[] = [];
      let convCounts: { website_id: string; count: number }[] = [];
      let outboxRows: { id: string; website_id: string; recipient_email: string; subject: string; status: string; created_at: string }[] = [];

      if (db.dialect === 'postgres') {
        const bundle = await db.get<{
          owners: OwnerRecord[];
          websites: WebsiteRecord[];
          configs: ChatbotConfigRecord[];
          docs: KnowledgeDocumentRecord[];
          events: SecurityEventRecord[];
          conv_counts: { website_id: string; count: number }[];
          outbox: { id: string; website_id: string; recipient_email: string; subject: string; status: string; created_at: string }[];
          sb_users?: {
            id: string;
            full_name: string | null;
            email: string | null;
            contact_details: string | null;
            email_confirmed_at: string | null;
            created_at: string | null;
          }[];
        }>(
          `SELECT
            COALESCE((SELECT json_agg(t) FROM (SELECT * FROM owners ORDER BY created_at DESC) t), '[]'::json) AS owners,
            COALESCE((SELECT json_agg(t) FROM (SELECT * FROM websites ORDER BY created_at DESC) t), '[]'::json) AS websites,
            COALESCE((SELECT json_agg(t) FROM (
              SELECT website_id, bot_name, welcome_message, brand_color, avatar_id,
                     NULL::text AS custom_avatar_url,
                     fallback_reply, ai_provider, model, temperature,
                     security_strictness, flag_threshold, block_threshold,
                     system_instructions, updated_at
              FROM chatbot_configs
            ) t), '[]'::json) AS configs,
            COALESCE((SELECT json_agg(t) FROM (SELECT id, website_id, title, source_type, source_ref, chunk_count, char_count, created_at FROM knowledge_documents ORDER BY created_at DESC) t), '[]'::json) AS docs,
            COALESCE((SELECT json_agg(t) FROM (SELECT * FROM security_events ORDER BY created_at DESC LIMIT 200) t), '[]'::json) AS events,
            COALESCE((SELECT json_agg(t) FROM (SELECT website_id, COUNT(*)::int AS count FROM conversations GROUP BY website_id) t), '[]'::json) AS conv_counts,
            COALESCE((SELECT json_agg(t) FROM (SELECT id, website_id, recipient_email, subject, status, created_at FROM email_outbox ORDER BY created_at DESC LIMIT 100) t), '[]'::json) AS outbox`,
        );
        owners = bundle?.owners ?? [];
        websites = bundle?.websites ?? [];
        configs = bundle?.configs ?? [];
        docs = bundle?.docs ?? [];
        events = bundle?.events ?? [];
        convCounts = bundle?.conv_counts ?? [];
        outboxRows = bundle?.outbox ?? [];
      } else {
        owners = await db.query<OwnerRecord>('SELECT * FROM owners ORDER BY created_at DESC');
        websites = await db.query<WebsiteRecord>('SELECT * FROM websites ORDER BY created_at DESC');
        configs = await db.query<ChatbotConfigRecord>('SELECT * FROM chatbot_configs');
        docs = await db.query<KnowledgeDocumentRecord>(
          'SELECT id, website_id, title, source_type, source_ref, chunk_count, char_count, created_at FROM knowledge_documents ORDER BY created_at DESC',
        );
        events = await db.query<SecurityEventRecord>('SELECT * FROM security_events ORDER BY created_at DESC LIMIT 200');
        convCounts = await db.query<{ website_id: string; count: number }>(
          'SELECT website_id, COUNT(*) as count FROM conversations GROUP BY website_id',
        );
        outboxRows = await db.query<{ id: string; website_id: string; recipient_email: string; subject: string; status: string; created_at: string }>(
          'SELECT id, website_id, recipient_email, subject, status, created_at FROM email_outbox ORDER BY created_at DESC LIMIT 100',
        );
      }

      // Also pull unlinked Supabase Auth signups (auth.users first for phone/OTP status, fallback to profiles)
      let sbPendingUsers: {
        id: string;
        full_name: string | null;
        email: string | null;
        contact_details: string | null;
        email_confirmed_at: string | null;
        created_at: string | null;
      }[] = [];
      if (db.dialect === 'postgres') {
        try {
          sbPendingUsers = await db.query<{
            id: string;
            full_name: string | null;
            email: string | null;
            contact_details: string | null;
            email_confirmed_at: string | null;
            created_at: string | null;
          }>(
            `SELECT
               id::text AS id,
               email,
               raw_user_meta_data->>'full_name' AS full_name,
               raw_user_meta_data->>'contact_details' AS contact_details,
               email_confirmed_at::text AS email_confirmed_at,
               created_at::text AS created_at
             FROM auth.users
             ORDER BY created_at DESC
             LIMIT 100`,
          );
        } catch {
          try {
            const profs = await db.query<{ id: string; full_name: string | null; email: string | null; created_at: string | null }>(
              'SELECT id::text AS id, full_name, email, created_at::text AS created_at FROM profiles ORDER BY created_at DESC LIMIT 100',
            );
            sbPendingUsers = profs.map((p) => ({
              ...p,
              contact_details: null,
              email_confirmed_at: null,
            }));
          } catch {
            sbPendingUsers = [];
          }
        }
      }

      const ownerMap = new Map(owners.map((o) => [o.id, o]));
      const ownerEmails = new Set(owners.map((o) => o.email.toLowerCase()));
      const sbProfiles = sbPendingUsers.filter((p) => p.email && !ownerEmails.has(p.email.toLowerCase()));
      const websitesByOwner = new Set(websites.map((w) => w.owner_id));
      const configMap = new Map(configs.map((c) => [c.website_id, c]));
      const convCountMap = new Map(convCounts.map((c) => [c.website_id, Number(c.count)]));
      const lastEmailByWebsite = new Map<string, { recipientEmail: string; status: string; createdAt: string }>();
      for (const row of outboxRows) {
        if (!lastEmailByWebsite.has(row.website_id)) {
          lastEmailByWebsite.set(row.website_id, {
            recipientEmail: row.recipient_email,
            status: row.status,
            createdAt: row.created_at,
          });
        }
      }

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
            serviceStatus: site.service_status === 'paused' ? 'paused' : 'active',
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
          lastEmail: lastEmailByWebsite.get(site.id) ?? null,
        };
      });

      // Include registered owners (and Supabase profiles) who haven't connected a website yet
      const registeredAccounts = [
        ...owners
          .filter((o) => !websitesByOwner.has(o.id))
          .map((o) => ({
            id: o.id,
            name: o.name,
            email: o.email,
            contactDetails: o.contact_details ?? null,
            status: 'no_website' as const,
            createdAt: o.created_at,
            source: 'owner' as const,
          })),
        ...sbProfiles.map((p) => ({
            id: p.id,
            name: p.full_name || p.email!.split('@')[0],
            email: p.email!,
            contactDetails: p.contact_details ?? null,
            status: (p.email_confirmed_at ? 'no_website' : 'awaiting_verification') as 'no_website' | 'awaiting_verification',
            createdAt: p.created_at ?? new Date().toISOString(),
            source: 'supabase_profile' as const,
          })),
      ];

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
          totalClients: owners.length + sbProfiles.length,
          totalWebsites: websites.length,
          totalKnowledgeDocuments: docs.length,
          totalThreats: events.filter((e) => e.decision === 'flag' || e.decision === 'block').length,
        },
        clients,
        registeredAccounts,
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

      const productionOrigin = (
        process.env.APP_URL?.trim() ||
        process.env.VITE_PRODUCTION_APP_URL?.trim() ||
        process.env.URL?.trim() ||
        String(req.body?.origin ?? '')
      ).replace(/\/$/, '');

      const embedSnippet =
        String(req.body?.embedSnippet ?? '').trim() ||
        `<script\n  src="${productionOrigin}/widget.js"\n  data-widget-id="${website.widget_id}"\n  async\n></script>`;

      const subject =
        String(req.body?.subject ?? '').trim() || `Your EmbedFlow Chatbot Integration Code for ${website.name}`;
      const messageText = String(req.body?.message ?? '').trim();
      if (!messageText || messageText.length < 5) {
        res.status(400).json({ error: 'Email message is required.' });
        return;
      }

      const cleanedMessage = messageText
        .replace(new RegExp(`^hello\\s+[^,\\n]+,?\\s*`, 'i'), '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/best regards,[\s\S]*$/i, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim() || `Your chatbot for ${website.name} (${website.url}) is ready for integration.`;

      const htmlBody = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#0f172a;padding:24px 28px;color:#ffffff;">
          <strong style="font-size:18px;">EmbedFlow</strong>
          <span style="display:block;font-size:12px;color:#94a3b8;margin-top:4px;">Website Chatbot Integration</span>
        </td></tr>
        <tr><td style="padding:28px;">
          <p style="margin:0 0 14px;font-size:15px;">Hello ${escapeHtml(owner?.name ?? 'Client')},</p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(cleanedMessage).replace(/\n/g, '<br />')}</p>
          <pre style="margin:0 0 18px;padding:16px;background:#0f172a;color:#6ee7b7;border-radius:10px;font-family:ui-monospace,monospace;font-size:12px;white-space:pre-wrap;word-break:break-all;"><code>${escapeHtml(embedSnippet)}</code></pre>
          <p style="margin:0 0 18px;font-size:13px;color:#475569;">Paste the script above right before the closing &lt;/body&gt; tag on ${escapeHtml(website.url)}.</p>
          <p style="margin:0;font-size:13px;color:#334155;">Best regards,<br />EmbedFlow Team</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

      const mailResult = await sendEmail({
        to: recipientEmail,
        subject,
        html: htmlBody,
        text: `Hello ${owner?.name ?? 'Client'},\n\n${cleanedMessage}\n\n${embedSnippet}\n\nPaste the script above right before the closing </body> tag on ${website.url}.\n\nBest regards,\nEmbedFlow Team`,
      });

      const now = new Date().toISOString();
      const id = generateId('mail');

      await db.run(
        `INSERT INTO email_outbox (id, website_id, recipient_email, subject, body, embed_snippet, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, website.id, recipientEmail, subject, messageText, embedSnippet, 'accepted', now],
      );

      res.json({
        sent: true,
        provider: mailResult.provider,
        providerId: mailResult.providerId ?? id,
        recipientEmail,
        subject,
        embedSnippet,
        sentAt: now,
      });
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send embed email.' });
    }
  });

  // Pause or resume chatbot service for a client website
  router.patch('/websites/:websiteId/service', requireAdminMiddleware, async (req, res) => {
    try {
      const websiteId = String(req.params.websiteId ?? '').trim();
      const requested = String(req.body?.serviceStatus ?? '').trim().toLowerCase();
      if (requested !== 'active' && requested !== 'paused') {
        res.status(400).json({ error: 'serviceStatus must be "active" or "paused".' });
        return;
      }
      const website = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE id = ?', [websiteId]);
      if (!website) {
        res.status(404).json({ error: 'Client website not found.' });
        return;
      }
      const now = new Date().toISOString();
      await db.run('UPDATE websites SET service_status = ?, updated_at = ? WHERE id = ?', [requested, now, websiteId]);
      res.json({ ok: true, websiteId, serviceStatus: requested });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update client service status.' });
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

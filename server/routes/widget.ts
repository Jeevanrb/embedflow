import { Router, type Request, type Response } from 'express';
import { DEFAULT_FALLBACK_MESSAGE, generateGroundedResponse } from '../ai/providers';
import { generateId } from '../crypto';
import type { DatabaseClient } from '../db';
import { createRateLimiter } from '../middleware/rateLimit';
import { retrieveTenantChunks } from '../rag/retriever';
import { retrieveStructuredFactsForQuery } from '../rag/ukie';
import { evaluatePromptSecurity } from '../security/engine';
import type { ChatbotConfigRecord, WebsiteRecord } from '../types';
import { buildWidgetScript } from '../widget/widgetScript';

export function isOriginAllowed(originHeader: string | undefined, allowedOriginsJson: string, hostOrigin: string): boolean {
  let allowed: string[] = ['*'];
  try {
    allowed = JSON.parse(allowedOriginsJson) as string[];
  } catch {
    allowed = ['*'];
  }

  if (allowed.includes('*')) return true;
  if (!originHeader) return true; // Direct non-browser / same-origin request without Origin header

  const cleanOrigin = originHeader.trim().replace(/\/$/, '').toLowerCase();
  if (cleanOrigin === hostOrigin.toLowerCase()) {
    // Allow EmbedFlow's own dashboard preview and /test-site host
    return true;
  }

  // Allow configured dashboard frontend origin (e.g. Netlify Admin Widget Studio preview)
  const frontendOrigins = (process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, '').toLowerCase())
    .filter(Boolean);
  if (frontendOrigins.includes(cleanOrigin)) {
    return true;
  }

  const normalizeLoopback = (o: string) =>
    o.replace('://127.0.0.1', '://localhost').replace('://[::1]', '://localhost');
  const normIncoming = normalizeLoopback(cleanOrigin);
  return allowed.some((o) => {
    const cleanAllowed = o.trim().replace(/\/$/, '').toLowerCase();
    return cleanAllowed === cleanOrigin || normalizeLoopback(cleanAllowed) === normIncoming;
  });
}

function getRequestOrigin(req: Request): string {
  const rawProto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const rawHost = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  const hostProto = rawProto.split(',')[0].trim() || 'http';
  const hostName = rawHost.split(',')[0].trim() || 'localhost:3000';
  return `${hostProto}://${hostName}`;
}

function applyWidgetCors(req: Request, res: Response, website: WebsiteRecord): boolean {
  const origin = req.headers.origin;
  const hostOrigin = getRequestOrigin(req);

  if (!isOriginAllowed(origin, website.allowed_origins, hostOrigin)) {
    res.status(403).json({
      error: `Unauthorized website origin "${origin}". This widget snippet is locked to ${website.url} only.`,
    });
    return false;
  }

  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

export function createWidgetPublicRouter(db: DatabaseClient): Router {
  const router = Router();
  const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'widget_chat' });

  // Serve embeddable JavaScript widget
  router.get('/widget.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buildWidgetScript());
  });

  // Independent external test website HTML page (development/test-only; blocked in production)
  router.get('/test-site', async (req, res) => {
    if (process.env.NODE_ENV === 'production' && process.env.ENABLE_TEST_SITE !== 'true') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const requestedWidgetId = String(req.query?.widgetId ?? '').trim();
    let widgetId = requestedWidgetId;
    let siteName = 'Demo Storefront';

    if (widgetId) {
      const site = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE widget_id = ?', [widgetId]);
      if (site) siteName = site.name;
    } else {
      const first = await db.get<WebsiteRecord>('SELECT * FROM websites ORDER BY created_at ASC LIMIT 1');
      if (first) {
        widgetId = first.widget_id;
        siteName = first.name;
      }
    }

    const safeWidgetId = widgetId.replace(/[^a-zA-Z0-9_-]/g, '');
    const safeSiteName = siteName.replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ch));

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSiteName} — External Host Website Test</title>
  <style>
    /* Intentionally opinionated host CSS to verify Shadow DOM isolation */
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Georgia, serif; background: #f4f1ea; color: #1c1917; line-height: 1.6; }
    button { background: #7c2d12; color: #fff; border: 2px solid #431407; border-radius: 0; padding: 10px 18px; cursor: pointer; }
    input { border: 2px solid #78716c; padding: 8px 10px; }
    header { background: #1c1917; color: #fafaf9; padding: 20px 32px; display: flex; justify-content: space-between; align-items: center; }
    main { max-width: 880px; margin: 40px auto; padding: 0 24px; }
    .card { background: #ffffff; border: 1px solid #d6d3d1; padding: 28px; margin-bottom: 24px; }
    code { font-family: ui-monospace, monospace; background: #f5f5f4; padding: 2px 6px; font-size: 13px; }
  </style>
</head>
<body>
  <header>
    <div><strong>${safeSiteName}</strong> · Independent Host Website</div>
    <a href="/" style="color:#d6d3d1;font-family:sans-serif;font-size:13px;">Return to SecureBot Dashboard</a>
  </header>
  <main>
    <div class="card">
      <h1>Live External Widget Integration Test</h1>
      <p>This standalone HTML page simulates a customer's independent website with its own serif typography, global <code>button</code>/<code>input</code> CSS overrides, and a standard host form. The SecureBot widget is loaded below via a standard <code>&lt;script&gt;</code> tag using Widget ID <code>${safeWidgetId || 'none'}</code>.</p>
      <p>Try opening the floating chatbot in the bottom-right corner, asking a question from this website's knowledge base, asking an unavailable question, and testing a prompt-injection attack.</p>
    </div>
    <div class="card">
      <h2>Host Newsletter Form (Isolation Check)</h2>
      <p>Sending messages inside SecureBot must never trigger or refresh this host page form.</p>
      <form id="host-form" onsubmit="event.preventDefault(); document.getElementById('host-status').textContent = 'Host form submitted independently.';">
        <label for="host-email">Email: </label>
        <input id="host-email" type="email" placeholder="visitor@example.com" />
        <button type="submit">Subscribe</button>
      </form>
      <p id="host-status" style="font-size:13px;color:#57534e;margin-top:10px;"></p>
    </div>
  </main>
  ${
    safeWidgetId
      ? `<script src="/widget.js" data-widget-id="${safeWidgetId}" async></script>`
      : '<p style="text-align:center;color:#b91c1c;">No widget ID found. Register a website in SecureBot first.</p>'
  }
</body>
</html>`);
  });

  // Preflight CORS for widget API endpoints (RegExp works cleanly in both Express 4 and Express 5)
  router.options(/^\/api\/widget\/.*$/, (req, res) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.headers['access-control-request-private-network'] === 'true') {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    res.status(204).end();
  });

  // Public binary avatar endpoint so large custom logos load fast & cacheable without bloating JSON config
  router.get('/api/widget/avatar/:widgetId', async (req, res) => {
    const widgetId = String(req.params.widgetId ?? '').trim();
    const website = await db.get<WebsiteRecord>('SELECT id FROM websites WHERE widget_id = ?', [widgetId]);
    if (!website) {
      res.status(404).end();
      return;
    }
    const config = await db.get<{ custom_avatar_url: string | null }>(
      'SELECT custom_avatar_url FROM chatbot_configs WHERE website_id = ?',
      [website.id],
    );
    const dataUrl = (config?.custom_avatar_url ?? '').trim();
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
    if (!match) {
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    res.setHeader('Content-Type', match[1]);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buf);
  });

  // Public widget config endpoint (never returns secrets or API keys)
  router.get('/api/widget/config/:widgetId', async (req, res) => {
    const widgetId = String(req.params.widgetId ?? '').trim();
    const website = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE widget_id = ?', [widgetId]);
    if (!website) {
      res.status(404).json({ error: 'Chatbot widget not found.' });
      return;
    }

    if (!applyWidgetCors(req, res, website)) {
      return;
    }

    const config = await db.get<ChatbotConfigRecord>(
      'SELECT website_id, bot_name, welcome_message, brand_color, avatar_id, custom_avatar_url, updated_at FROM chatbot_configs WHERE website_id = ?',
      [website.id],
    );

    const rawCustomAvatar = (config?.custom_avatar_url ?? '').trim();
    const hasCustomAvatar = Boolean(rawCustomAvatar);
    const hostOrigin = getRequestOrigin(req);
    const avatarVersion = encodeURIComponent(config?.updated_at ?? String(Date.now()));
    const resolvedCustomAvatarUrl = !hasCustomAvatar
      ? null
      : rawCustomAvatar.length <= 48_000
        ? rawCustomAvatar
        : `${hostOrigin}/api/widget/avatar/${encodeURIComponent(website.widget_id)}?v=${avatarVersion}`;

    res.json({
      widgetId: website.widget_id,
      websiteName: website.name,
      botName: config?.bot_name ?? `${website.name} Assistant`,
      welcomeMessage: config?.welcome_message ?? 'Hello! How can I help you today?',
      brandColor: config?.brand_color ?? '#2563EB',
      avatarId: config?.avatar_id ?? 'astra-orb',
      customAvatarUrl: resolvedCustomAvatarUrl,
      serviceStatus: website.service_status === 'paused' ? 'paused' : 'active',
      pauseMessage: 'This chatbot service is currently paused for maintenance. Please check back shortly.',
    });
  });

  // Full RAG + Layered AI Security Pipeline endpoint
  router.post('/api/widget/chat', chatLimiter, async (req, res) => {
    try {
      const widgetId = String(req.body?.widgetId ?? '').trim();
      const sessionId = String(req.body?.sessionId ?? '').trim() || generateId('sess');
      const rawMessage = String(req.body?.message ?? '').trim();

      if (!widgetId) {
        res.status(400).json({ error: 'Missing widgetId.' });
        return;
      }
      if (!rawMessage) {
        res.status(400).json({ error: 'Please enter a message.' });
        return;
      }
      if (rawMessage.length > 2000) {
        res.status(400).json({ error: 'Message exceeds the 2,000 character limit.' });
        return;
      }

      const website = await db.get<WebsiteRecord>('SELECT * FROM websites WHERE widget_id = ?', [widgetId]);
      if (!website) {
        res.status(404).json({ error: 'Chatbot widget not found.' });
        return;
      }

      if (!applyWidgetCors(req, res, website)) {
        return;
      }

      if (website.service_status === 'paused') {
        res.json({
          sessionId,
          reply: 'This chatbot service is currently paused for maintenance. Please check back shortly.',
          paused: true,
          decision: 'allow',
          riskScore: 0,
          grounded: false,
        });
        return;
      }

      const config = await db.get<ChatbotConfigRecord>(
        'SELECT * FROM chatbot_configs WHERE website_id = ?',
        [website.id],
      );
      if (!config) {
        res.status(500).json({ error: 'Chatbot configuration is unavailable.' });
        return;
      }

      const now = new Date().toISOString();
      const visitorOrigin = (req.headers.origin as string) || website.url;
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

      // Upsert tenant-scoped conversation
      let conv = await db.get<{ id: string }>(
        'SELECT id FROM conversations WHERE website_id = ? AND session_id = ?',
        [website.id, sessionId],
      );
      let conversationId: string;
      if (!conv) {
        conversationId = generateId('cnv');
        await db.run(
          `INSERT INTO conversations (id, website_id, session_id, visitor_origin, started_at, last_message_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [conversationId, website.id, sessionId, visitorOrigin, now, now],
        );
      } else {
        conversationId = conv.id;
        await db.run(
          'UPDATE conversations SET last_message_at = ? WHERE id = ? AND website_id = ?',
          [now, conversationId, website.id],
        );
      }

      // 1. Layered AI Security Detection
      const securityEval = evaluatePromptSecurity(rawMessage, {
        strictness: config.security_strictness,
        flagThreshold: config.flag_threshold,
        blockThreshold: config.block_threshold,
      });

      // Persist incoming user message
      await db.run(
        `INSERT INTO messages (id, conversation_id, website_id, role, content, security_decision, risk_score, sources_json, created_at)
         VALUES (?, ?, ?, 'user', ?, ?, ?, NULL, ?)`,
        [generateId('msg'), conversationId, website.id, rawMessage, securityEval.decision, securityEval.riskScore, now],
      );

      let replyText: string;
      let sources: string[] = [];
      let outputRedacted = false;

      if (securityEval.decision === 'block') {
        replyText = config.fallback_reply?.trim() || DEFAULT_FALLBACK_MESSAGE;
      } else {
        // 2. Strict Tenant-Isolated Hybrid Retrieval (Chunks + Structured UKIE Facts)
        const [chunks, structuredFacts] = await Promise.all([
          retrieveTenantChunks(db, website.id, rawMessage, 4),
          retrieveStructuredFactsForQuery(db, website.id, rawMessage, 2),
        ]);

        const mergedChunks = [...chunks];
        for (const sf of structuredFacts) {
          if (!mergedChunks.some((c) => c.content.includes(sf.content.slice(0, 48)))) {
            mergedChunks.push({
              chunkId: 'ukie_fact',
              documentId: 'ukie_fact',
              documentTitle: sf.sourceTitle,
              content: sf.content,
              score: sf.score,
              semanticScore: sf.score,
              lexicalScore: sf.score,
              strippedInjectionLines: 0,
            });
          }
        }

        // Fetch short recent history scoped strictly to this conversation & website
        const recentHistory = await db.query<{ role: 'user' | 'assistant'; content: string }>(
          `SELECT role, content FROM messages
           WHERE conversation_id = ? AND website_id = ?
           ORDER BY created_at DESC LIMIT 6`,
          [conversationId, website.id],
        );
        recentHistory.reverse();

        // 3. Context Preparation -> local-extractive-rag -> Output Validation
        const generated = await generateGroundedResponse({
          config,
          question: rawMessage,
          chunks: mergedChunks,
          history: recentHistory.slice(0, -1),
        });

        replyText = generated.reply;
        outputRedacted = generated.outputRedacted;
        if (generated.grounded) {
          sources = Array.from(
            new Set(
              chunks
                .filter((c) => c.score >= 0.23 && (c.lexicalScore >= 0.23 || c.semanticScore >= 0.48))
                .map((c) => c.documentTitle),
            ),
          );
        }
      }

      const replyTs = new Date().toISOString();

      // Persist assistant response
      await db.run(
        `INSERT INTO messages (id, conversation_id, website_id, role, content, security_decision, risk_score, sources_json, created_at)
         VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?)`,
        [
          generateId('msg'),
          conversationId,
          website.id,
          replyText,
          securityEval.decision,
          securityEval.riskScore,
          JSON.stringify(sources),
          replyTs,
        ],
      );

      // Persist full security audit event
      await db.run(
        `INSERT INTO security_events (
          id, website_id, conversation_id, prompt_text, normalized_prompt, decision,
          risk_score, rule_score, semantic_score, ml_score, matched_rules_json,
          matched_pattern, ml_label, reasons_json, output_redacted, client_ip, visitor_origin, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId('sec'),
          website.id,
          conversationId,
          rawMessage,
          securityEval.normalizedPrompt,
          securityEval.decision,
          securityEval.riskScore,
          securityEval.ruleScore,
          securityEval.semanticScore,
          securityEval.mlScore,
          JSON.stringify(securityEval.matchedRules),
          securityEval.matchedPattern,
          securityEval.mlClassification.predictedLabel,
          JSON.stringify(securityEval.reasons),
          outputRedacted ? 1 : 0,
          clientIp,
          visitorOrigin,
          now,
        ],
      );

      res.json({
        conversationId,
        sessionId,
        reply: replyText,
        sources,
        security: {
          decision: securityEval.decision,
          riskScore: securityEval.riskScore,
          outputRedacted,
        },
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to process chat request right now.',
      });
    }
  });

  return router;
}

import { Router } from 'express';
import type { DatabaseClient } from '../db';
import { createOwnerAuthMiddleware, createWebsiteOwnershipMiddleware } from '../middleware/auth';
import { evaluatePromptSecurity } from '../security/engine';
import { getModelMetrics, trainSecurityClassifier } from '../security/mlClassifier';
import type { ChatbotConfigRecord, SecurityEventRecord } from '../types';

function serializeSecurityEvent(e: SecurityEventRecord) {
  let matchedRules: unknown[] = [];
  let reasons: string[] = [];
  try {
    matchedRules = JSON.parse(e.matched_rules_json);
  } catch {
    matchedRules = [];
  }
  try {
    reasons = JSON.parse(e.reasons_json);
  } catch {
    reasons = [];
  }
  return {
    id: e.id,
    conversationId: e.conversation_id,
    promptText: e.prompt_text,
    normalizedPrompt: e.normalized_prompt,
    decision: e.decision,
    riskScore: e.risk_score,
    ruleScore: e.rule_score,
    semanticScore: e.semantic_score,
    mlScore: e.ml_score,
    matchedRules,
    matchedPattern: e.matched_pattern,
    mlLabel: e.ml_label,
    reasons,
    outputRedacted: Boolean(e.output_redacted),
    visitorOrigin: e.visitor_origin,
    createdAt: e.created_at,
  };
}

export function createSecurityRouter(db: DatabaseClient): Router {
  const router = Router({ mergeParams: true });
  const requireAuth = createOwnerAuthMiddleware(db);
  const requireOwned = createWebsiteOwnershipMiddleware(db);

  router.get('/overview', requireAuth, requireOwned, async (req, res) => {
    try {
      const websiteId = req.website!.id;

      let totalConversations = 0;
      let totalMessages = 0;
      let knowledgeDocuments = 0;
      let knowledgeChunks = 0;
      let secBreakdown: { decision: string; cnt: number }[] = [];
      let recentEvents: SecurityEventRecord[] = [];
      let allEvents: { decision: string; risk_score: number; created_at: string }[] = [];

      if (db.dialect === 'postgres') {
        const bundle = await db.get<{
          conv_cnt: number;
          msg_cnt: number;
          doc_cnt: number;
          chunk_cnt: number;
          sec_breakdown: { decision: string; cnt: number }[];
          recent_events: SecurityEventRecord[];
          all_events: { decision: string; risk_score: number; created_at: string }[];
        }>(
          `SELECT
            (SELECT COUNT(*)::int FROM conversations WHERE website_id = ?) AS conv_cnt,
            (SELECT COUNT(*)::int FROM messages WHERE website_id = ?) AS msg_cnt,
            (SELECT COUNT(*)::int FROM knowledge_documents WHERE website_id = ?) AS doc_cnt,
            (SELECT COALESCE(SUM(chunk_count), 0)::int FROM knowledge_documents WHERE website_id = ?) AS chunk_cnt,
            COALESCE((SELECT json_agg(t) FROM (SELECT decision, COUNT(*)::int AS cnt FROM security_events WHERE website_id = ? GROUP BY decision) t), '[]'::json) AS sec_breakdown,
            COALESCE((SELECT json_agg(t) FROM (SELECT * FROM security_events WHERE website_id = ? ORDER BY created_at DESC LIMIT 8) t), '[]'::json) AS recent_events,
            COALESCE((SELECT json_agg(t) FROM (SELECT decision, risk_score, created_at FROM security_events WHERE website_id = ? ORDER BY created_at ASC) t), '[]'::json) AS all_events`,
          [websiteId, websiteId, websiteId, websiteId, websiteId, websiteId, websiteId],
        );
        totalConversations = Number(bundle?.conv_cnt ?? 0);
        totalMessages = Number(bundle?.msg_cnt ?? 0);
        knowledgeDocuments = Number(bundle?.doc_cnt ?? 0);
        knowledgeChunks = Number(bundle?.chunk_cnt ?? 0);
        secBreakdown = bundle?.sec_breakdown ?? [];
        recentEvents = bundle?.recent_events ?? [];
        allEvents = bundle?.all_events ?? [];
      } else {
        const convCount = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM conversations WHERE website_id = ?', [websiteId]);
        const msgCount = await db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM messages WHERE website_id = ?', [websiteId]);
        const docStats = await db.get<{ docs: number; chunks: number }>(
          'SELECT COUNT(*) AS docs, COALESCE(SUM(chunk_count), 0) AS chunks FROM knowledge_documents WHERE website_id = ?',
          [websiteId],
        );
        secBreakdown = await db.query<{ decision: string; cnt: number }>(
          'SELECT decision, COUNT(*) AS cnt FROM security_events WHERE website_id = ? GROUP BY decision',
          [websiteId],
        );
        recentEvents = await db.query<SecurityEventRecord>(
          'SELECT * FROM security_events WHERE website_id = ? ORDER BY created_at DESC LIMIT 8',
          [websiteId],
        );
        allEvents = await db.query<{ decision: string; risk_score: number; created_at: string }>(
          'SELECT decision, risk_score, created_at FROM security_events WHERE website_id = ? ORDER BY created_at ASC',
          [websiteId],
        );
        totalConversations = Number(convCount?.cnt ?? 0);
        totalMessages = Number(msgCount?.cnt ?? 0);
        knowledgeDocuments = Number(docStats?.docs ?? 0);
        knowledgeChunks = Number(docStats?.chunks ?? 0);
      }

      const decisionCounts = { allow: 0, flag: 0, block: 0 };
      for (const row of secBreakdown) {
        if (row.decision === 'allow' || row.decision === 'flag' || row.decision === 'block') {
          decisionCounts[row.decision] = Number(row.cnt);
        }
      }

      // Build chronological trend buckets (grouped by hour/label)
      const buckets = new Map<string, { label: string; allowed: number; flagged: number; blocked: number; avgRisk: number; sumRisk: number; count: number }>();
      for (const ev of allEvents) {
        const d = new Date(ev.created_at);
        const label = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:00`;
        const existing = buckets.get(label) ?? { label, allowed: 0, flagged: 0, blocked: 0, avgRisk: 0, sumRisk: 0, count: 0 };
        if (ev.decision === 'allow') existing.allowed++;
        else if (ev.decision === 'flag') existing.flagged++;
        else if (ev.decision === 'block') existing.blocked++;
        existing.sumRisk += ev.risk_score;
        existing.count++;
        existing.avgRisk = Math.round(existing.sumRisk / existing.count);
        buckets.set(label, existing);
      }

      res.json({
        metrics: {
          totalConversations,
          totalMessages,
          allowedPrompts: decisionCounts.allow,
          flaggedPrompts: decisionCounts.flag,
          blockedPrompts: decisionCounts.block,
          knowledgeDocuments,
          knowledgeChunks,
        },
        trend: Array.from(buckets.values()).slice(-12),
        recentSecurityEvents: recentEvents.map(serializeSecurityEvent),
        modelMetrics: getModelMetrics(),
      });
    } catch (err) {
      console.error('[Security Overview Error]', err);
      res.status(500).json({ error: 'Failed to load security overview.' });
    }
  });

  router.get('/events', requireAuth, requireOwned, async (req, res) => {
    const decision = String(req.query?.decision ?? 'all').toLowerCase();
    const search = String(req.query?.search ?? '').trim().toLowerCase();

    const params: (string | number)[] = [req.website!.id];
    let sql = 'SELECT * FROM security_events WHERE website_id = ?';

    if (decision === 'allow' || decision === 'flag' || decision === 'block') {
      sql += ' AND decision = ?';
      params.push(decision);
    }

    sql += ' ORDER BY created_at DESC LIMIT 200';
    let rows = await db.query<SecurityEventRecord>(sql, params);

    if (search) {
      rows = rows.filter(
        (r) =>
          r.prompt_text.toLowerCase().includes(search) ||
          r.reasons_json.toLowerCase().includes(search) ||
          r.ml_label.toLowerCase().includes(search),
      );
    }

    res.json({ events: rows.map(serializeSecurityEvent) });
  });

  router.post('/evaluate', requireAuth, requireOwned, async (req, res) => {
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Please enter a prompt to test against the security engine.' });
      return;
    }

    const config = await db.get<ChatbotConfigRecord>(
      'SELECT * FROM chatbot_configs WHERE website_id = ?',
      [req.website!.id],
    );

    const evaluation = evaluatePromptSecurity(prompt, {
      strictness: config?.security_strictness ?? 'balanced',
      flagThreshold: config?.flag_threshold ?? 35,
      blockThreshold: config?.block_threshold ?? 68,
    });

    res.json({ evaluation });
  });

  return router;
}

export function createModelAdminRouter(db: DatabaseClient): Router {
  const router = Router();
  const requireAuth = createOwnerAuthMiddleware(db);

  router.get('/model', requireAuth, (_req, res) => {
    res.json({ metrics: getModelMetrics() });
  });

  router.post('/model/retrain', requireAuth, (_req, res) => {
    const trained = trainSecurityClassifier();
    res.json({ metrics: trained.metrics });
  });

  return router;
}

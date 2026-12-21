import { Router } from 'express';
import type { DatabaseClient } from '../db';
import { createOwnerAuthMiddleware, createWebsiteOwnershipMiddleware } from '../middleware/auth';
import type { MessageRecord } from '../types';

export function createConversationsRouter(db: DatabaseClient): Router {
  const router = Router({ mergeParams: true });
  const requireAuth = createOwnerAuthMiddleware(db);
  const requireOwned = createWebsiteOwnershipMiddleware(db);

  router.get('/', requireAuth, requireOwned, async (req, res) => {
    try {
      let conversations: {
        id: string;
        session_id: string;
        visitor_origin: string;
        started_at: string;
        last_message_at: string;
        message_count: number;
        max_risk: number | null;
        blocked_count: number;
        flagged_count: number;
      }[] = [];
      let userMessages: { conversation_id: string; content: string }[] = [];

      const convSql = `SELECT
            c.id,
            c.session_id,
            c.visitor_origin,
            c.started_at,
            c.last_message_at,
            COUNT(m.id) AS message_count,
            MAX(m.risk_score) AS max_risk,
            SUM(CASE WHEN m.role = 'user' AND m.security_decision = 'block' THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN m.role = 'user' AND m.security_decision = 'flag' THEN 1 ELSE 0 END) AS flagged_count
           FROM conversations c
           LEFT JOIN messages m ON m.conversation_id = c.id AND m.website_id = c.website_id
           WHERE c.website_id = ?
           GROUP BY c.id
           ORDER BY c.last_message_at DESC
           LIMIT 100`;

      if (db.dialect === 'postgres') {
        const bundle = await db.get<{
          conversations: typeof conversations;
          user_messages: typeof userMessages;
        }>(
          `SELECT
            COALESCE((SELECT json_agg(t) FROM (${convSql}) t), '[]'::json) AS conversations,
            COALESCE((SELECT json_agg(m) FROM (
              SELECT conversation_id, content FROM messages
              WHERE website_id = ? AND role = 'user'
              ORDER BY created_at DESC LIMIT 500
            ) m), '[]'::json) AS user_messages`,
          [req.website!.id, req.website!.id],
        );
        conversations = bundle?.conversations ?? [];
        userMessages = bundle?.user_messages ?? [];
      } else {
        conversations = await db.query(convSql, [req.website!.id]);
        userMessages = await db.query<{ conversation_id: string; content: string }>(
          `SELECT conversation_id, content FROM messages
           WHERE website_id = ? AND role = 'user'
           ORDER BY created_at DESC LIMIT 500`,
          [req.website!.id],
        );
      }

      const previewByConv = new Map<string, string>();
      for (const msg of userMessages) {
        if (!previewByConv.has(msg.conversation_id)) {
          previewByConv.set(msg.conversation_id, msg.content.slice(0, 120));
        }
      }

      const enriched = conversations.map((conv) => ({
        id: conv.id,
        sessionId: conv.session_id,
        visitorOrigin: conv.visitor_origin,
        startedAt: conv.started_at,
        lastMessageAt: conv.last_message_at,
        messageCount: Number(conv.message_count ?? 0),
        maxRisk: Number(conv.max_risk ?? 0),
        blockedCount: Number(conv.blocked_count ?? 0),
        flaggedCount: Number(conv.flagged_count ?? 0),
        preview: previewByConv.get(conv.id) ?? '',
      }));

      res.json({ conversations: enriched });
    } catch (err) {
      console.error('[Conversations GET Error]', err);
      res.status(500).json({ error: 'Failed to load conversations.' });
    }
  });

  router.get('/:conversationId/messages', requireAuth, requireOwned, async (req, res) => {
    const conv = await db.get<{ id: string }>(
      'SELECT id FROM conversations WHERE id = ? AND website_id = ?',
      [req.params.conversationId, req.website!.id],
    );
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found for this website.' });
      return;
    }

    const messages = await db.query<MessageRecord>(
      `SELECT * FROM messages
       WHERE conversation_id = ? AND website_id = ?
       ORDER BY created_at ASC`,
      [req.params.conversationId, req.website!.id],
    );

    res.json({
      messages: messages.map((m) => {
        let sources: string[] = [];
        if (m.sources_json) {
          try {
            sources = JSON.parse(m.sources_json) as string[];
          } catch {
            sources = [];
          }
        }
        return {
          id: m.id,
          role: m.role,
          content: m.content,
          securityDecision: m.security_decision,
          riskScore: m.risk_score,
          sources,
          createdAt: m.created_at,
        };
      }),
    });
  });

  return router;
}

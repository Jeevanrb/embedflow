import { Router } from 'express';
import type { DatabaseClient } from '../db';
import { createOwnerAuthMiddleware, createWebsiteOwnershipMiddleware } from '../middleware/auth';
import { resolveThresholds } from '../security/engine';
import type { AIProvider, ChatbotConfigRecord, SecurityStrictness } from '../types';
import { normalizeAllowedOrigins } from './websites';

const VALID_PROVIDERS: Set<AIProvider> = new Set(['knowledge_only']);

const VALID_STRICTNESS: Set<SecurityStrictness> = new Set(['relaxed', 'balanced', 'strict']);

const VALID_AVATARS = new Set([
  'astra-orb',
  'nova-bot',
  'prism-core',
  'halo-guardian',
  'solar-spark',
  'echo-cube',
]);

function normalizeAvatarId(input: unknown): string {
  const raw = typeof input === 'string' ? input.trim() : '';
  return VALID_AVATARS.has(raw) ? raw : 'astra-orb';
}

function normalizeCustomAvatarUrl(input: unknown): string | null {
  if (input === null || input === '') return null;
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  // Supports up to a full 10 MB binary image base64-encoded (~13.33M chars + data URL header)
  if (trimmed.length > 14_500_000) {
    throw new Error('Uploaded logo image exceeds the 10 MB maximum limit.');
  }
  if (/^data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function isValidHexColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

export function createConfigRouter(db: DatabaseClient): Router {
  const router = Router({ mergeParams: true });
  const requireAuth = createOwnerAuthMiddleware(db);
  const requireOwned = createWebsiteOwnershipMiddleware(db);

  router.get('/', requireAuth, requireOwned, async (req, res) => {
    try {
      const config = await db.get<ChatbotConfigRecord>(
        'SELECT * FROM chatbot_configs WHERE website_id = ?',
        [req.website!.id],
      );
      if (!config) {
        res.status(404).json({ error: 'Chatbot configuration not found.' });
        return;
      }

      let allowedOrigins: string[] = ['*'];
      try {
        allowedOrigins = JSON.parse(req.website!.allowed_origins) as string[];
      } catch {
        allowedOrigins = ['*'];
      }

      res.json({
        config: {
          websiteId: config.website_id,
          botName: config.bot_name,
          welcomeMessage: config.welcome_message,
          brandColor: config.brand_color,
          avatarId: normalizeAvatarId(config.avatar_id),
          customAvatarUrl: config.custom_avatar_url ?? null,
          fallbackReply: config.fallback_reply ?? null,
          aiProvider: 'knowledge_only' as AIProvider,
          model: 'local-extractive-rag',
          hasApiKey: false,
          apiKeyHint: null,
          temperature: config.temperature,
          securityStrictness: config.security_strictness,
          flagThreshold: config.flag_threshold,
          blockThreshold: config.block_threshold,
          systemInstructions: config.system_instructions,
          allowedOrigins,
          updatedAt: config.updated_at,
        },
        managedGeminiAvailable: false,
      });
    } catch (err) {
      console.error('[Config GET Error]', err);
      res.status(500).json({ error: 'Failed to load chatbot configuration.' });
    }
  });

  router.put('/', requireAuth, requireOwned, async (req, res) => {
    try {
      const existing = await db.get<ChatbotConfigRecord>(
        'SELECT * FROM chatbot_configs WHERE website_id = ?',
        [req.website!.id],
      );
      if (!existing) {
        res.status(404).json({ error: 'Chatbot configuration not found.' });
        return;
      }

      const botName = String(req.body?.botName ?? existing.bot_name).trim();
      const welcomeMessage = String(req.body?.welcomeMessage ?? existing.welcome_message).trim();
      const brandColorRaw = String(req.body?.brandColor ?? existing.brand_color).trim();
      const avatarId = normalizeAvatarId(req.body?.avatarId ?? existing.avatar_id);
      const customAvatarUrl =
        req.body?.customAvatarUrl !== undefined
          ? normalizeCustomAvatarUrl(req.body.customAvatarUrl)
          : (existing.custom_avatar_url ?? null);
      const fallbackReplyRaw =
        req.body?.fallbackReply !== undefined
          ? String(req.body.fallbackReply ?? '').trim()
          : (existing.fallback_reply ?? '');
      const fallbackReply = fallbackReplyRaw ? fallbackReplyRaw.slice(0, 500) : null;
      const requestedProvider = req.body?.aiProvider !== undefined ? String(req.body.aiProvider) : 'knowledge_only';
      const aiProvider: AIProvider = VALID_PROVIDERS.has(requestedProvider as AIProvider)
        ? (requestedProvider as AIProvider)
        : 'knowledge_only';
      const model = 'local-extractive-rag';
      const temperatureRaw = Number(req.body?.temperature ?? existing.temperature);
      const securityStrictness = String(
        req.body?.securityStrictness ?? existing.security_strictness,
      ) as SecurityStrictness;
      const systemInstructions = String(req.body?.systemInstructions ?? existing.system_instructions).trim();

      if (!botName || botName.length > 80) {
        res.status(400).json({ error: 'Bot name must be between 1 and 80 characters.' });
        return;
      }
      if (!welcomeMessage || welcomeMessage.length > 500) {
        res.status(400).json({ error: 'Welcome message must be between 1 and 500 characters.' });
        return;
      }
      if (!isValidHexColor(brandColorRaw)) {
        res.status(400).json({ error: 'Brand color must be a valid 6-digit hex color (e.g. #2563EB).' });
        return;
      }
      if (!VALID_STRICTNESS.has(securityStrictness)) {
        res.status(400).json({ error: 'Invalid security strictness level.' });
        return;
      }

      const temperature = Number.isNaN(temperatureRaw) ? 0.3 : Math.max(0, Math.min(1, Number(temperatureRaw.toFixed(2))));

      const requestedFlag = req.body?.flagThreshold !== undefined ? Number(req.body.flagThreshold) : undefined;
      const requestedBlock = req.body?.blockThreshold !== undefined ? Number(req.body.blockThreshold) : undefined;
      const thresholds = resolveThresholds(securityStrictness, requestedFlag, requestedBlock);

      const now = new Date().toISOString();

      await db.run(
        `UPDATE chatbot_configs SET
          bot_name = ?,
          welcome_message = ?,
          brand_color = ?,
          avatar_id = ?,
          custom_avatar_url = ?,
          fallback_reply = ?,
          ai_provider = ?,
          model = ?,
          encrypted_api_key = NULL,
          api_key_hint = NULL,
          temperature = ?,
          security_strictness = ?,
          flag_threshold = ?,
          block_threshold = ?,
          system_instructions = ?,
          updated_at = ?
         WHERE website_id = ?`,
        [
          botName,
          welcomeMessage,
          brandColorRaw,
          avatarId,
          customAvatarUrl,
          fallbackReply,
          aiProvider,
          model,
          temperature,
          securityStrictness,
          thresholds.flag,
          thresholds.block,
          systemInstructions.slice(0, 2000),
          now,
          req.website!.id,
        ],
      );

      let allowedOrigins: string[] = [];
      if (req.body?.allowedOrigins !== undefined) {
        allowedOrigins = normalizeAllowedOrigins(req.body.allowedOrigins, req.website!.url);
        await db.run(
          'UPDATE websites SET allowed_origins = ?, updated_at = ? WHERE id = ? AND owner_id = ?',
          [JSON.stringify(allowedOrigins), now, req.website!.id, req.auth!.ownerId],
        );
      } else {
        try {
          allowedOrigins = JSON.parse(req.website!.allowed_origins) as string[];
        } catch {
          allowedOrigins = ['*'];
        }
      }

      res.json({
        config: {
          websiteId: req.website!.id,
          botName,
          welcomeMessage,
          brandColor: brandColorRaw,
          avatarId,
          customAvatarUrl,
          fallbackReply,
          aiProvider,
          model,
          hasApiKey: false,
          apiKeyHint: null,
          temperature,
          securityStrictness,
          flagThreshold: thresholds.flag,
          blockThreshold: thresholds.block,
          systemInstructions: systemInstructions.slice(0, 2000),
          allowedOrigins,
          updatedAt: now,
        },
        managedGeminiAvailable: false,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update configuration.' });
    }
  });

  return router;
}

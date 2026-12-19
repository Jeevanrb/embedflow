import { DOMAIN_SYNONYMS, STOPWORDS, type RetrievedChunk } from '../rag/retriever';
import { normalizePrompt, stemToken, tokenize } from '../security/embeddings';
import { inspectAndSanitizeOutput } from '../security/outputGuard';
import type { ChatbotConfigRecord } from '../types';

export interface GenerationResult {
  reply: string;
  providerUsed: string;
  modelUsed: string;
  outputRedacted: boolean;
  redactionFindings: string[];
  grounded: boolean;
}

const MIN_RELEVANCE_SCORE = 0.23;

export const DEFAULT_FALLBACK_MESSAGE =
  "I'm sorry, I couldn't find an exact answer to that. Feel free to ask about our products, services, or reach out to our support team!";

function getFallbackReply(config: ChatbotConfigRecord): string {
  return config.fallback_reply?.trim() || DEFAULT_FALLBACK_MESSAGE;
}

function generateKnowledgeOnlyReply(question: string, chunks: RetrievedChunk[], fallbackReply: string): string {
  const meaningful = tokenize(normalizePrompt(question)).filter((t) => !STOPWORDS.has(t));
  const qTokens = meaningful.length > 0 ? meaningful : tokenize(normalizePrompt(question)).filter((t) => t.length >= 3);
  const qStems = qTokens.map(stemToken);

  // Extract cohesive lines/sentences across top relevant chunks and rank by query match
  const candidates: { sentence: string; source: string; rank: number }[] = [];
  for (const chunk of chunks) {
    const rawLines = chunk.content
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 15);

    const units: string[] = [];
    for (const line of rawLines) {
      // Skip bare markdown headings (e.g., "# Returns & Refunds") that aren't answer sentences
      if (/^#{1,6}\s/.test(line) && line.length < 70 && !/[.!?]/.test(line)) {
        continue;
      }
      // Keep structured CSV rows ("Key: Value. Key2: Value2.") intact as a single unit
      const colonMatches = line.match(/[A-Za-z0-9_ ]+:\s/g);
      if (colonMatches && colonMatches.length >= 2 && line.length <= 360) {
        units.push(line);
      } else {
        const sub = line
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 15);
        units.push(...sub);
      }
    }

    for (const sentence of units) {
      const sTokens = tokenize(normalizePrompt(sentence));
      const sStems = new Set(sTokens.map(stemToken));
      let overlap = 0;
      for (let i = 0; i < qTokens.length; i++) {
        const qt = qTokens[i];
        const qs = qStems[i];
        if (
          sTokens.some(
            (st) =>
              st === qt ||
              (qt.length >= 4 && st.length >= 4 && (st.startsWith(qt) || qt.startsWith(st))),
          ) ||
          sStems.has(qs)
        ) {
          overlap += 1;
        } else {
          const syns = DOMAIN_SYNONYMS[qt] ?? DOMAIN_SYNONYMS[qs] ?? [];
          if (syns.some((syn) => sTokens.includes(syn) || sStems.has(stemToken(syn)))) {
            overlap += 0.7;
          }
        }
      }
      const rank = chunk.score * 2 + (qTokens.length > 0 ? overlap / qTokens.length : 0);
      candidates.push({ sentence, source: chunk.documentTitle, rank });
    }
  }

  candidates.sort((a, b) => b.rank - a.rank);
  const selected = candidates.slice(0, 3);
  if (selected.length === 0) {
    return fallbackReply;
  }

  return selected.map((s) => s.sentence).join(' ');
}

const GREETING_PATTERN =
  /^(hi|hello|hey|hiya|howdy|greetings|good\s+(morning|afternoon|evening)|yo|sup)(\s+(there|bot|assistant))?[!.,?\s]*$/i;
const THANKS_PATTERN = /^(thanks|thank\s+you|thx|ty|appreciate\s+it|cheers)[!.,?\s]*$/i;
const FAREWELL_PATTERN = /^(bye|goodbye|see\s+you|take\s+care)[!.,?\s]*$/i;

function getConversationalReply(question: string, config: ChatbotConfigRecord): string | null {
  const trimmed = question.trim();
  if (GREETING_PATTERN.test(trimmed)) {
    return (
      config.welcome_message?.trim() ||
      `Hello! I'm ${config.bot_name}. Ask me anything about this website.`
    );
  }
  if (THANKS_PATTERN.test(trimmed)) {
    return "You're welcome! Let me know if you have any other questions.";
  }
  if (FAREWELL_PATTERN.test(trimmed)) {
    return 'Goodbye! Feel free to come back anytime if you have more questions.';
  }
  return null;
}

export async function generateGroundedResponse(params: {
  config: ChatbotConfigRecord;
  question: string;
  chunks: RetrievedChunk[];
  history: { role: 'user' | 'assistant'; content: string }[];
}): Promise<GenerationResult> {
  const { config, question, chunks } = params;
  const relevantChunks = chunks.filter(
    (c) => c.score >= MIN_RELEVANCE_SCORE && (c.lexicalScore >= 0.23 || c.semanticScore >= 0.48),
  );

  // Strict groundedness: never fabricate business info if no relevant matches
  const fallbackReply = getFallbackReply(config);
  if (relevantChunks.length === 0) {
    const conversationalReply = getConversationalReply(question, config);
    return {
      reply: conversationalReply ?? fallbackReply,
      providerUsed: 'knowledge_only',
      modelUsed: 'local-extractive-rag',
      outputRedacted: false,
      redactionFindings: [],
      grounded: false,
    };
  }

  // Deterministic, 100% local Knowledge-Only Extractive RAG (zero external LLM API calls or keys)
  const rawReply = generateKnowledgeOnlyReply(question, relevantChunks, fallbackReply);

  // Output Security Inspection Layer (defense-in-depth)
  const outputCheck = inspectAndSanitizeOutput(rawReply, config.system_instructions);

  return {
    reply: outputCheck.safeContent,
    providerUsed: 'knowledge_only',
    modelUsed: 'local-extractive-rag',
    outputRedacted: outputCheck.redacted,
    redactionFindings: outputCheck.findings,
    grounded: true,
  };
}

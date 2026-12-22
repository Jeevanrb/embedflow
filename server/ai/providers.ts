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

const BROAD_OVERVIEW_PATTERN =
  /\b(what\s+(?:is|does)\s+(?:this|your)\s+(?:site|website|company|business|platform)|what\s+do\s+you\s+(?:do|offer|sell|provide)|tell\s+me\s+about\s+(?:this|your)\s+(?:site|website|company|business|platform|services|products))\b/i;

export const DEFAULT_FALLBACK_MESSAGE =
  "I'm sorry, I couldn't find an exact answer to that. Feel free to ask about our products, services, or reach out to our support team!";

function getFallbackReply(config: ChatbotConfigRecord): string {
  return config.fallback_reply?.trim() || DEFAULT_FALLBACK_MESSAGE;
}

function cleanAnswerSentence(raw: string): string {
  return raw
    .replace(/^(?:Q|Question)\s*:\s*[^?]+\?\s*(?:A|Answer)\s*:\s*/i, '')
    .replace(/^(?:A|Answer)\s*:\s*/i, '')
    .replace(/^(?:Q|Question)\s*:\s*/i, '')
    .replace(/^\[(?:Page|Sheet|Slide|Topic)[^\]]*\]\s*/i, '')
    .replace(/(?<!\S)(?:-?(?:top|right|bottom|left|inset|z|w|h|p|px|py|m|mx|my|text|bg|border|rounded|shadow|from|via|to|animate|flex|grid|items|justify|font)-[a-z0-9[\]/.:%-]+|animate-pulse|animate-scale-in|shadow-xs|rounded-full|items-center|justify-center|text-white|font-bold|absolute|relative|flex)(?!\S)/gi, ' ')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function generateKnowledgeOnlyReply(
  question: string,
  chunks: RetrievedChunk[],
  fallbackReply: string,
  allowOverviewFallback = false,
): string {
  const meaningful = tokenize(normalizePrompt(question)).filter((t) => !STOPWORDS.has(t));
  const qTokens = meaningful.length > 0 ? meaningful : tokenize(normalizePrompt(question)).filter((t) => t.length >= 3);
  const qStems = qTokens.map(stemToken);

  // Extract cohesive sentences across top relevant chunks and rank strictly by sentence-level query match
  const candidates: { sentence: string; overlapScore: number; rank: number }[] = [];
  const seenNormalized = new Set<string>();

  for (const chunk of chunks) {
    const rawLines = chunk.content
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 12);

    const units: string[] = [];
    for (const line of rawLines) {
      // Skip bare markdown headings or section banners
      if (/^#{1,6}\s/.test(line) && line.length < 70 && !/[.!?]/.test(line)) {
        continue;
      }
      if (/^\[Structured Knowledge Summary\]$/i.test(line)) {
        continue;
      }

      // Split inline Q: ... A: ... pairs cleanly before sentence splitting
      const normalizedLine = line.replace(/\s+(?:A|Answer)\s*:\s+/gi, '\nAnswer: ');
      for (const part of normalizedLine.split('\n')) {
        const trimmedPart = part.trim();
        if (!trimmedPart) continue;
        // Skip bare FAQ questions without an answer body
        if (/^(?:Q|Question)\s*:\s*[^?]+\??$/i.test(trimmedPart)) {
          continue;
        }
        const colonMatches = trimmedPart.match(/[A-Za-z0-9_ ]+:\s/g);
        if (colonMatches && colonMatches.length >= 2 && trimmedPart.length <= 240 && !/[.!?]\s+[A-Z]/.test(trimmedPart)) {
          units.push(trimmedPart);
        } else {
          const sub = trimmedPart
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter((s) => s.length >= 14);
          units.push(...sub);
        }
      }
    }

    for (const rawSentence of units) {
      const sentence = cleanAnswerSentence(rawSentence);
      if (sentence.length < 14) continue;
      // Skip bare "Name: ..." / "Title: ..." identifier lines when they carry no actual attribute/explanation
      if (/^(?:Name|Title|Company|Product|Service)\s*:\s*[^.:]{2,50}$/i.test(rawSentence.trim())) {
        continue;
      }
      // Skip truncated leading fragments (e.g. "and accessories." or lowercase mid-sentence cuts)
      if (/^(?:and|or|but|with|for|to|of|in|on)\s+[a-z]/i.test(sentence) && !sentence.includes(':')) {
        continue;
      }
      const dedupeKey = sentence.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (seenNormalized.has(dedupeKey)) continue;
      seenNormalized.add(dedupeKey);

      const sTokens = tokenize(normalizePrompt(sentence));
      const sStems = new Set(sTokens.map(stemToken));
      const GENERIC_QUERY_MODIFIERS = new Set(['time', 'minimum', 'maximum', 'best', 'good', 'need', 'want', 'make', 'take', 'get', 'many', 'long']);
      let overlap = 0;
      let totalWeight = 0;
      for (let i = 0; i < qTokens.length; i++) {
        const qt = qTokens[i];
        const qs = qStems[i];
        const weight = GENERIC_QUERY_MODIFIERS.has(qt) ? 0.25 : 1.0;
        totalWeight += weight;
        if (
          sTokens.some(
            (st) =>
              st === qt ||
              (qt.length >= 5 && st.length >= 5 && (st.startsWith(qt) || qt.startsWith(st))),
          ) ||
          sStems.has(qs)
        ) {
          overlap += weight;
        } else {
          const syns = DOMAIN_SYNONYMS[qt] ?? DOMAIN_SYNONYMS[qs] ?? [];
          if (syns.some((syn) => sTokens.includes(syn) || sStems.has(stemToken(syn)))) {
            overlap += 0.75 * weight;
          }
        }
      }

      const overlapScore = totalWeight > 0 ? overlap / totalWeight : 0;
      if (overlapScore === 0 && !allowOverviewFallback) {
        continue;
      }

      // Rank primarily by sentence-level overlap so unrelated sentences in the same chunk never pollute the answer
      const rank = overlapScore * 3 + chunk.score * 0.25;
      candidates.push({ sentence, overlapScore, rank });
    }
  }

  candidates.sort((a, b) => b.rank - a.rank);
  if (candidates.length === 0) {
    return fallbackReply;
  }

  const bestOverlap = candidates[0].overlapScore;
  const selected = candidates
    .filter((c, idx) => idx === 0 || (c.overlapScore > 0 && c.overlapScore >= bestOverlap * 0.72))
    .slice(0, 3);

  // If the user asked a multi-part question (e.g., "price AND warranty"), ensure uncovered specific
  // query terms with a direct match in another candidate sentence are also included cleanly.
  const GENERIC_UNCOVERED = new Set(['time', 'minimum', 'maximum', 'best', 'good', 'need', 'want', 'make', 'take', 'get']);
  if (selected.length < 3 && qTokens.length >= 2) {
    const coveredText = normalizePrompt(selected.map((s) => s.sentence).join(' '));
    const uncoveredTokens = qTokens.filter((qt) => !GENERIC_UNCOVERED.has(qt) && !coveredText.includes(qt));
    if (uncoveredTokens.length > 0) {
      for (const cand of candidates) {
        if (selected.includes(cand)) continue;
        const normCand = normalizePrompt(cand.sentence);
        if (uncoveredTokens.some((ut) => normCand.includes(ut))) {
          selected.push(cand);
          if (selected.length >= 3) break;
        }
      }
    }
  }

  return selected.map((s) => s.sentence).join(' ');
}

const GREETING_PATTERN =
  /^(hi|hello|hey|hiya|howdy|greetings|good\s+(morning|afternoon|evening)|yo|sup)(\s+(there|bot|assistant|team))?[!.,?\s]*$/i;
const THANKS_PATTERN = /\b(thank\s*you|thanks|thx|ty|appreciate\s+it|cheers|much\s+appreciated|you\s+helped)\b/i;
const FAREWELL_PATTERN =
  /\b(bye|goodbye|bye\s*bye|see\s+you|see\s+ya|cya|take\s+care|gotta\s+go|have\s+to\s+go|i(?:'m|\s+am)?\s+leaving|leaving\s+now|signing\s+off|talk\s+(?:to\s+you\s+)?later|ttyl|have\s+a\s+(?:good|great|nice|wonderful)\s+(?:day|evening|night)|good\s*night|catch\s+you\s+later)\b/i;
const POSITIVE_FEELING_PATTERN = /\b(awesome|amazing|wonderful|love\s+this|great\s+help|very\s+helpful|so\s+helpful|perfect|happy\s+with)\b/i;
const FRUSTRATED_FEELING_PATTERN =
  /\b(frustrated|frustrating|annoyed|angry|upset|disappointed|terrible|horrible|useless|not\s+working|doesn't\s+work|does\s+not\s+work|confused|stuck)\b/i;

function detectFeelingPrefix(question: string): string | null {
  if (FRUSTRATED_FEELING_PATTERN.test(question)) {
    return "I'm sorry you're having a frustrating experience — let's get this sorted out for you.";
  }
  if (POSITIVE_FEELING_PATTERN.test(question) || THANKS_PATTERN.test(question)) {
    return "I'm glad to help!";
  }
  return null;
}

function isPureConversationalMessage(question: string): boolean {
  const words = tokenize(normalizePrompt(question)).filter((w) => !STOPWORDS.has(w));
  return words.length <= 5 && !/[?]/.test(question);
}

function getConversationalReply(question: string, config: ChatbotConfigRecord): string | null {
  const trimmed = question.trim();
  if (FAREWELL_PATTERN.test(trimmed) && (isPureConversationalMessage(trimmed) || !/[?]/.test(trimmed))) {
    return `Goodbye! Thank you for chatting with ${config.bot_name}. Feel free to return anytime if you need anything else — take care!`;
  }
  if (GREETING_PATTERN.test(trimmed) || /\bhow\s+are\s+you\b/i.test(trimmed)) {
    return (
      config.welcome_message?.trim() ||
      `Hello! I'm ${config.bot_name}. How can I help you today?`
    );
  }
  if (THANKS_PATTERN.test(trimmed) && isPureConversationalMessage(trimmed)) {
    return "You're very welcome! Glad I could help. Let me know if you have any other questions.";
  }
  if (POSITIVE_FEELING_PATTERN.test(trimmed) && isPureConversationalMessage(trimmed)) {
    return "That's wonderful to hear! Let me know if there's anything else I can assist you with.";
  }
  if (FRUSTRATED_FEELING_PATTERN.test(trimmed) && isPureConversationalMessage(trimmed)) {
    return "I understand how frustrating that can feel, and I'm here to help. Could you share a few more details about what you're looking for so I can find the right information for you?";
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

  // Handle pure greetings, farewells ("bye", "I'm leaving"), gratitude, and emotional check-ins naturally first
  const pureConversational = getConversationalReply(question, config);
  if (pureConversational) {
    return {
      reply: pureConversational,
      providerUsed: 'knowledge_only',
      modelUsed: 'local-extractive-rag',
      outputRedacted: false,
      redactionFindings: [],
      grounded: false,
    };
  }

  const relevantChunks = chunks.filter(
    (c) => c.score >= MIN_RELEVANCE_SCORE && (c.lexicalScore >= 0.23 || c.semanticScore >= 0.48),
  );

  // If user asks a broad overview question ("what do you offer?", "tell me about this site"),
  // use the top retrieved chunks even if exact keyword overlap is low.
  const effectiveChunks =
    relevantChunks.length > 0
      ? relevantChunks
      : BROAD_OVERVIEW_PATTERN.test(question) && chunks.length > 0
        ? chunks.slice(0, 3)
        : [];

  // Strict groundedness: never fabricate business info if no relevant matches
  const fallbackReply = getFallbackReply(config);
  const feelingPrefix = detectFeelingPrefix(question);
  if (effectiveChunks.length === 0) {
    const reply = feelingPrefix ? `${feelingPrefix} ${fallbackReply}` : fallbackReply;
    return {
      reply,
      providerUsed: 'knowledge_only',
      modelUsed: 'local-extractive-rag',
      outputRedacted: false,
      redactionFindings: [],
      grounded: false,
    };
  }

  // Deterministic, 100% local Knowledge-Only Extractive RAG (zero external LLM API calls or keys)
  const allowOverviewFallback = relevantChunks.length === 0 && BROAD_OVERVIEW_PATTERN.test(question);
  const rawReply = generateKnowledgeOnlyReply(question, effectiveChunks, fallbackReply, allowOverviewFallback);
  const combinedReply = feelingPrefix && rawReply !== fallbackReply ? `${feelingPrefix} ${rawReply}` : rawReply;

  // Output Security Inspection Layer (defense-in-depth)
  const outputCheck = inspectAndSanitizeOutput(combinedReply, config.system_instructions);

  return {
    reply: outputCheck.safeContent,
    providerUsed: 'knowledge_only',
    modelUsed: 'local-extractive-rag',
    outputRedacted: outputCheck.redacted,
    redactionFindings: outputCheck.findings,
    grounded: true,
  };
}

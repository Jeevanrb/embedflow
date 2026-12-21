import { generateId } from '../crypto';
import type { DatabaseClient } from '../db';
import { computeEmbedding, cosineSimilarity, normalizePrompt, stemToken, tokenize } from '../security/embeddings';
import type { KnowledgeDocumentRecord } from '../types';
import { chunkText, sanitizeRetrievedChunk } from './chunker';

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  score: number;
  semanticScore: number;
  lexicalScore: number;
  strippedInjectionLines: number;
}

export const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'in',
  'with', 'by', 'as', 'are', 'be', 'this', 'that', 'it', 'from', 'what', 'how', 'do',
  'does', 'can', 'could', 'would', 'should', 'you', 'your', 'my', 'we', 'our', 'about',
  'me', 'tell', 'please', 'when', 'where', 'who', 'why', 'much', 'many', 'there', 'here',
  'have', 'has', 'if', 'hi', 'hello', 'hey', 'excuse', 'thanks', 'thank', 'question',
  'name', 'called', 'info', 'information', 'details', 'overview', 'summary', 'explain',
  'describe', 'give', 'know', 'want', 'need', 'check', 'verify', 'website', 'site',
]);

export const DOMAIN_SYNONYMS: Record<string, string[]> = {
  cost: ['price', 'pricing', 'tuition', 'fee', 'fees', 'charge', 'rate', 'rates'],
  price: ['cost', 'pricing', 'tuition', 'fee', 'fees', 'rate', 'rates'],
  much: ['cost', 'price', 'fee', 'tuition', 'rate'],
  fee: ['cost', 'price', 'charge', 'tuition', 'rate'],
  open: ['hours', 'opening', 'schedule', 'timing', 'timings'],
  close: ['open', 'hours', 'closing', 'schedule', 'timing'],
  hours: ['open', 'opening', 'closing', 'schedule', 'timing'],
  weekday: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'daily'],
  weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'daily'],
  weekend: ['saturday', 'sunday', 'daily'],
  weekends: ['saturday', 'sunday', 'daily'],
  return: ['returns', 'refund', 'exchange', 'exchanges', 'send'],
  refund: ['return', 'returns', 'money', 'credit', 'reimburse'],
  send: ['return', 'returns', 'ship', 'shipping'],
  shoes: ['footwear', 'boots', 'sneakers'],
  footwear: ['shoes', 'boots', 'sneakers'],
  broken: ['damaged', 'defective', 'repair', 'warranty', 'crack'],
  damaged: ['broken', 'defective', 'repair', 'warranty'],
  repair: ['warranty', 'workshop', 'fix', 'patching'],
  ship: ['shipping', 'delivery', 'dispatch', 'courier', 'transit'],
  deliver: ['delivery', 'shipping', 'dispatch', 'arrive', 'transit'],
  delivery: ['shipping', 'ship', 'dispatch', 'arrive', 'days'],
  contact: ['email', 'phone', 'call', 'reach', 'support'],
  apply: ['application', 'admission', 'admissions', 'enroll', 'deadline'],
  enroll: ['apply', 'application', 'admission', 'registration'],
  doctor: ['physician', 'dr', 'clinic', 'appointment', 'specialist'],
  appointment: ['schedule', 'booking', 'book', 'consultation', 'visit'],
  cancel: ['cancellation', 'refund', 'reschedule'],
  login: ['sso', 'signin', 'password', 'portal', 'authentication'],
};

function extractMeaningfulTerms(text: string): { raw: string; stem: string }[] {
  return tokenize(normalizePrompt(text))
    .filter((t) => !STOPWORDS.has(t))
    .map((t) => ({ raw: t, stem: stemToken(t) }));
}

function computeIdfLexicalScore(
  query: string,
  chunkTextValue: string,
  titleText: string,
  idfMap: Map<string, number>,
  oovIdf: number,
): { lexical: number; titleBoost: number } {
  const qTerms = extractMeaningfulTerms(query);
  if (qTerms.length === 0) return { lexical: 0, titleBoost: 0 };

  const chunkTokens = tokenize(normalizePrompt(chunkTextValue));
  const chunkTokenSet = new Set(chunkTokens);
  const chunkStemSet = new Set(chunkTokens.map(stemToken));

  const titleTokens = tokenize(normalizePrompt(titleText));
  const titleStemSet = new Set(titleTokens.map(stemToken));

  let weightedHits = 0;
  let totalWeight = 0;
  let titleHits = 0;

  for (const { raw, stem } of qTerms) {
    const idf = idfMap.get(stem) ?? oovIdf;
    totalWeight += idf;

    if (chunkTokenSet.has(raw) || chunkStemSet.has(stem)) {
      weightedHits += idf * 1.0;
    } else {
      // Check domain synonyms or genuine 4+ char prefix stem overlap (never match stopwords like 'to')
      const syns = DOMAIN_SYNONYMS[raw] ?? DOMAIN_SYNONYMS[stem] ?? [];
      const hasSyn = syns.some((s) => chunkTokenSet.has(s) || chunkStemSet.has(stemToken(s)));
      if (hasSyn) {
        weightedHits += idf * 0.72;
      } else {
        for (const ct of chunkTokenSet) {
          if (
            raw.length >= 4 &&
            ct.length >= 4 &&
            !STOPWORDS.has(ct) &&
            (ct.startsWith(raw) || raw.startsWith(ct))
          ) {
            weightedHits += idf * 0.7;
            break;
          }
        }
      }
    }

    if (titleTokens.includes(raw) || titleStemSet.has(stem)) {
      titleHits += 1;
    }
  }

  const lexical = totalWeight > 0 ? Math.min(1, weightedHits / totalWeight) : 0;
  const titleBoost = Math.min(1, titleHits / qTerms.length);
  return { lexical, titleBoost };
}

export async function ingestKnowledgeDocument(
  db: DatabaseClient,
  params: {
    websiteId: string;
    title: string;
    sourceType: 'manual' | 'file' | 'crawl';
    sourceRef: string;
    content: string;
  },
): Promise<KnowledgeDocumentRecord> {
  const cleanTitle = params.title.trim().slice(0, 180) || 'Untitled Document';
  const cleanContent = params.content.trim();
  if (!cleanContent) {
    throw new Error('Document content cannot be empty.');
  }

  const chunks = chunkText(cleanContent);
  if (chunks.length === 0) {
    throw new Error('Document produced no indexable text chunks.');
  }

  const docId = generateId('doc');
  const now = new Date().toISOString();

  await db.run(
    `INSERT INTO knowledge_documents (id, website_id, title, source_type, source_ref, content, chunk_count, char_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      docId,
      params.websiteId,
      cleanTitle,
      params.sourceType,
      params.sourceRef.slice(0, 300),
      cleanContent,
      chunks.length,
      cleanContent.length,
      now,
    ],
  );

  const BATCH_SIZE = 25;
  for (let start = 0; start < chunks.length; start += BATCH_SIZE) {
    const slice = chunks.slice(start, start + BATCH_SIZE);
    const placeholders: string[] = [];
    const values: (string | number)[] = [];
    for (let j = 0; j < slice.length; j++) {
      const idx = start + j;
      const chunkContent = slice[j];
      const embedding = computeEmbedding(`${cleanTitle}. ${chunkContent}`);
      placeholders.push('(?, ?, ?, ?, ?, ?, ?)');
      values.push(generateId('chk'), docId, params.websiteId, idx, chunkContent, JSON.stringify(embedding), now);
    }
    await db.run(
      `INSERT INTO knowledge_chunks (id, document_id, website_id, chunk_index, content, embedding_json, created_at)
       VALUES ${placeholders.join(', ')}`,
      values,
    );
  }

  return {
    id: docId,
    website_id: params.websiteId,
    title: cleanTitle,
    source_type: params.sourceType,
    source_ref: params.sourceRef.slice(0, 300),
    content: cleanContent,
    chunk_count: chunks.length,
    char_count: cleanContent.length,
    created_at: now,
  };
}

/**
 * Retrieves top-K chunks strictly isolated to a single website_id using
 * BM25-inspired IDF-weighted stemmed/synonym lexical matching + 256-dim cosine similarity.
 */
export async function retrieveTenantChunks(
  db: DatabaseClient,
  websiteId: string,
  query: string,
  topK = 4,
): Promise<RetrievedChunk[]> {
  const rows = await db.query<{
    id: string;
    document_id: string;
    document_title: string;
    content: string;
    embedding_json: string;
  }>(
    `SELECT kc.id, kc.document_id, kd.title AS document_title, kc.content, kc.embedding_json
     FROM knowledge_chunks kc
     INNER JOIN knowledge_documents kd ON kd.id = kc.document_id
     WHERE kc.website_id = ? AND kd.website_id = ?`,
    [websiteId, websiteId],
  );

  if (rows.length === 0) {
    return [];
  }

  // Compute per-tenant IDF over stems so distinctive terms carry stronger signal
  const docFreq = new Map<string, number>();
  for (const row of rows) {
    const stems = new Set(tokenize(normalizePrompt(`${row.document_title} ${row.content}`)).map(stemToken));
    for (const st of stems) {
      docFreq.set(st, (docFreq.get(st) ?? 0) + 1);
    }
  }
  const N = rows.length;
  const idfMap = new Map<string, number>();
  for (const [stem, df] of docFreq.entries()) {
    idfMap.set(stem, Math.log(1 + (N + 1) / (df + 0.5)));
  }
  const oovIdf = Math.log(1 + (N + 1) / 0.5);

  const queryEmbedding = computeEmbedding(query);

  const scored: RetrievedChunk[] = rows.map((row) => {
    let chunkVec: number[] = [];
    try {
      chunkVec = JSON.parse(row.embedding_json) as number[];
    } catch {
      chunkVec = computeEmbedding(`${row.document_title}. ${row.content}`);
    }

    const semantic = Math.max(0, cosineSimilarity(queryEmbedding, chunkVec));
    const { lexical, titleBoost } = computeIdfLexicalScore(
      query,
      `${row.document_title} ${row.content}`,
      row.document_title,
      idfMap,
      oovIdf,
    );
    const hybrid = 0.48 * semantic + 0.37 * lexical + 0.15 * titleBoost;

    const { sanitized, strippedLines } = sanitizeRetrievedChunk(row.content);

    return {
      chunkId: row.id,
      documentId: row.document_id,
      documentTitle: row.document_title,
      content: sanitized,
      score: Number(hybrid.toFixed(4)),
      semanticScore: Number(semantic.toFixed(4)),
      lexicalScore: Number(lexical.toFixed(4)),
      strippedInjectionLines: strippedLines,
    };
  });

  return scored
    .filter((item) => item.content.length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

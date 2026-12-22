import { extractStructuredKnowledge } from './ukie';

export interface NormalizedKnowledgeResult {
  /** Clean, topic-anchored & fact-enriched text fed into chunking + local-extractive-rag */
  normalizedContent: string;
  /** Original repaired text preserved for UKIE entity/fact/conflict extraction */
  repairedSourceText: string;
  factsSynthesized: number;
}

const TAILWIND_NOISE_RE =
  /(?<!\S)(?:-?(?:top|right|bottom|left|inset|z|w|h|min-w|max-w|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|text|bg|border|rounded|shadow|ring|from|via|to|animate|transition|duration|scale|flex|grid|items|justify|font)-[a-z0-9[\]/.:%-]+|animate-pulse|animate-scale-in|shadow-xs|rounded-full|items-center|justify-center|text-white|font-bold|absolute|relative|flex)(?!\S)/gi;

function stripCssAndTemplateArtifacts(line: string): string {
  return line
    .replace(TAILWIND_NOISE_RE, ' ')
    .replace(/:\s*`([^`]+)`/g, ': $1')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Repairs broken PDF/OCR line wraps, strips CSS/template artifacts, normalizes bullets/whitespace,
 * and removes standalone page-number / divider noise without losing any factual content.
 */
function repairUnformattedText(raw: string): string {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n');

  const cleaned: string[] = [];
  let buffer = '';

  const flushBuffer = () => {
    if (buffer.trim()) {
      cleaned.push(buffer.trim());
      buffer = '';
    }
  };

  for (const rawLine of lines) {
    const line = stripCssAndTemplateArtifacts(rawLine.replace(/\s+/g, ' ').trim());
    if (!line || line.length < 3) {
      flushBuffer();
      continue;
    }
    // Skip pure divider lines or bare page counters
    if (/^[-_=*~]{3,}$/.test(line) || /^(?:page\s+)?\d+\s*(?:of\s*\d+|\/\s*\d+)?$/i.test(line)) {
      continue;
    }

    const isHeading = /^#{1,6}\s/.test(line) || /^\[(?:Page|Sheet|Slide)\b/i.test(line);
    const isBullet = /^(?:[-*•▪◦]|\d+[.)])\s+/.test(line);
    const isKeyVal = /^[A-Za-z][A-Za-z0-9 &/_-]{1,36}:\s+\S/.test(line);
    const isQa = /^(?:Q|A|Question|Answer)\s*:\s+/i.test(line);

    if (isHeading) {
      flushBuffer();
      if (cleaned.length > 0 && cleaned[cleaned.length - 1] !== '') cleaned.push('');
      cleaned.push(line);
      continue;
    }

    if (isQa) {
      flushBuffer();
      // Split inline "Q: ... A: ..." into clean separate lines
      const splitQa = line.replace(/\s+(A|Answer)\s*:\s+/i, '\n$1: ');
      cleaned.push(splitQa);
      continue;
    }

    if (isBullet || isKeyVal) {
      flushBuffer();
      cleaned.push(line.replace(/^(?:[-*•▪◦])\s+/, ''));
      continue;
    }

    if (!buffer) {
      buffer = line;
    } else if (/[.!?:"')\]]$/.test(buffer) || buffer.length > 220) {
      flushBuffer();
      buffer = line;
    } else {
      // Join mid-sentence line break from unformatted PDFs / pasted prose
      buffer = `${buffer} ${line}`;
    }
  }
  flushBuffer();

  return cleaned.join('\n');
}

/**
 * Resolves simple leading pronouns ("It ", "This ", "They ") using the most recent
 * named subject/heading so extracted sentences remain self-contained in RAG chunks.
 */
function anchorPronounSentences(text: string, docTitle: string): string {
  const lines = text.split('\n');
  let activeSubject = docTitle.trim();
  const out: string[] = [];

  for (const line of lines) {
    const headingMatch = /^#{1,6}\s+(.+)$/.exec(line);
    if (headingMatch) {
      activeSubject = headingMatch[1].trim();
      out.push(line);
      continue;
    }

    const nameMatch = /^(?:Name|Product|Service|Company|Title)\s*:\s*(.+)$/i.exec(line);
    if (nameMatch) {
      activeSubject = nameMatch[1].split(/[.;]/)[0].trim();
      out.push(line);
      continue;
    }

    if (activeSubject && /^(?:It|This)\s+(is|costs|includes|offers|provides|supports|requires|has|takes|lasts)\b/i.test(line)) {
      out.push(line.replace(/^(?:It|This)\b/i, activeSubject));
      continue;
    }

    out.push(line);
  }

  return out.join('\n');
}

/**
 * Lightweight, zero-lag local Knowledge Normalizer:
 * Transforms any unformatted text, PDF dump, or crawled webpage into clean,
 * structured, self-contained knowledge statements optimized for `local-extractive-rag`
 * without requiring clients to format their documents manually.
 */
export function normalizeKnowledgeForRag(title: string, rawContent: string): NormalizedKnowledgeResult {
  const repaired = repairUnformattedText(rawContent);
  const anchored = anchorPronounSentences(repaired, title);
  const structured = extractStructuredKnowledge(title, anchored);

  // Build concise, self-contained structured knowledge statements grouped by entity/topic
  const entityFactMap = new Map<string, string[]>();
  for (const fact of structured.facts.slice(0, 120)) {
    if (/^(name|title)$/i.test(fact.attributeName.trim())) continue;
    const subject = (fact.entityName || fact.topic || title).trim();
    const entry = `${fact.attributeName}: ${fact.factValue}`;
    const list = entityFactMap.get(subject) ?? [];
    if (!list.includes(entry)) {
      list.push(entry);
      entityFactMap.set(subject, list);
    }
  }

  const structuredSummaries: string[] = [];
  for (const [subject, entries] of entityFactMap.entries()) {
    if (entries.length > 0) {
      structuredSummaries.push(`${subject} — ${entries.slice(0, 8).join('. ')}.`);
    }
  }

  const normalizedContent =
    structuredSummaries.length > 0
      ? `${anchored}\n\n[Structured Knowledge Summary]\n${structuredSummaries.join('\n')}`
      : anchored;

  return {
    normalizedContent,
    repairedSourceText: anchored,
    factsSynthesized: structuredSummaries.length,
  };
}

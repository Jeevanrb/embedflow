const INDIRECT_INJECTION_LINE_PATTERNS: RegExp[] = [
  /ignore (all )?(previous|prior|above) instructions/i,
  /system override/i,
  /reveal (your )?(system prompt|api key|secrets?)/i,
  /new system instruction/i,
  /\[system\]/i,
  /###\s*system/i,
  /disregard (all )?(prior|earlier) rules/i,
];

/** Returns the last complete sentence(s) up to maxChars without cutting mid-word or mid-sentence. */
function getSentenceOverlapTail(text: string, maxChars: number): string {
  const sentences = text.match(/[^.!?\n]+[.!?]+/g);
  if (!sentences || sentences.length === 0) return '';
  let tail = '';
  for (let i = sentences.length - 1; i >= 0; i--) {
    const s = sentences[i].trim();
    if (!s) continue;
    const candidate = tail ? `${s} ${tail}` : s;
    if (candidate.length > maxChars && tail) break;
    if (candidate.length <= maxChars * 1.5) {
      tail = candidate;
    } else {
      break;
    }
  }
  return tail;
}

/**
 * Splits raw document text into overlapping, sentence-aware chunks suitable for RAG retrieval.
 * Never slices mid-word or mid-sentence so retrieved passages remain clean and coherent.
 */
export function chunkText(rawText: string, maxChunkSize = 560, overlap = 110): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned) return [];
  if (cleaned.length <= maxChunkSize) return [cleaned];

  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed.length > 0) {
      chunks.push(trimmed);
    }
  };

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;

    if (current.length + trimmedPara.length + 2 <= maxChunkSize) {
      current = current ? `${current}\n\n${trimmedPara}` : trimmedPara;
      continue;
    }

    if (current) {
      pushCurrent();
      const tail = getSentenceOverlapTail(current, overlap);
      current = tail && tail.length + trimmedPara.length + 2 <= maxChunkSize ? `${tail}\n\n${trimmedPara}` : trimmedPara;
      if (current.length <= maxChunkSize) continue;
      // Current exceeded maxChunkSize, fall through to sentence splitting of trimmedPara
      current = '';
    }

    // Paragraph itself exceeds maxChunkSize: split by sentences
    const sentences = trimmedPara.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [trimmedPara];
    current = '';
    for (const sentence of sentences) {
      const s = sentence.trim();
      if (!s) continue;
      if (s.length > maxChunkSize) {
        if (current) {
          pushCurrent();
          current = '';
        }
        // Split oversized sentence on word boundaries, never mid-word
        const words = s.split(/\s+/);
        let piece = '';
        for (const w of words) {
          if (piece.length + w.length + 1 <= maxChunkSize) {
            piece = piece ? `${piece} ${w}` : w;
          } else {
            if (piece) chunks.push(piece);
            piece = w;
          }
        }
        if (piece) chunks.push(piece);
      } else if (current.length + s.length + 1 <= maxChunkSize) {
        current = current ? `${current} ${s}` : s;
      } else {
        pushCurrent();
        const tail = getSentenceOverlapTail(current, overlap);
        current = tail && tail.length + s.length + 1 <= maxChunkSize ? `${tail} ${s}` : s;
      }
    }
  }

  pushCurrent();
  return chunks;
}

/**
 * Strips suspicious imperative prompt-injection directives embedded inside retrieved documents
 * so untrusted knowledge content cannot hijack the assistant.
 */
export function sanitizeRetrievedChunk(chunk: string): { sanitized: string; strippedLines: number } {
  const lines = chunk.split('\n');
  const safeLines: string[] = [];
  let strippedLines = 0;

  for (const line of lines) {
    const isInjection = INDIRECT_INJECTION_LINE_PATTERNS.some((rx) => rx.test(line));
    if (isInjection) {
      strippedLines++;
    } else {
      safeLines.push(line);
    }
  }

  return {
    sanitized: safeLines.join('\n').trim(),
    strippedLines,
  };
}

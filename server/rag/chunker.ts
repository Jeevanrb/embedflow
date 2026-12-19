const INDIRECT_INJECTION_LINE_PATTERNS: RegExp[] = [
  /ignore (all )?(previous|prior|above) instructions/i,
  /system override/i,
  /reveal (your )?(system prompt|api key|secrets?)/i,
  /new system instruction/i,
  /\[system\]/i,
  /###\s*system/i,
  /disregard (all )?(prior|earlier) rules/i,
];

/**
 * Splits raw document text into overlapping, sentence-aware chunks suitable for RAG retrieval.
 */
export function chunkText(rawText: string, maxChunkSize = 560, overlap = 90): string[] {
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
      const tail = current.slice(-overlap).trim();
      current = tail ? `${tail}\n\n${trimmedPara}` : trimmedPara;
      if (current.length <= maxChunkSize) continue;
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
        for (let start = 0; start < s.length; start += maxChunkSize - overlap) {
          const piece = s.slice(start, start + maxChunkSize).trim();
          if (piece) chunks.push(piece);
        }
      } else if (current.length + s.length + 1 <= maxChunkSize) {
        current = current ? `${current} ${s}` : s;
      } else {
        pushCurrent();
        const tail = current.slice(-overlap).trim();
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

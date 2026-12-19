import path from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';

export interface ParsedFileResult {
  title: string;
  content: string;
  extension: string;
}

const ALLOWED_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.pdf']);

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function formatCsvToKnowledgeText(rawCsv: string): string {
  const lines = rawCsv
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';

  const headers = parseCsvLine(lines[0]);
  if (lines.length === 1) return headers.join(', ');

  const rows: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const pairs = headers
      .map((header, idx) => {
        const val = values[idx] ?? '';
        return val ? `${header}: ${val}` : '';
      })
      .filter(Boolean);
    if (pairs.length > 0) {
      rows.push(pairs.join('. ') + '.');
    }
  }
  return rows.join('\n');
}

function fallbackExtractSimplePdfText(buffer: Buffer): string {
  const latin = buffer.toString('latin1');
  const matches = latin.match(/\(([^()\\]{2,})\)\s*Tj/g) ?? [];
  const extracted = matches
    .map((m) => m.replace(/^\(/, '').replace(/\)\s*Tj$/, ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return extracted;
}

export async function parseUploadedKnowledgeFile(
  originalName: string,
  buffer: Buffer,
): Promise<ParsedFileResult> {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file type "${ext || 'unknown'}". Allowed formats: TXT, PDF, Markdown, CSV.`);
  }

  const baseTitle = path.basename(originalName, ext).trim() || 'Uploaded Document';

  if (ext === '.txt' || ext === '.md' || ext === '.markdown') {
    const text = buffer.toString('utf8').trim();
    if (!text) throw new Error('Uploaded file is empty.');
    return { title: baseTitle, content: text, extension: ext };
  }

  if (ext === '.csv') {
    const rawCsv = buffer.toString('utf8').trim();
    const formatted = formatCsvToKnowledgeText(rawCsv);
    if (!formatted) throw new Error('CSV file contains no readable rows.');
    return { title: baseTitle, content: formatted, extension: ext };
  }

  // PDF extraction using unpdf with lightweight fallback for minimal PDFs
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    const cleaned = (typeof text === 'string' ? text : '').trim();
    if (cleaned.length > 0) {
      return { title: baseTitle, content: cleaned, extension: ext };
    }
  } catch {
    // Fall through to simple PDF text stream parser
  }

  const fallbackText = fallbackExtractSimplePdfText(buffer);
  if (!fallbackText) {
    throw new Error('Could not extract readable text from this PDF file.');
  }
  return { title: baseTitle, content: fallbackText, extension: ext };
}

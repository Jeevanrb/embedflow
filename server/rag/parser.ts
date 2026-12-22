import crypto from 'node:crypto';
import path from 'node:path';
import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy, renderPageAsImage } from 'unpdf';
import * as XLSX from 'xlsx';
import { getPdfOcrLimits } from './limits';

export interface ExtractedSection {
  heading: string;
  level: number;
  location: string;
  text: string;
}

export interface ExtractedTable {
  title: string;
  location: string;
  headers: string[];
  rows: string[][];
}

export interface ParsedFileResult {
  title: string;
  content: string;
  extension: string;
  mimeType: string;
  contentHash: string;
  pageCount: number;
  headings: string[];
  tables: ExtractedTable[];
  links: string[];
  sections: ExtractedSection[];
  warnings: string[];
  ocrUsed: boolean;
  ocrConfidenceAvg?: number | null;
  pdfPagesProcessed?: number;
  ocrPagesProcessed?: number;
  failedPages?: Array<{ page: number; error: string }>;
  limitsReached?: string[];
}

export interface ParseKnowledgeFileOptions {
  maxPdfPages?: number;
  ocrConcurrency?: number;
  ocrBatchSize?: number;
  ocrTimeoutMs?: number;
  onProgress?: (info: {
    processedPages: number;
    totalPages: number;
    ocrPages: number;
    stage: string;
  }) => void;
}

const ALLOWED_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.html',
  '.htm',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
]);

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.csv': 'text/csv',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

const MAX_UNZIPPED_BYTES = 40 * 1024 * 1024; // 40 MB decompression bomb guard
const MAX_ZIP_ENTRIES = 2500;
const OCR_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);

function verifyFileSignature(ext: string, buffer: Buffer): void {
  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  // Block obvious executables (MZ PE header, ELF binary, Mach-O)
  if (
    (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) ||
    (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46)
  ) {
    throw new Error('Executable binary files are blocked for security.');
  }

  if (ext === '.pdf') {
    const head = buffer.subarray(0, 16).toString('latin1');
    if (!head.includes('%PDF')) {
      throw new Error('Invalid PDF file signature.');
    }
  } else if (ext === '.docx' || ext === '.xlsx' || ext === '.pptx') {
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error(`Invalid ${ext.toUpperCase()} archive signature.`);
    }
  } else if (ext === '.png') {
    if (buffer.length < 8 || buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4e || buffer[3] !== 0x47) {
      throw new Error('Invalid PNG image signature.');
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      throw new Error('Invalid JPEG image signature.');
    }
  }
}

async function loadZipSafely(buffer: Buffer): Promise<JSZip> {
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files);
  if (names.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive contains too many entries (${names.length} > ${MAX_ZIP_ENTRIES}).`);
  }

  let estimatedUnzipped = 0;
  for (const name of names) {
    const entry = zip.files[name];
    // Internal JSZip metadata holds uncompressedSize when available
    const meta = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
    if (meta && typeof meta.uncompressedSize === 'number') {
      estimatedUnzipped += meta.uncompressedSize;
      if (estimatedUnzipped > MAX_UNZIPPED_BYTES) {
        throw new Error('Archive exceeds maximum safe uncompressed size limit (decompression bomb protection).');
      }
    }
  }
  return zip;
}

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

function formatCsvToKnowledgeText(rawCsv: string, baseTitle: string): {
  content: string;
  tables: ExtractedTable[];
} {
  const lines = rawCsv
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { content: '', tables: [] };

  const headers = parseCsvLine(lines[0]);
  if (lines.length === 1) return { content: headers.join(', '), tables: [] };

  const formattedRows: string[] = [];
  const tableRows: string[][] = [];
  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    tableRows.push(values);
    const pairs = headers
      .map((header, idx) => {
        const val = values[idx] ?? '';
        return val ? `${header}: ${val}` : '';
      })
      .filter(Boolean);
    if (pairs.length > 0) {
      formattedRows.push(pairs.join('. ') + '.');
    }
  }

  return {
    content: formattedRows.join('\n'),
    tables: [{ title: baseTitle, location: 'CSV Rows 1-' + tableRows.length, headers, rows: tableRows.slice(0, 120) }],
  };
}

function fallbackExtractSimplePdfText(buffer: Buffer): string {
  const latin = buffer.toString('latin1');
  const matches = latin.match(/\(([^()\\]{2,})\)\s*Tj/g) ?? [];
  return matches
    .map((m) => m.replace(/^\(/, '').replace(/\)\s*Tj$/, ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractReadableBinaryText(buffer: Buffer): string {
  // Extracts both ASCII and UTF-16LE readable runs for legacy .doc / .ppt binary containers
  const utf8Runs = buffer
    .toString('latin1')
    .match(/[A-Za-z0-9][A-Za-z0-9\s.,;:'"!?()/%$€£₹\-–—&@#]{10,}/g) ?? [];
  const utf16Runs = buffer
    .toString('utf16le')
    .match(/[A-Za-z0-9][A-Za-z0-9\s.,;:'"!?()/%$€£₹\-–—&@#]{10,}/g) ?? [];

  const seen = new Set<string>();
  const lines: string[] = [];
  for (const run of [...utf8Runs, ...utf16Runs]) {
    const clean = run.replace(/\s+/g, ' ').trim();
    if (clean.length >= 12 && /[a-zA-Z]{3,}/.test(clean) && !seen.has(clean)) {
      seen.add(clean);
      lines.push(clean);
    }
  }
  return lines.join('\n');
}

function extractMarkdownSections(text: string): { headings: string[]; sections: ExtractedSection[] } {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const headings: string[] = [];
  const sections: ExtractedSection[] = [];
  let currentHeading = 'Overview';
  let currentLevel = 1;
  let buf: string[] = [];

  for (const line of lines) {
    const m = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (m) {
      if (buf.length > 0) {
        sections.push({
          heading: currentHeading,
          level: currentLevel,
          location: currentHeading,
          text: buf.join('\n').trim(),
        });
        buf = [];
      }
      currentLevel = m[1].length;
      currentHeading = m[2].trim();
      headings.push(currentHeading);
    } else if (line.trim()) {
      buf.push(line);
    }
  }
  if (buf.length > 0) {
    sections.push({
      heading: currentHeading,
      level: currentLevel,
      location: currentHeading,
      text: buf.join('\n').trim(),
    });
  }
  return { headings, sections };
}

function extractFromHtmlDocument(html: string, baseTitle: string): {
  title: string;
  content: string;
  headings: string[];
  tables: ExtractedTable[];
  links: string[];
  sections: ExtractedSection[];
} {
  const $ = cheerio.load(html);
  const links: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (href && /^https?:\/\//i.test(href) && links.length < 60) {
      links.push(href);
    }
  });

  $('script, style, noscript, iframe, svg').remove();

  const title = $('title').first().text().trim() || $('h1').first().text().trim() || baseTitle;
  const headings: string[] = [];
  $('h1, h2, h3, h4').each((_, el) => {
    const h = $(el).text().replace(/\s+/g, ' ').trim();
    if (h && headings.length < 80) headings.push(h);
  });

  const tables: ExtractedTable[] = [];
  const tableTextBlocks: string[] = [];
  $('table').each((tIdx, tbl) => {
    const headers: string[] = [];
    $(tbl)
      .find('thead th, tr:first-child th')
      .each((_, th) => {
        headers.push($(th).text().replace(/\s+/g, ' ').trim());
      });
    const rows: string[][] = [];
    $(tbl)
      .find('tbody tr, tr')
      .each((rIdx, tr) => {
        if (rIdx === 0 && headers.length > 0 && $(tr).find('th').length > 0) return;
        const cells: string[] = [];
        $(tr)
          .find('td, th')
          .each((_, td) => {
            cells.push($(td).text().replace(/\s+/g, ' ').trim());
          });
        if (cells.some(Boolean)) {
          rows.push(cells);
          if (headers.length > 0) {
            const pair = headers
              .map((h, i) => (cells[i] ? `${h}: ${cells[i]}` : ''))
              .filter(Boolean)
              .join('. ');
            if (pair) tableTextBlocks.push(pair + '.');
          } else {
            tableTextBlocks.push(cells.filter(Boolean).join(' | '));
          }
        }
      });
    if (rows.length > 0) {
      tables.push({
        title: `Table ${tIdx + 1}`,
        location: `Table ${tIdx + 1}`,
        headers,
        rows: rows.slice(0, 120),
      });
    }
  });

  const textBlocks: string[] = [];
  $('h1, h2, h3, h4, p, li').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (t.length >= 8) textBlocks.push(t);
  });

  const combined = Array.from(new Set([...textBlocks, ...tableTextBlocks])).join('\n\n').trim();
  const sections: ExtractedSection[] = headings.slice(0, 15).map((h, idx) => ({
    heading: h,
    level: 2,
    location: `Section ${idx + 1}: ${h}`,
    text: '',
  }));

  return {
    title: title.slice(0, 140),
    content: combined,
    headings,
    tables,
    links: Array.from(new Set(links)),
    sections,
  };
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function runLocalOcr(buffer: Buffer): Promise<{ text: string; confidence?: number; warnings: string[] }> {
  const warnings: string[] = [];
  try {
    const Tesseract = await import('tesseract.js');
    const createWorker = Tesseract.createWorker ?? Tesseract.default?.createWorker;
    if (!createWorker) {
      return { text: '', warnings: ['Local OCR worker is unavailable in this runtime.'] };
    }
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(buffer);
      const text = (result?.data?.text ?? '').replace(/\r\n/g, '\n').trim();
      const confidence = typeof result?.data?.confidence === 'number' ? result.data.confidence : undefined;
      if (!text) {
        warnings.push('OCR completed, but no readable text was detected in the image.');
      }
      return { text, confidence, warnings };
    } finally {
      await worker.terminate().catch(() => {});
    }
  } catch (err) {
    warnings.push(
      `OCR fallback warning: ${err instanceof Error ? err.message : 'Unable to run Tesseract OCR in this environment.'}`,
    );
    return { text: '', warnings };
  }
}

export async function parseUploadedKnowledgeFile(
  originalName: string,
  buffer: Buffer,
  options?: ParseKnowledgeFileOptions,
): Promise<ParsedFileResult> {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file type "${ext || 'unknown'}". Supported formats: PDF, DOC, DOCX, TXT, MD, XLS, XLSX, CSV, PPT, PPTX, HTML, JSON, PNG, JPG, WebP, BMP.`,
    );
  }

  verifyFileSignature(ext, buffer);
  const contentHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const mimeType = EXTENSION_MIME_MAP[ext] ?? 'application/octet-stream';
  const baseTitle = path.basename(originalName, ext).trim() || 'Uploaded Document';

  if (ext === '.txt' || ext === '.md' || ext === '.markdown') {
    const text = buffer.toString('utf8').trim();
    if (!text) throw new Error('Uploaded file is empty.');
    const { headings, sections } = extractMarkdownSections(text);
    return {
      title: baseTitle,
      content: text,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings,
      tables: [],
      links: [],
      sections,
      warnings: [],
      ocrUsed: false,
    };
  }

  if (ext === '.json') {
    const raw = buffer.toString('utf8').trim();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Uploaded JSON file is malformed.');
    }
    const lines: string[] = [];
    const walk = (node: unknown, prefix = '') => {
      if (node === null || node === undefined) return;
      if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
        lines.push(prefix ? `${prefix}: ${String(node)}` : String(node));
      } else if (Array.isArray(node)) {
        node.slice(0, 500).forEach((item, idx) => walk(item, prefix ? `${prefix}[${idx}]` : `Item ${idx + 1}`));
      } else if (typeof node === 'object') {
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
          walk(v, prefix ? `${prefix} > ${k}` : k);
        }
      }
    };
    walk(parsed);
    const content = lines.join('\n').trim();
    if (!content) throw new Error('JSON file contains no readable values.');
    return {
      title: baseTitle,
      content,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings: [],
      tables: [],
      links: [],
      sections: [{ heading: baseTitle, level: 1, location: 'JSON Root', text: content.slice(0, 2000) }],
      warnings: [],
      ocrUsed: false,
    };
  }

  if (ext === '.csv') {
    const rawCsv = buffer.toString('utf8').trim();
    const { content, tables } = formatCsvToKnowledgeText(rawCsv, baseTitle);
    if (!content) throw new Error('CSV file contains no readable rows.');
    return {
      title: baseTitle,
      content,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings: [],
      tables,
      links: [],
      sections: [{ heading: baseTitle, level: 1, location: 'CSV Table', text: content.slice(0, 2000) }],
      warnings: [],
      ocrUsed: false,
    };
  }

  if (ext === '.html' || ext === '.htm') {
    const html = buffer.toString('utf8');
    const extracted = extractFromHtmlDocument(html, baseTitle);
    if (!extracted.content) throw new Error('HTML file contains no readable text.');
    return {
      title: extracted.title,
      content: extracted.content,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings: extracted.headings,
      tables: extracted.tables,
      links: extracted.links,
      sections: extracted.sections,
      warnings: [],
      ocrUsed: false,
    };
  }

  if (ext === '.docx') {
    await loadZipSafely(buffer);
    const htmlResult = await mammoth.convertToHtml({ buffer });
    const extracted = extractFromHtmlDocument(htmlResult.value || '', baseTitle);
    let content = extracted.content;
    if (!content) {
      const rawText = await mammoth.extractRawText({ buffer });
      content = (rawText.value ?? '').trim();
    }
    if (!content) {
      throw new Error('Could not extract readable text from this DOCX document.');
    }
    const warnings = (htmlResult.messages ?? [])
      .filter((m) => m.type === 'warning')
      .slice(0, 5)
      .map((m) => m.message);
    return {
      title: baseTitle,
      content,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: Math.max(1, extracted.sections.length),
      headings: extracted.headings,
      tables: extracted.tables,
      links: extracted.links,
      sections: extracted.sections,
      warnings,
      ocrUsed: false,
    };
  }

  if (ext === '.doc') {
    const text = extractReadableBinaryText(buffer);
    if (text.length < 15) {
      throw new Error('Could not extract readable text from this legacy .doc binary. Convert to .docx or PDF for full fidelity.');
    }
    return {
      title: baseTitle,
      content: text,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings: [],
      tables: [],
      links: [],
      sections: [{ heading: baseTitle, level: 1, location: 'DOC Body', text: text.slice(0, 2000) }],
      warnings: ['Extracted via legacy .doc binary text recovery; .docx preserves richer table/heading structure.'],
      ocrUsed: false,
    };
  }

  if (ext === '.xlsx' || ext === '.xls') {
    if (ext === '.xlsx') {
      await loadZipSafely(buffer);
    }
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const sheetTexts: string[] = [];
    const tables: ExtractedTable[] = [];
    const sections: ExtractedSection[] = [];

    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
      const cleanRows = rows
        .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
        .filter((r) => r.some(Boolean));
      if (cleanRows.length === 0) continue;

      const headers = cleanRows[0];
      const dataRows = cleanRows.slice(1);
      const formattedLines: string[] = [];

      if (dataRows.length === 0) {
        formattedLines.push(headers.join(' | '));
      } else {
        dataRows.forEach((row, idx) => {
          const pairs = headers
            .map((h, cIdx) => {
              const val = row[cIdx] ?? '';
              return val ? `${h || `Col ${cIdx + 1}`}: ${val}` : '';
            })
            .filter(Boolean);
          if (pairs.length > 0) {
            formattedLines.push(`[${sheetName} Row ${idx + 2}] ${pairs.join('. ')}.`);
          }
        });
      }

      const block = `[Sheet: ${sheetName}]\n${formattedLines.join('\n')}`;
      sheetTexts.push(block);
      tables.push({
        title: sheetName,
        location: `Sheet "${sheetName}"`,
        headers,
        rows: dataRows.slice(0, 120),
      });
      sections.push({
        heading: sheetName,
        level: 1,
        location: `Sheet "${sheetName}"`,
        text: block.slice(0, 2000),
      });
    }

    const content = sheetTexts.join('\n\n').trim();
    if (!content) throw new Error('Spreadsheet contains no readable rows.');
    return {
      title: baseTitle,
      content,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: Math.max(1, wb.SheetNames.length),
      headings: wb.SheetNames,
      tables,
      links: [],
      sections,
      warnings: [],
      ocrUsed: false,
    };
  }

  if (ext === '.pptx') {
    const zip = await loadZipSafely(buffer);
    const slideNames = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
      .sort((a, b) => {
        const na = Number(/slide(\d+)\.xml/i.exec(a)?.[1] ?? 0);
        const nb = Number(/slide(\d+)\.xml/i.exec(b)?.[1] ?? 0);
        return na - nb;
      });

    const slidesText: string[] = [];
    const sections: ExtractedSection[] = [];
    const headings: string[] = [];

    for (let i = 0; i < slideNames.length; i++) {
      const xml = await zip.files[slideNames[i]].async('string');
      const runs = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
        .map((m) => decodeXmlEntities(m[1]).replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      const notePath = `ppt/notesSlides/notesSlide${i + 1}.xml`;
      let notesText = '';
      if (zip.files[notePath]) {
        const noteXml = await zip.files[notePath].async('string');
        const noteRuns = Array.from(noteXml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
          .map((m) => decodeXmlEntities(m[1]).replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        if (noteRuns.length > 0) notesText = `Notes: ${noteRuns.join(' ')}`;
      }

      if (runs.length > 0 || notesText) {
        const slideTitle = runs[0] || `Slide ${i + 1}`;
        headings.push(slideTitle);
        const body = `[Slide ${i + 1}: ${slideTitle}]\n${runs.join('\n')}${notesText ? `\n${notesText}` : ''}`;
        slidesText.push(body);
        sections.push({
          heading: slideTitle,
          level: 1,
          location: `Slide ${i + 1}`,
          text: body.slice(0, 2000),
        });
      }
    }

    const content = slidesText.join('\n\n').trim();
    if (!content) throw new Error('Presentation contains no readable slide text.');
    return {
      title: baseTitle,
      content,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: Math.max(1, slideNames.length),
      headings,
      tables: [],
      links: [],
      sections,
      warnings: [],
      ocrUsed: false,
    };
  }

  if (ext === '.ppt') {
    const text = extractReadableBinaryText(buffer);
    if (text.length < 15) {
      throw new Error('Could not extract readable text from this legacy .ppt binary. Save as .pptx or PDF for full slide extraction.');
    }
    return {
      title: baseTitle,
      content: text,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings: [],
      tables: [],
      links: [],
      sections: [{ heading: baseTitle, level: 1, location: 'PPT Body', text: text.slice(0, 2000) }],
      warnings: ['Extracted via legacy .ppt binary text recovery; .pptx preserves per-slide structure.'],
      ocrUsed: false,
    };
  }

  if (OCR_EXTENSIONS.has(ext)) {
    const ocr = await runLocalOcr(buffer);
    if (!ocr.text || ocr.text.length < 8) {
      throw new Error(ocr.warnings[0] || 'Could not recognize readable text from this image.');
    }
    return {
      title: baseTitle,
      content: ocr.text,
      extension: ext,
      mimeType,
      contentHash,
      pageCount: 1,
      headings: [],
      tables: [],
      links: [],
      sections: [{ heading: baseTitle, level: 1, location: 'OCR Image', text: ocr.text.slice(0, 2000) }],
      warnings: ocr.warnings,
      ocrUsed: true,
    };
  }

  // PDF extraction (page-preserving via unpdf, automatic scanned-PDF rendering + local Tesseract OCR, + fallback)
  const pdfLimits = getPdfOcrLimits({
    maxPdfPagesPerUpload: options?.maxPdfPages,
    maxConcurrentOcrPages: options?.ocrConcurrency,
    ocrBatchSize: options?.ocrBatchSize,
    ocrTimeoutMs: options?.ocrTimeoutMs,
  });
  const warnings: string[] = [];
  const limitsReached: string[] = [];
  const failedPages: Array<{ page: number; error: string }> = [];

  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const totalPdfPages = Math.max(1, pdf.numPages || 1);
    const pagesToProcessCount = Math.min(totalPdfPages, pdfLimits.maxPdfPagesPerUpload);
    if (totalPdfPages > pdfLimits.maxPdfPagesPerUpload) {
      limitsReached.push('max_pdf_pages');
      warnings.push(
        `PDF has ${totalPdfPages} pages; processed first ${pdfLimits.maxPdfPagesPerUpload} pages per configured resource limit.`,
      );
    }

    const pageResult = await extractText(pdf, { mergePages: false });
    const rawPages = pageResult.text as unknown as string | string[];
    const extractedPages = (Array.isArray(rawPages) ? rawPages : [rawPages])
      .slice(0, pagesToProcessCount)
      .map((p) => (typeof p === 'string' ? p.trim() : ''));

    while (extractedPages.length < pagesToProcessCount) {
      extractedPages.push('');
    }

    const pageOutputs: Array<{ pageNum: number; text: string; usedOcr: boolean; confidence?: number }> = [];
    const scannedPageNums: number[] = [];

    for (let i = 0; i < pagesToProcessCount; i++) {
      const pageNum = i + 1;
      const text = extractedPages[i] ?? '';
      if (text.length >= pdfLimits.minTextCharsPerPageForTextLayer) {
        pageOutputs.push({ pageNum, text, usedOcr: false });
      } else {
        scannedPageNums.push(pageNum);
        pageOutputs.push({ pageNum, text, usedOcr: false });
      }
    }

    let ocrPagesProcessed = 0;
    const ocrConfidences: number[] = [];

    if (scannedPageNums.length > 0) {
      const ocrStart = Date.now();
      warnings.push(
        `Detected ${scannedPageNums.length} scanned/low-text PDF page(s); running automatic local page rendering + Tesseract OCR.`,
      );

      for (let b = 0; b < scannedPageNums.length; b += pdfLimits.ocrBatchSize) {
        if (pdfLimits.ocrTimeoutMs > 0 && Date.now() - ocrStart >= pdfLimits.ocrTimeoutMs) {
          limitsReached.push('ocr_timeout');
          warnings.push(`OCR time limit (${Math.round(pdfLimits.ocrTimeoutMs / 1000)}s) reached; remaining pages skipped.`);
          break;
        }

        const batchNums = scannedPageNums.slice(b, b + pdfLimits.ocrBatchSize);
        for (let c = 0; c < batchNums.length; c += pdfLimits.maxConcurrentOcrPages) {
          if (pdfLimits.ocrTimeoutMs > 0 && Date.now() - ocrStart >= pdfLimits.ocrTimeoutMs) {
            limitsReached.push('ocr_timeout');
            break;
          }
          const slice = batchNums.slice(c, c + pdfLimits.maxConcurrentOcrPages);
          await Promise.all(
            slice.map(async (pageNum) => {
              try {
                const imgArrayBuf = await renderPageAsImage(new Uint8Array(buffer), pageNum, {
                  canvasImport: () => import('@napi-rs/canvas'),
                  scale: pdfLimits.renderScale,
                });
                const ocr = await runLocalOcr(Buffer.from(imgArrayBuf));
                ocrPagesProcessed += 1;
                if (typeof ocr.confidence === 'number') {
                  ocrConfidences.push(ocr.confidence);
                }
                const target = pageOutputs.find((p) => p.pageNum === pageNum);
                if (target) {
                  if (ocr.text.trim().length > target.text.length) {
                    target.text = ocr.text.trim();
                    target.usedOcr = true;
                    target.confidence = ocr.confidence;
                  }
                }
                if (ocr.warnings.length > 0) {
                  warnings.push(`Page ${pageNum} OCR: ${ocr.warnings[0]}`);
                }
              } catch (pageErr) {
                failedPages.push({
                  page: pageNum,
                  error: pageErr instanceof Error ? pageErr.message : 'PDF page render/OCR failed',
                });
              }
            }),
          );

          options?.onProgress?.({
            processedPages: pagesToProcessCount - scannedPageNums.length + ocrPagesProcessed,
            totalPages: pagesToProcessCount,
            ocrPages: ocrPagesProcessed,
            stage: `OCR page ${Math.min(scannedPageNums.length, ocrPagesProcessed)}/${scannedPageNums.length}`,
          });
        }
      }
    }

    const nonEmptyPages = pageOutputs.filter((p) => p.text.trim().length > 0);
    if (nonEmptyPages.length > 0) {
      const formatted = nonEmptyPages
        .map((p) =>
          p.usedOcr && typeof p.confidence === 'number'
            ? `[Page ${p.pageNum} · OCR ${Math.round(p.confidence)}%]\n${p.text}`
            : `[Page ${p.pageNum}]\n${p.text}`,
        )
        .join('\n\n');
      const ocrConfidenceAvg =
        ocrConfidences.length > 0
          ? Math.round((ocrConfidences.reduce((a, b) => a + b, 0) / ocrConfidences.length) * 10) / 10
          : null;

      return {
        title: baseTitle,
        content: formatted,
        extension: ext,
        mimeType,
        contentHash,
        pageCount: totalPdfPages,
        headings: [],
        tables: [],
        links: [],
        sections: nonEmptyPages.slice(0, 30).map((p) => ({
          heading: `Page ${p.pageNum}`,
          level: 1,
          location: `Page ${p.pageNum}`,
          text: p.text.slice(0, 1500),
        })),
        warnings,
        ocrUsed: ocrPagesProcessed > 0,
        ocrConfidenceAvg,
        pdfPagesProcessed: pagesToProcessCount,
        ocrPagesProcessed,
        failedPages,
        limitsReached,
      };
    }
    warnings.push('PDF produced no readable text even after page rendering and local OCR.');
  } catch {
    // Fall through to simple PDF text stream parser
  }

  const fallbackText = fallbackExtractSimplePdfText(buffer);
  if (!fallbackText) {
    throw new Error(
      warnings[0]
        ? `${warnings[0]} Please verify the PDF is not corrupted or password-protected.`
        : 'Could not extract readable text from this PDF file.',
    );
  }
  return {
    title: baseTitle,
    content: fallbackText,
    extension: ext,
    mimeType,
    contentHash,
    pageCount: 1,
    headings: [],
    tables: [],
    links: [],
    sections: [{ heading: baseTitle, level: 1, location: 'Page 1', text: fallbackText.slice(0, 1500) }],
    warnings,
    ocrUsed: false,
    ocrConfidenceAvg: null,
    pdfPagesProcessed: 1,
    ocrPagesProcessed: 0,
    failedPages,
    limitsReached,
  };
}

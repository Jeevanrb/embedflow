import fs from 'node:fs';
import path from 'node:path';

interface PdfLine {
  text: string;
  size: number;
  bold?: boolean;
  spacingAfter?: number;
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '\u2014' || ch === '\u2013') return '-';
      if (ch === '\u2018' || ch === '\u2019') return "'";
      if (ch === '\u201C' || ch === '\u201D') return '"';
      if (ch === '\u2022') return '*';
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildGuidePdf(sections: PdfLine[]): Buffer {
  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 50;
  const topY = 742;
  const bottomY = 55;

  const pages: string[] = [];
  let ops: string[] = [];
  let y = topY;

  const flushPage = () => {
    if (ops.length > 0) {
      pages.push(ops.join('\n'));
      ops = [];
    }
    y = topY;
  };

  for (const item of sections) {
    const maxChars = item.size >= 15 ? 60 : item.size >= 12 ? 75 : 86;
    const wrapped = item.text === '' ? [''] : wrapText(item.text, maxChars);
    const lineHeight = Math.round(item.size * 1.42);

    for (const line of wrapped) {
      if (y - lineHeight < bottomY) {
        flushPage();
      }
      if (line.trim().length > 0) {
        const font = item.bold ? '/F2' : '/F1';
        ops.push(`BT ${font} ${item.size} Tf ${marginX} ${y} Td (${escapePdfText(line)}) Tj ET`);
      }
      y -= lineHeight;
    }
    y -= item.spacingAfter ?? 4;
  }
  flushPage();

  const objects: string[] = [];
  const pageIds: number[] = [];
  let nextId = 3;
  const f1Id = nextId++;
  const f2Id = nextId++;

  for (const stream of pages) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);
    objects[pageId] = `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`;
    objects[contentId] = `${contentId} 0 obj << /Length ${Buffer.byteLength(stream, 'latin1')} >> stream\n${stream}\nendstream\nendobj\n`;
  }

  objects[1] = `1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n`;
  objects[2] = `2 0 obj << /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >> endobj\n`;
  objects[f1Id] = `${f1Id} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n`;
  objects[f2Id] = `${f2Id} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n`;

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets: number[] = [0];
  let pos = chunks[0].length;

  for (let id = 1; id < nextId; id++) {
    offsets[id] = pos;
    const buf = Buffer.from(objects[id], 'latin1');
    chunks.push(buf);
    pos += buf.length;
  }

  const xrefStart = pos;
  let xref = `xref\n0 ${nextId}\n0000000000 65535 f \n`;
  for (let id = 1; id < nextId; id++) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer << /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(chunks);
}

const GUIDE_LINES: PdfLine[] = [
  { text: 'EmbedFlow Knowledge Base Format Guide & Example', size: 18, bold: true, spacingAfter: 10 },
  { text: 'How to prepare high-accuracy knowledge for your EmbedFlow AI Chatbot', size: 11, spacingAfter: 12 },

  { text: '1. Supported Input Formats', size: 14, bold: true, spacingAfter: 6 },
  { text: '* Website URL Crawl: Enter your public HTTPS URL (supports static HTML & JavaScript SPAs).', size: 10.5 },
  { text: '* Documents: PDF (searchable & scanned image PDFs via auto-OCR), DOCX, DOC, TXT, Markdown.', size: 10.5 },
  { text: '* Spreadsheets & Tables: XLSX, XLS, CSV (first row is automatically used as column headers).', size: 10.5 },
  { text: '* Presentations & Structured Data: PPTX, PPT, HTML, JSON, and PNG/JPG/WebP scanned pages.', size: 10.5, spacingAfter: 10 },

  { text: '2. Best-Practice Formatting Rules for Maximum AI Precision', size: 14, bold: true, spacingAfter: 6 },
  { text: '1) Use Clear Section Headings (# Topic or bold titles) so the engine discovers topics automatically.', size: 10.5 },
  { text: '2) Group entity details using "Attribute: Value" lines (Name, Price, Warranty, Hours, Policy).', size: 10.5 },
  { text: '3) Always write complete self-contained sentences with exact numbers, units, and currencies.', size: 10.5 },
  { text: '4) Keep FAQ questions phrased naturally as visitors ask them, followed by direct 1-3 sentence answers.', size: 10.5 },
  { text: '5) Avoid contradictory prices or outdated dates across files; UKIE flags conflicts automatically.', size: 10.5, spacingAfter: 12 },

  { text: '3. Recommended Plain-Text / Markdown Template', size: 14, bold: true, spacingAfter: 6 },
  { text: '# [Category / Topic Name]', size: 10, bold: true },
  { text: 'Name: [Product or Service Name]', size: 10 },
  { text: 'Price: [Exact price + billing cycle or currency]', size: 10 },
  { text: 'Warranty / SLA: [Exact duration and terms]', size: 10 },
  { text: 'Details: [1-3 clear sentences explaining features, eligibility, or usage.]', size: 10, spacingAfter: 12 },

  { text: '4. Complete Example Knowledge Base (Copy-Paste Ready)', size: 14, bold: true, spacingAfter: 8 },

  { text: '# Company Overview & Support Hours', size: 12, bold: true, spacingAfter: 4 },
  { text: 'Company Name: Ridex Mobility', size: 10.5 },
  { text: 'Website: https://ridex-mobility.example.com', size: 10.5 },
  { text: 'Support Email: support@ridex-mobility.example.com', size: 10.5 },
  { text: 'Support Hours: Monday to Saturday, 9:00 AM to 7:00 PM IST.', size: 10.5 },
  { text: 'Headquarters: Bengaluru, India, with nationwide delivery across 28 states.', size: 10.5, spacingAfter: 8 },

  { text: '# Products & Pricing', size: 12, bold: true, spacingAfter: 4 },
  { text: 'Name: Ridex Urban X1 Electric Scooter', size: 10.5, bold: true },
  { text: 'Price: Rs. 89,990 (ex-showroom)', size: 10.5 },
  { text: 'Range: 115 km per full charge', size: 10.5 },
  { text: 'Charging Time: 4 hours from 0% to 100% using the included 750W home charger.', size: 10.5 },
  { text: 'Warranty: 3 years or 30,000 km on the lithium-ion battery pack and motor.', size: 10.5, spacingAfter: 6 },

  { text: 'Name: Ridex Pro Max Long-Range Scooter', size: 10.5, bold: true },
  { text: 'Price: Rs. 1,19,990 (ex-showroom)', size: 10.5 },
  { text: 'Range: 165 km per full charge', size: 10.5 },
  { text: 'Fast Charging: 0% to 80% in 65 minutes at any Ridex HyperCharge station.', size: 10.5 },
  { text: 'Warranty: 5 years or 50,000 km comprehensive battery warranty.', size: 10.5, spacingAfter: 8 },

  { text: '# Booking, Cancellation & Refund Policy', size: 12, bold: true, spacingAfter: 4 },
  { text: 'Booking Fee: Customers can reserve any Ridex scooter online with a refundable deposit of Rs. 999.', size: 10.5 },
  { text: 'Cancellation Policy: Cancellations made before vehicle dispatch receive a 100% refund within 5 business days.', size: 10.5 },
  { text: 'Test Rides: Free doorstep and showroom test rides are available 7 days a week by booking online.', size: 10.5, spacingAfter: 8 },

  { text: '# Frequently Asked Questions (FAQ)', size: 12, bold: true, spacingAfter: 4 },
  { text: 'Q: Do I need a driving license to ride the Ridex Urban X1?', size: 10.5, bold: true },
  { text: 'A: Yes, the Ridex Urban X1 has a top speed of 72 km/h, so a valid two-wheeler driving license and registration are required.', size: 10.5, spacingAfter: 4 },
  { text: 'Q: What happens if my battery fails during the warranty period?', size: 10.5, bold: true },
  { text: 'A: Any manufacturing defect or capacity drop below 70% within the warranty period is repaired or replaced free of charge at an authorized Ridex service center.', size: 10.5 },
];

const pdfBuffer = buildGuidePdf(GUIDE_LINES);
const publicOut = path.resolve(process.cwd(), 'public', 'EmbedFlow-Knowledge-Base-Guide.pdf');
fs.mkdirSync(path.dirname(publicOut), { recursive: true });
fs.writeFileSync(publicOut, pdfBuffer);

const artifactOut = path.resolve(
  'C:/Users/jeeva/.gemini/antigravity/brain/8f6e841c-baf1-4624-8e3a-1b69b7f8ff9b',
  'EmbedFlow-Knowledge-Base-Guide.pdf',
);
fs.writeFileSync(artifactOut, pdfBuffer);
console.log('Generated PDF:', publicOut, `(${pdfBuffer.length} bytes)`);

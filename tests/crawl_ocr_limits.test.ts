import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { createSecureBotApp } from '../server/app';
import { createDatabaseClient } from '../server/db';
import { crawlWebsiteAutonomously } from '../server/rag/crawler';
import { enqueueCrawlJob, enqueueFileUploadJob, recoverStaleJobs } from '../server/rag/jobRunner';
import { getCrawlerLimits, getPdfOcrLimits } from '../server/rag/limits';
import { normalizeKnowledgeForRag } from '../server/rag/normalizer';
import { parseUploadedKnowledgeFile } from '../server/rag/parser';

/** Builds a valid multi-page PDF with selectable text on every page. */
function buildMultiPageTextPdf(pages: string[]): Buffer {
  const objects: string[] = [];
  const pageIds: number[] = [];
  let nextId = 3;

  const fontId = nextId++;
  for (let i = 0; i < pages.length; i++) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);
    const safeText = pages[i].replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 14 Tf 50 720 Td (${safeText}) Tj ET`;
    objects[pageId] = `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`;
    objects[contentId] = `${contentId} 0 obj << /Length ${Buffer.byteLength(stream, 'latin1')} >> stream\n${stream}\nendstream\nendobj\n`;
  }

  objects[1] = `1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n`;
  objects[2] = `2 0 obj << /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >> endobj\n`;
  objects[fontId] = `${fontId} 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n`;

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

/** Builds a genuine image-only scanned PDF (zero text operators; JPEG raster page rendered via Canvas). */
function buildScannedImagePdf(pageLines: string[]): Buffer {
  const width = 900;
  const height = 360;
  const headerBuf = Buffer.from('%PDF-1.4\n', 'latin1');
  const bodyBuffers: Buffer[] = [headerBuf];
  const offsets: number[] = [0];
  let pos = headerBuf.length;

  const pushObj = (id: number, buf: Buffer) => {
    offsets[id] = pos;
    bodyBuffers.push(buf);
    pos += buf.length;
  };

  const pageIds: number[] = [];
  const objPayloads: Array<{ id: number; buf: Buffer }> = [];
  let nextId = 3;

  for (const text of pageLines) {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(text, 48, 180);
    const jpegBuf = canvas.toBuffer('image/jpeg', 92);

    const pageId = nextId++;
    const imgId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);

    const imgHeader = Buffer.from(
      `${imgId} 0 obj << /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuf.length} >> stream\n`,
      'latin1',
    );
    const imgFooter = Buffer.from('\nendstream\nendobj\n', 'latin1');
    objPayloads.push({ id: imgId, buf: Buffer.concat([imgHeader, jpegBuf, imgFooter]) });

    const stream = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q`;
    objPayloads.push({
      id: contentId,
      buf: Buffer.from(
        `${contentId} 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream\nendobj\n`,
        'latin1',
      ),
    });

    objPayloads.push({
      id: pageId,
      buf: Buffer.from(
        `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >> endobj\n`,
        'latin1',
      ),
    });
  }

  objPayloads.push({ id: 1, buf: Buffer.from('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n', 'latin1') });
  objPayloads.push({
    id: 2,
    buf: Buffer.from(
      `2 0 obj << /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >> endobj\n`,
      'latin1',
    ),
  });

  objPayloads.sort((a, b) => a.id - b.id);
  for (const item of objPayloads) {
    pushObj(item.id, item.buf);
  }

  const xrefStart = pos;
  let xref = `xref\n0 ${nextId}\n0000000000 65535 f \n`;
  for (let id = 1; id < nextId; id++) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer << /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  bodyBuffers.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(bodyBuffers);
}

test('Centralized resource limits match configured defaults without artificial crawl time limits', () => {
  const crawl = getCrawlerLimits();
  assert.equal(crawl.maxPagesPerWebsite, 50);
  assert.equal(crawl.maxCrawlDepth, 4);
  assert.equal(crawl.maxConcurrentBrowserPages, 2);
  assert.equal(crawl.pageNavigationTimeoutMs, 30_000);
  assert.equal(crawl.totalCrawlDurationMs, 0);
  assert.equal(crawl.maxRedirectsPerUrl, 5);
  assert.equal(crawl.maxExtractedContentBytesPerPage, 2 * 1024 * 1024);
  assert.equal(crawl.retryFailedPages, 1);

  const ocr = getPdfOcrLimits();
  assert.equal(ocr.maxPdfPagesPerUpload, 100);
  assert.equal(ocr.maxConcurrentOcrPages, 2);
  assert.equal(ocr.ocrTimeoutMs, 0);
});

test('Autonomous crawler handles static HTML, JS-rendered SPA, >20 page cap, and slow/broken pages', async () => {
  const server = http.createServer((req, res) => {
    const urlPath = req.url || '/';
    if (urlPath === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('User-agent: *\nDisallow: /private-admin\n');
      return;
    }
    if (urlPath === '/broken') {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal server error');
      return;
    }
    if (urlPath === '/slow') {
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<html><body><p>Very slow page</p></body></html>');
        }
      }, 6_000);
      return;
    }
    if (urlPath === '/spa') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<!doctype html><html><head><title>SPA Storefront</title></head><body>
        <div id="root"></div>
        <script>
          document.getElementById('root').innerHTML =
            '<h1>Dynamic React Pricing</h1><p>Enterprise Plan costs $299 per month with 99.99% SLA.</p>';
        </script>
      </body></html>`);
      return;
    }
    if (urlPath === '/') {
      const links = Array.from({ length: 24 }, (_, i) => `<a href="/page-${i + 1}">Page ${i + 1}</a>`).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<!doctype html><html><head><title>Home</title></head><body>
        <h1>Main Welcome Page</h1>
        <p>Static HTML overview of our platform features and guarantees.</p>
        <a href="/spa">SPA Pricing</a>
        <a href="/broken">Broken Page</a>
        <a href="/private-admin">Private Admin</a>
        ${links}
      </body></html>`);
      return;
    }
    const pageMatch = /^\/page-(\d+)$/.exec(urlPath);
    if (pageMatch) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<!doctype html><html><head><title>Catalog ${pageMatch[1]}</title></head><body>
        <h1>Catalog Item ${pageMatch[1]}</h1>
        <p>Detailed specification and warranty terms for catalog product number ${pageMatch[1]}.</p>
      </body></html>`);
      return;
    }
    res.writeHead(404).end('Not found');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const allowLocalTestUrl = async (raw: string) => new URL(raw);

  try {
    // 1) JS-rendered SPA test via Playwright (or fallback)
    const spaResult = await crawlWebsiteAutonomously(`${baseUrl}/spa`, {
      maxPages: 1,
      maxDepth: 0,
      enablePlaywright: true,
      validateUrlFn: allowLocalTestUrl,
    });
    assert.equal(spaResult.pages.length, 1);
    assert.match(spaResult.pages[0].content, /Enterprise Plan costs \$299 per month/);
    assert.equal(spaResult.jsRenderedPages, 1);

    // 2) >20 pages strict limit + robots.txt skip + broken page resilience
    const fullResult = await crawlWebsiteAutonomously(baseUrl, {
      maxPages: 20,
      maxDepth: 2,
      concurrency: 2,
      enablePlaywright: false, // fast deterministic static test for 25+ links
      validateUrlFn: allowLocalTestUrl,
    });
    assert.ok(fullResult.pages.length <= 20, `Expected <= 20 pages, got ${fullResult.pages.length}`);
    assert.equal(fullResult.pages.length, 20);
    assert.ok(fullResult.limitsReached.includes('max_pages'));
    assert.ok(fullResult.skippedPages.length > 0);
    assert.ok(fullResult.failedUrls.some((f) => f.url.endsWith('/broken')));

    // 3) Slow page timeout test
    const slowResult = await crawlWebsiteAutonomously(`${baseUrl}/slow`, {
      maxPages: 1,
      maxDepth: 0,
      pageTimeoutMs: 1_000,
      retryFailedPages: 0,
      enablePlaywright: false,
      validateUrlFn: allowLocalTestUrl,
    });
    assert.equal(slowResult.pages.length, 0);
    assert.equal(slowResult.failedUrls.length, 1);
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('PDF parser handles text PDFs, automatic scanned-PDF OCR, and strict page limits', async () => {
  // 1) Normal multi-page text PDF
  const textPdf = buildMultiPageTextPdf([
    'EmbedFlow Standard Plan costs $49 per month and includes 24/7 support.',
    'Refund policy allows full cancellation within 30 calendar days.',
  ]);
  const parsedText = await parseUploadedKnowledgeFile('pricing.pdf', textPdf);
  assert.equal(parsedText.ocrUsed, false);
  assert.equal(parsedText.pdfPagesProcessed, 2);
  assert.match(parsedText.content, /\[Page 1\]/);
  assert.match(parsedText.content, /\$49 per month/);
  assert.match(parsedText.content, /\[Page 2\]/);

  // 2) Scanned image-only PDF -> auto renders page to PNG + runs local Tesseract OCR
  const scannedPdf = buildScannedImagePdf(['WARRANTY COVERAGE IS 24 MONTHS']);
  const parsedScanned = await parseUploadedKnowledgeFile('scanned_warranty.pdf', scannedPdf);
  assert.equal(parsedScanned.ocrUsed, true);
  assert.equal(parsedScanned.ocrPagesProcessed, 1);
  assert.match(parsedScanned.content.toUpperCase(), /WARRANTY/);
  assert.match(parsedScanned.content, /24/);

  // 3) PDF exceeding configured page limit
  const fourPagePdf = buildMultiPageTextPdf([
    'Page one content for testing limits.',
    'Page two content for testing limits.',
    'Page three should be skipped by maxPdfPages.',
    'Page four should be skipped by maxPdfPages.',
  ]);
  const limited = await parseUploadedKnowledgeFile('large_manual.pdf', fourPagePdf, { maxPdfPages: 2 });
  assert.equal(limited.pdfPagesProcessed, 2);
  assert.equal(limited.pageCount, 4);
  assert.ok(limited.limitsReached?.includes('max_pdf_pages'));
  assert.doesNotMatch(limited.content, /Page three/);
});

test('Simultaneous background jobs, worker crash recovery, responsive chat, and binary widget avatar logo', async () => {
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const db = await createDatabaseClient({ sqlitePath: ':memory:' });
  const app = createSecureBotApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO owners (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)`,
      ['u_1', 'c1@test.local', 'Client 1', 'hash', now],
    );
    await db.run(
      `INSERT INTO websites (id, owner_id, name, url, widget_id, owner_api_key_hash, owner_api_key_prefix, allowed_origins, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['w_1', 'u_1', 'Logo Store', 'https://logostore.test', 'pub_logo_test', 'hash1', 'sb_', '["*"]', now, now],
    );
    await db.run(
      `INSERT INTO websites (id, owner_id, name, url, widget_id, owner_api_key_hash, owner_api_key_prefix, allowed_origins, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['w_2', 'u_1', 'Second Store', 'https://second.test', 'pub_second_test', 'hash2', 'sb_', '["*"]', now, now],
    );

    // 1x1 valid PNG data URL for custom logo test
    const tinyPngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await db.run(
      `INSERT INTO chatbot_configs (website_id, bot_name, welcome_message, brand_color, avatar_id, custom_avatar_url, ai_provider, model, temperature, security_strictness, flag_threshold, block_threshold, system_instructions, updated_at)
       VALUES (?, 'LogoBot', 'Hi!', '#2563EB', 'astra-orb', ?, 'knowledge_only', 'local-extractive-rag', 0.2, 'balanced', 0.45, 0.72, 'Be helpful.', ?)`,
      ['w_1', tinyPngDataUrl, now],
    );

    // 1) Verify binary avatar endpoint + widget config customAvatarUrl
    const cfgRes = await fetch(`${baseUrl}/api/widget/config/pub_logo_test`);
    assert.equal(cfgRes.status, 200);
    const cfgData = (await cfgRes.json()) as { customAvatarUrl: string | null };
    assert.ok(cfgData.customAvatarUrl);

    const avatarRes = await fetch(`${baseUrl}/api/widget/avatar/pub_logo_test`);
    assert.equal(avatarRes.status, 200);
    assert.equal(avatarRes.headers.get('content-type'), 'image/png');
    const avatarBytes = Buffer.from(await avatarRes.arrayBuffer());
    assert.equal(avatarBytes.subarray(0, 4).toString('hex'), '89504e47'); // PNG signature

    // 2) Simulate crashed worker job recovery
    const staleDate = new Date(Date.now() - 20 * 60_000).toISOString();
    await db.run(
      `INSERT INTO knowledge_jobs (id, website_id, job_type, target_ref, status, stage, progress_pct, created_at, updated_at)
       VALUES ('job_stale', 'w_1', 'autonomous_crawl', 'https://stale.test', 'processing', 'Crawling', 40, ?, ?)`,
      [staleDate, staleDate],
    );
    const recovered = await recoverStaleJobs(db);
    assert.equal(recovered, 1);
    const staleRow = await db.get<{ status: string }>('SELECT status FROM knowledge_jobs WHERE id = ?', ['job_stale']);
    assert.equal(staleRow?.status, 'failed');

    // 3) Enqueue simultaneous background jobs for two tenants while verifying chat stays responsive
    const textPdf = buildMultiPageTextPdf(['Tenant One SKU-101 costs $150.']);
    const textPdf2 = buildMultiPageTextPdf(['Tenant Two SKU-202 costs $990.']);
    const [job1, job2] = await Promise.all([
      enqueueFileUploadJob(db, 'w_1', { originalName: 't1.pdf', bufferBase64: textPdf.toString('base64') }),
      enqueueFileUploadJob(db, 'w_2', { originalName: 't2.pdf', bufferBase64: textPdf2.toString('base64') }),
    ]);

    // Idempotent crawl enqueue returns same jobId
    const crawlA = await enqueueCrawlJob(db, 'w_1', { url: 'http://127.0.0.1:9/unreachable' });
    const crawlB = await enqueueCrawlJob(db, 'w_1', { url: 'http://127.0.0.1:9/unreachable' });
    assert.equal(crawlA.jobId, crawlB.jobId);
    assert.equal(crawlB.reused, true);

    // Normal chatbot request remains responsive while background jobs execute
    const chatRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: 'Hello there' }),
    });
    assert.equal(chatRes.status, 200);

    // Wait for both PDF jobs to finish
    for (let i = 0; i < 40; i++) {
      const r1 = await db.get<{ status: string }>('SELECT status FROM knowledge_jobs WHERE id = ?', [job1.jobId]);
      const r2 = await db.get<{ status: string }>('SELECT status FROM knowledge_jobs WHERE id = ?', [job2.jobId]);
      if (r1?.status === 'completed' && r2?.status === 'completed') break;
      await new Promise((r) => setTimeout(r, 150));
    }

    const r1Done = await db.get<{ status: string }>('SELECT status FROM knowledge_jobs WHERE id = ?', [job1.jobId]);
    const r2Done = await db.get<{ status: string }>('SELECT status FROM knowledge_jobs WHERE id = ?', [job2.jobId]);
    assert.equal(r1Done?.status, 'completed');
    assert.equal(r2Done?.status, 'completed');

    // Verify tenant isolation on w_1 vs w_2
    const w1Chat = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: 'What is SKU-202?' }),
    });
    const w1Data = (await w1Chat.json()) as { reply: string };
    assert.doesNotMatch(w1Data.reply, /\$990/);

    // Verify farewell & sentiment-aware replies ("bye", "I'm leaving", frustration)
    const byeRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: "Thanks, I'm leaving now, bye!" }),
    });
    const byeData = (await byeRes.json()) as { reply: string };
    assert.match(byeData.reply, /goodbye|take care|return anytime/i);

    const frustratedRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: 'I am frustrated, this is not working' }),
    });
    const frustratedData = (await frustratedRes.json()) as { reply: string };
    assert.match(frustratedData.reply, /frustrating|help/i);

    // Verify Pause & Resume service behavior
    await db.run(`UPDATE websites SET service_status = 'paused' WHERE id = 'w_1'`);
    const pausedRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: 'What is SKU-101?' }),
    });
    const pausedData = (await pausedRes.json()) as { reply: string; paused?: boolean };
    assert.equal(pausedData.paused, true);
    assert.match(pausedData.reply, /paused for maintenance/i);

    await db.run(`UPDATE websites SET service_status = 'active' WHERE id = 'w_1'`);
    const resumedRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: 'What is SKU-101?' }),
    });
    const resumedData = (await resumedRes.json()) as { reply: string; paused?: boolean };
    assert.notEqual(resumedData.paused, true);
    assert.match(resumedData.reply, /\$150/);

    // Verify widget.js scopes SVG IDs separately for launcher & header AND isolates keyboard events
    const widgetJsRes = await fetch(`${baseUrl}/widget.js`);
    const widgetJs = await widgetJsRes.text();
    assert.match(widgetJs, /getAvatarSvg\(DEFAULT_AVATAR, 'launcher'\)/);
    assert.match(widgetJs, /getAvatarSvg\(DEFAULT_AVATAR, 'header'\)/);
    assert.match(widgetJs, /stopHostKeyLeak/);

    // Verify zero-lag local normalizer converts messy unformatted text into structured RAG-ready knowledge
    const messyInput = `
      ---
      Page 1 of 2
      Name: Ridex Urban X1
      It costs Rs. 89,990 and
      includes a 3 year battery warranty.
    `;
    const normalized = normalizeKnowledgeForRag('Ridex Brochure', messyInput);
    assert.match(normalized.normalizedContent, /Ridex Urban X1 costs Rs\. 89,990 and includes a 3 year battery warranty\./);
    assert.match(normalized.normalizedContent, /\[Structured Knowledge Summary\]/);
    assert.ok(normalized.factsSynthesized >= 1);

    // Verify mixed-topic knowledge returns ONLY the clean relevant answer (never adjacent monitor specs or truncated words)
    const mixedDoc = `
      Items must be in original condition with original packaging, warranty cards, and invoice. Free doorstep pickup is arranged.
      Q: What are the delivery timelines and shipping charges? A: Standard delivery takes 2 to 4 business days across India. Express next-day delivery is available in major cities.

      Quantum Mini-LED Specification Details
      Display: 55-inch 4K UHD (3840 x 2160), 1000R Curvature, Quantum Mini-LED Matte Display.
      Refresh Rate: 165Hz with 1ms GtG response time and AMD FreeSync Premium Pro.
    `;
    const { ingestKnowledgeDocument } = await import('../server/rag/retriever');
    const mixedNorm = normalizeKnowledgeForRag('Store FAQ & Catalog', mixedDoc);
    await ingestKnowledgeDocument(db, {
      websiteId: 'w_1',
      title: 'Store FAQ & Catalog',
      sourceType: 'manual',
      sourceRef: 'manual',
      content: mixedNorm.normalizedContent,
    });
    const deliveryRes = await fetch(`${baseUrl}/api/widget/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId: 'pub_logo_test', sessionId: 'sess_live', message: 'what is the minimum time to delivery' }),
    });
    const deliveryData = (await deliveryRes.json()) as { reply: string };
    assert.match(deliveryData.reply, /Standard delivery takes 2 to 4 business days|Express next-day delivery/i);
    assert.doesNotMatch(deliveryData.reply, /Quantum Mini-LED|165Hz|original packaging/i);
    assert.doesNotMatch(deliveryData.reply, /knowledge base|kbase|source/i);

    // Verify CSS/Tailwind noise is stripped cleanly and product copy answers accurately
    const messySpa = `
      5 text-emerald-600 animate-pulse Animated Flow Walkthrough
      absolute -top-1 -right-1 w-5 h-5 bg-blue-600 text-white text-[11px] font-bold rounded-full flex items-center justify-center shadow-xs animate-scale-in
      Apple MacBook Pro 14" (M3 Pro, 18GB, 512GB SSD) - Space Black.
      from-blue-600 to-indigo-600 Apple M3 Pro (11-core CPU, 14-core GPU, 16-core Neural Engine) :\`18GB Unified Memory with 150GB/s bandwidth\`,Storage:\`512GB High-Speed PCIe NVMe SSD\`, Up to 18 hours battery.
    `;
    const cleanSpaNorm = normalizeKnowledgeForRag('Store Catalog', messySpa);
    assert.doesNotMatch(cleanSpaNorm.normalizedContent, /text-emerald-600|animate-pulse|bg-blue-600|rounded-full|from-blue-600/);
    assert.doesNotMatch(cleanSpaNorm.normalizedContent, /`/);
    assert.match(cleanSpaNorm.normalizedContent, /Apple MacBook Pro 14/);

    // Verify admin login works cleanly with whitespace/case variations from any client
    const prevAdminEmail = process.env.ADMIN_EMAIL;
    const prevAdminPass = process.env.ADMIN_PASSWORD;
    process.env.ADMIN_EMAIL = 'admin-check@embedflow.test';
    process.env.ADMIN_PASSWORD = 'SecretPass@123';
    try {
      const adminRes = await fetch(`${baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: '  ADMIN-CHECK@embedflow.test ', password: ' SecretPass@123  ' }),
      });
      assert.equal(adminRes.status, 200);
      const adminJson = (await adminRes.json()) as { token: string };
      assert.ok(adminJson.token);
    } finally {
      if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
      else process.env.ADMIN_EMAIL = prevAdminEmail;
      if (prevAdminPass === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = prevAdminPass;
    }
  } finally {
    server.closeAllConnections?.();
    server.close();
    if (prevDbUrl !== undefined) {
      process.env.DATABASE_URL = prevDbUrl;
    }
  }
});

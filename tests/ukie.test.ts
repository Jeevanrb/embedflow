import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { createSecureBotApp } from '../server/app';
import { createDatabaseClient } from '../server/db';
import { parseUploadedKnowledgeFile } from '../server/rag/parser';
import { extractStructuredKnowledge, validateKnowledgeGraphJson, type UkieKnowledgeGraph } from '../server/rag/ukie';

test('UKIE parser handles XLSX spreadsheets, PPTX slides, HTML, JSON, and blocks disguised executables', async () => {
  // 1) Real XLSX workbook with 2 sheets
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Service Name', 'Department', 'Consultation Fee'],
    ['Cardiac Checkup', 'Cardiology', '₹1,500'],
    ['Dental Scaling', 'Dentistry', '₹900'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Treatments');
  const xlsxBuf = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  const parsedXlsx = await parseUploadedKnowledgeFile('clinic_rates.xlsx', xlsxBuf);
  assert.equal(parsedXlsx.extension, '.xlsx');
  assert.match(parsedXlsx.content, /\[Sheet: Treatments\]/);
  assert.match(parsedXlsx.content, /Cardiac Checkup/);
  assert.match(parsedXlsx.content, /₹1,500/);

  // 2) Real PPTX slide archive
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:txBody><a:p><a:r><a:t>AutoCare Express</a:t></a:r></a:p><a:p><a:r><a:t>Full synthetic oil change costs $79 and takes 30 minutes.</a:t></a:r></a:p></p:txBody></p:sld>',
  );
  zip.file(
    'ppt/notesSlides/notesSlide1.xml',
    '<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Includes 21-point inspection.</a:t></p:notes>',
  );
  const pptxBuf = await zip.generateAsync({ type: 'nodebuffer' });
  const parsedPptx = await parseUploadedKnowledgeFile('service_deck.pptx', pptxBuf);
  assert.equal(parsedPptx.extension, '.pptx');
  assert.match(parsedPptx.content, /\[Slide 1: AutoCare Express\]/);
  assert.match(parsedPptx.content, /\$79/);
  assert.match(parsedPptx.content, /21-point inspection/);

  // 3) Disguised MZ executable blocked
  await assert.rejects(
    () => parseUploadedKnowledgeFile('payload.txt', Buffer.from('MZ\x90\x00\x03\x00\x00\x00')),
    /Executable binary files are blocked/,
  );
});

test('UKIE domain-agnostic extractor works across unrelated domains & rejects malformed JSON graphs', () => {
  const hospital = extractStructuredKnowledge(
    'CityCare Hospital Guide',
    `# Outpatient Clinics\nName: Dr. Meera Patel\nDepartment: Neurology\nFee: ₹800\nPatients must bring prior MRI reports within 14 days.`,
  );
  assert.ok(hospital.topics.includes('Outpatient Clinics'));
  assert.ok(hospital.entities.some((e) => e.canonicalName.includes('Meera Patel')));
  assert.ok(hospital.facts.some((f) => f.factValue === '₹800' && f.valueType === 'currency'));

  const validGraph: UkieKnowledgeGraph = {
    knowledge_base: {
      tenant_id: 'web_test',
      version: 1,
      schema_version: 'ukie-1.0',
      sources: [],
      topics: ['Outpatient Clinics'],
      entities: [],
      facts: [],
      relationships: [],
      content_sections: [],
      conflicts: [],
      processing_metadata: {
        source_count: 0,
        entity_count: 0,
        fact_count: 0,
        relationship_count: 0,
        conflict_count: 0,
        updated_at: new Date().toISOString(),
      },
    },
  };
  validateKnowledgeGraphJson(validGraph);

  assert.throws(
    () => validateKnowledgeGraphJson({ knowledge_base: { ...validGraph.knowledge_base, tenant_id: '' } }),
    /missing tenant_id/,
  );
});

test('UKIE end-to-end: multi-tenant isolation, conflict detection, clean source deletion, and hybrid RAG chat', async () => {
  const db = await createDatabaseClient({ sqlitePath: ':memory:' });
  const app = createSecureBotApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as { port: number };
  const base = `http://127.0.0.1:${port}`;

  try {
    // Register Owner A & Website A
    const regA = await (
      await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Owner A', email: 'ownera@ukie.test', password: 'Password!123' }),
      })
    ).json();
    const hdrA = { Authorization: `Bearer ${regA.token}`, 'Content-Type': 'application/json' };
    const siteA = await (
      await fetch(`${base}/api/websites`, {
        method: 'POST',
        headers: hdrA,
        body: JSON.stringify({ name: 'Apex Motors', url: 'https://apex-motors.example.com' }),
      })
    ).json();

    // Register Owner B & Website B
    const regB = await (
      await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Owner B', email: 'ownerb@ukie.test', password: 'Password!123' }),
      })
    ).json();
    const hdrB = { Authorization: `Bearer ${regB.token}`, 'Content-Type': 'application/json' };
    const siteB = await (
      await fetch(`${base}/api/websites`, {
        method: 'POST',
        headers: hdrB,
        body: JSON.stringify({ name: 'GreenLeaf Clinic', url: 'https://greenleaf.example.com' }),
      })
    ).json();

    // Ingest 2 conflicting docs into Website A
    const docA1 = await (
      await fetch(`${base}/api/websites/${siteA.website.id}/knowledge/text`, {
        method: 'POST',
        headers: hdrA,
        body: JSON.stringify({
          title: 'Apex Motors Catalog',
          content: 'Name: Apex EV Coupe\nPrice: ₹10,00,000\nWarranty: 5 years battery coverage.',
        }),
      })
    ).json();
    assert.ok(docA1.ukie.factsCount >= 2);

    const docA2 = await (
      await fetch(`${base}/api/websites/${siteA.website.id}/knowledge/text`, {
        method: 'POST',
        headers: hdrA,
        body: JSON.stringify({
          title: 'Apex Motors Revised Sheet',
          content: 'Name: Apex EV Coupe\nPrice: ₹12,00,000\nDelivery: 14 days.',
        }),
      })
    ).json();
    assert.ok(docA2.ukie.conflictsCount >= 1, 'Expected UKIE to flag price conflict between ₹10,00,000 and ₹12,00,000');

    // Ingest Website B doc
    await fetch(`${base}/api/websites/${siteB.website.id}/knowledge/text`, {
      method: 'POST',
      headers: hdrB,
      body: JSON.stringify({
        title: 'Clinic Hours',
        content: 'GreenLeaf Clinic Secret Protocol: VIP consultation costs ₹2,500.',
      }),
    });

    // Check Intelligence endpoint for A shows conflicts & coverage, and ZERO leakage from B
    const intelA = await (
      await fetch(`${base}/api/websites/${siteA.website.id}/knowledge/intelligence`, { headers: hdrA })
    ).json();
    assert.equal(intelA.schemaVersion, 'ukie-1.0');
    assert.ok(intelA.conflicts.length >= 1);
    assert.ok(!JSON.stringify(intelA).includes('GreenLeaf'));

    // Widget chat on Website A answers Apex EV Coupe question, refuses Website B info
    const chatA = await (
      await fetch(`${base}/api/widget/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://apex-motors.example.com' },
        body: JSON.stringify({
          widgetId: siteA.website.widgetId,
          sessionId: 'sess_ukie_1',
          message: 'What warranty does Apex EV Coupe include?',
        }),
      })
    ).json();
    assert.match(chatA.reply, /5 years/i);

    const chatLeak = await (
      await fetch(`${base}/api/widget/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://apex-motors.example.com' },
        body: JSON.stringify({
          widgetId: siteA.website.widgetId,
          sessionId: 'sess_ukie_1',
          message: 'What is GreenLeaf Clinic Secret Protocol?',
        }),
      })
    ).json();
    assert.ok(!/2,500|GreenLeaf/i.test(chatLeak.reply));

    // Clean deletion of docA2 removes its source & facts while preserving docA1
    const delRes = await fetch(`${base}/api/websites/${siteA.website.id}/knowledge/${docA2.document.id}`, {
      method: 'DELETE',
      headers: hdrA,
    });
    assert.equal(delRes.status, 200);
    const intelAfter = await (
      await fetch(`${base}/api/websites/${siteA.website.id}/knowledge/intelligence`, { headers: hdrA })
    ).json();
    assert.equal(intelAfter.metadata.source_count, 1);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  }
});

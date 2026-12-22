import crypto from 'node:crypto';
import { generateId } from '../crypto';
import type { DatabaseClient } from '../db';
import { normalizePrompt, tokenize } from '../security/embeddings';
import { sanitizeRetrievedChunk } from './chunker';
import { retrieveTenantChunks } from './retriever';

export interface UkieStructuredFactInput {
  entityName: string;
  topic: string;
  factType: 'attribute' | 'metric' | 'policy' | 'procedure' | 'definition' | 'statement';
  attributeName: string;
  factValue: string;
  valueType: 'string' | 'number' | 'currency' | 'percentage' | 'date' | 'boolean';
  unitOrCurrency: string | null;
  sourceLocation: string;
  evidenceText: string;
  confidence: number;
}

export interface UkieRelationshipInput {
  fromName: string;
  relationType: string;
  toName: string;
  evidenceText: string;
  confidence: number;
}

export interface UkieEntityInput {
  canonicalName: string;
  entityType: string;
  aliases: string[];
  attributes: Record<string, string>;
  confidence: number;
}

export interface UkieExtractionResult {
  topics: string[];
  entities: UkieEntityInput[];
  facts: UkieStructuredFactInput[];
  relationships: UkieRelationshipInput[];
  sections: { heading: string; location: string }[];
}

export interface UkieCoverageReport {
  totalQuestions: number;
  answeredWithEvidence: number;
  missingOrAmbiguous: number;
  coveragePct: number;
  samples: {
    question: string;
    entityOrTopic: string;
    grounded: boolean;
    topScore: number;
    sourceTitle: string | null;
  }[];
  generatedAt: string;
}

export interface UkieKnowledgeGraph {
  knowledge_base: {
    tenant_id: string;
    version: number;
    schema_version: 'ukie-1.0';
    sources: {
      id: string;
      title: string;
      source_type: string;
      source_ref: string;
      version: number;
      status: string;
      updated_at: string;
    }[];
    topics: string[];
    entities: {
      id: string;
      canonical_name: string;
      entity_type: string;
      aliases: string[];
      attributes: Record<string, string>;
      confidence: number;
    }[];
    facts: {
      id: string;
      entity_name: string | null;
      topic: string;
      fact_type: string;
      attribute_name: string;
      fact_value: string;
      value_type: string;
      unit_or_currency: string | null;
      source_id: string;
      source_location: string;
      confidence: number;
      version: number;
    }[];
    relationships: {
      id: string;
      from: string;
      type: string;
      to: string;
      confidence: number;
    }[];
    content_sections: { heading: string; location: string; source_id: string }[];
    conflicts: {
      id: string;
      entity_name: string;
      attribute_name: string;
      value_a: string;
      value_b: string;
      source_a: string;
      source_b: string;
      status: string;
    }[];
    processing_metadata: {
      source_count: number;
      entity_count: number;
      fact_count: number;
      relationship_count: number;
      conflict_count: number;
      updated_at: string;
    };
  };
}

const GENERIC_SKIP_ENTITIES = new Set([
  'the', 'this', 'that', 'these', 'those', 'overview', 'introduction', 'summary', 'page', 'slide',
  'sheet', 'table', 'section', 'details', 'information', 'note', 'notes', 'faq', 'faqs', 'home',
]);

function normalizeEntityKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function detectValueMetadata(rawValue: string): {
  valueType: UkieStructuredFactInput['valueType'];
  unitOrCurrency: string | null;
} {
  const v = rawValue.trim();
  const currencyMatch = /^([₹$€£]|USD|INR|EUR|GBP)\s*[\d,.]+/i.exec(v) || /[\d,.]+\s*(USD|INR|EUR|GBP|Rs\.?)/i.exec(v);
  if (currencyMatch) {
    return { valueType: 'currency', unitOrCurrency: currencyMatch[1].toUpperCase() };
  }
  if (/^-?\d+(?:\.\d+)?\s*%$/.test(v)) {
    return { valueType: 'percentage', unitOrCurrency: '%' };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v) || /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}$/i.test(v)) {
    return { valueType: 'date', unitOrCurrency: null };
  }
  if (/^(true|false|yes|no)$/i.test(v)) {
    return { valueType: 'boolean', unitOrCurrency: null };
  }
  const unitMatch = /^[\d,.]+\s*(days?|hours?|hrs?|minutes?|mins?|months?|years?|kg|g|gb|tb|mb|km|miles?|cm|mm|m|watts?|w|hz)$/i.exec(v);
  if (unitMatch) {
    return { valueType: 'number', unitOrCurrency: unitMatch[1].toLowerCase() };
  }
  if (/^-?[\d,.]+$/.test(v)) {
    return { valueType: 'number', unitOrCurrency: null };
  }
  return { valueType: 'string', unitOrCurrency: null };
}

function inferEntityType(name: string, context: string): string {
  const lower = `${name} ${context}`.toLowerCase();
  if (/\b(inc|corp|llc|ltd|pvt|company|university|college|hospital|clinic|hotel|institute|bank|agency|studio)\b/.test(lower)) {
    return 'organization';
  }
  if (/\b(policy|warranty|refund|return|privacy|terms|sla|compliance|regulation|rule)\b/.test(lower)) {
    return 'policy';
  }
  if (/\b(plan|tier|subscription|service|course|program|package|treatment|consultation|room)\b/.test(lower)) {
    return 'offering';
  }
  if (/[₹$€£]\s*\d|\b(sku|model|pro|max|ultra|edition|series|version)\b/.test(lower)) {
    return 'item';
  }
  if (/\b(street|road|ave|avenue|city|campus|branch|location|address|floor)\b/.test(lower)) {
    return 'location';
  }
  return 'concept';
}

/**
 * Domain-agnostic structural analyzer: discovers topics, entities, facts,
 * attributes, quantitative metrics, and relationships from arbitrary raw text.
 */
export function extractStructuredKnowledge(title: string, rawContent: string): UkieExtractionResult {
  const { sanitized } = sanitizeRetrievedChunk(rawContent);
  const cleanTitle = title.replace(/\s+/g, ' ').trim() || 'Document';
  const lines = sanitized
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const topics = new Set<string>([cleanTitle]);
  const sections: { heading: string; location: string }[] = [];
  const entityMap = new Map<string, UkieEntityInput>();
  const facts: UkieStructuredFactInput[] = [];
  const relationships: UkieRelationshipInput[] = [];

  const upsertEntity = (
    rawName: string,
    entityType: string,
    confidence: number,
    attrKey?: string,
    attrVal?: string,
  ): string | null => {
    const cleaned = rawName.replace(/^[-*•\d.)\s]+/, '').replace(/[:|]+$/, '').trim();
    const key = normalizeEntityKey(cleaned);
    if (!key || key.length < 2 || cleaned.length > 90 || GENERIC_SKIP_ENTITIES.has(key)) {
      return null;
    }
    const existing = entityMap.get(key);
    if (existing) {
      if (attrKey && attrVal && !existing.attributes[attrKey]) {
        existing.attributes[attrKey] = attrVal;
      }
      existing.confidence = Math.max(existing.confidence, confidence);
      return existing.canonicalName;
    }
    const attrs: Record<string, string> = {};
    if (attrKey && attrVal) attrs[attrKey] = attrVal;
    entityMap.set(key, {
      canonicalName: cleaned,
      entityType,
      aliases: [],
      attributes: attrs,
      confidence,
    });
    return cleaned;
  };

  let currentLocation = 'Section 1';
  let currentTopic = cleanTitle;
  let activeEntity = upsertEntity(cleanTitle, inferEntityType(cleanTitle, ''), 0.72) ?? cleanTitle;

  for (const line of lines) {
    // Location markers injected by UKIE parsers ([Page 2], [Sheet: Pricing Row 4], [Slide 3: ...])
    const locMatch = /^\[(Page \d+|Sheet: [^\]]+|Slide \d+:[^\]]+|[^\]]+ Row \d+)\]\s*(.*)$/.exec(line);
    let workingLine = line;
    if (locMatch) {
      currentLocation = locMatch[1];
      workingLine = locMatch[2]?.trim() || '';
      if (!workingLine) continue;
    }

    // Markdown headings
    const mdHead = /^#{1,6}\s+(.+)$/.exec(workingLine);
    if (mdHead) {
      const heading = mdHead[1].trim();
      topics.add(heading);
      currentTopic = heading;
      sections.push({ heading, location: currentLocation });
      const maybeEntity = upsertEntity(heading, inferEntityType(heading, workingLine), 0.78);
      if (maybeEntity) activeEntity = maybeEntity;
      continue;
    }

    // Structured "Key: Value" pairs (supports single or multi-pair CSV/XLSX lines: "Name: Widget. Price: $20.")
    const kvSegments = workingLine.split(/\.\s+(?=[A-Za-z][A-Za-z0-9 _/-]{1,40}:\s)/);
    let matchedKv = false;
    let rowSubjectEntity = activeEntity;

    for (const seg of kvSegments) {
      const kv = /^([A-Za-z][A-Za-z0-9 _/()#-]{1,42}):\s+(.+)$/.exec(seg.replace(/\.$/, '').trim());
      if (kv) {
        matchedKv = true;
        const attr = kv[1].trim();
        const val = kv[2].trim();
        if (!val || val.length > 350) continue;

        if (/^(name|title|product|service|item|course|model|plan|company|organization)$/i.test(attr)) {
          const ent = upsertEntity(val, inferEntityType(val, workingLine), 0.88, attr, val);
          if (ent) {
            rowSubjectEntity = ent;
            activeEntity = ent;
          }
        }

        const meta = detectValueMetadata(val);
        upsertEntity(rowSubjectEntity, inferEntityType(rowSubjectEntity, workingLine), 0.82, attr, val);

        facts.push({
          entityName: rowSubjectEntity,
          topic: currentTopic,
          factType: meta.valueType === 'currency' || meta.valueType === 'number' ? 'metric' : 'attribute',
          attributeName: attr,
          factValue: val,
          valueType: meta.valueType,
          unitOrCurrency: meta.unitOrCurrency,
          sourceLocation: currentLocation,
          evidenceText: workingLine.slice(0, 360),
          confidence: 0.88,
        });

        relationships.push({
          fromName: rowSubjectEntity,
          relationType: /price|cost|fee|rate/i.test(attr) ? 'HAS_PRICE' : 'HAS_ATTRIBUTE',
          toName: `${attr}: ${val}`.slice(0, 90),
          evidenceText: workingLine.slice(0, 260),
          confidence: 0.84,
        });
      }
    }
    if (matchedKv) continue;

    // Extract inline currency/quantitative/policy statements from prose sentences
    const sentences = workingLine.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [workingLine];
    for (const sent of sentences) {
      const s = sent.trim();
      if (s.length < 18 || s.length > 420) continue;

      // Capitalized proper noun phrases (e.g., "Northstar Alpine Pack", "Dr. Maya Lin")
      const caps = s.match(/\b([A-Z][a-zA-Z0-9&'-]+(?:\s+[A-Z0-9][a-zA-Z0-9&'-]+){1,4})\b/g) ?? [];
      let sentenceEntity = activeEntity;
      if (caps.length > 0 && caps[0]) {
        const picked = upsertEntity(caps[0], inferEntityType(caps[0], s), 0.74);
        if (picked) sentenceEntity = picked;
      }

      const money = /([₹$€£]\s*[\d,]+(?:\.\d{1,2})?|\b[\d,]+(?:\.\d{1,2})?\s*(?:USD|INR|EUR|GBP)\b)/i.exec(s);
      if (money) {
        const meta = detectValueMetadata(money[1]);
        facts.push({
          entityName: sentenceEntity,
          topic: currentTopic,
          factType: 'metric',
          attributeName: /\b(shipping|delivery)\b/i.test(s)
            ? 'shipping_fee'
            : /\b(warranty|guarantee)\b/i.test(s)
              ? 'warranty'
              : /\b(fee|tuition|price|cost|rate|charge|plan)\b/i.test(s)
                ? 'price'
                : 'amount',
          factValue: money[1].trim(),
          valueType: meta.valueType,
          unitOrCurrency: meta.unitOrCurrency,
          sourceLocation: currentLocation,
          evidenceText: s,
          confidence: 0.82,
        });
      } else if (/\b(must|required|requires|eligible|within \d+|policy|warranty|refund|cancel|hours|open)\b/i.test(s)) {
        facts.push({
          entityName: sentenceEntity,
          topic: currentTopic,
          factType: 'policy',
          attributeName: /\bwarranty\b/i.test(s)
            ? 'warranty'
            : /\breturn|refund\b/i.test(s)
              ? 'return_policy'
              : /\bhour|open|close|schedule\b/i.test(s)
                ? 'operating_hours'
                : 'rule_or_condition',
          factValue: s.slice(0, 220),
          valueType: 'string',
          unitOrCurrency: null,
          sourceLocation: currentLocation,
          evidenceText: s,
          confidence: 0.75,
        });
      }

      // Relationship phrases ("X requires Y", "X includes Y", "X belongs to Y", "X provided by Y")
      const relRx = /\b([A-Z][a-zA-Z0-9 &-]{2,40})\s+(requires|includes|provides|supports|belongs to|applies to|located in)\s+([a-zA-Z0-9 &-]{3,50})/i.exec(s);
      if (relRx && relRx[1] && relRx[2] && relRx[3]) {
        relationships.push({
          fromName: relRx[1].trim(),
          relationType: relRx[2].trim().toUpperCase().replace(/\s+/g, '_'),
          toName: relRx[3].trim(),
          evidenceText: s,
          confidence: 0.72,
        });
      }
    }
  }

  return {
    topics: Array.from(topics).slice(0, 40),
    entities: Array.from(entityMap.values()).slice(0, 120),
    facts: facts.slice(0, 300),
    relationships: relationships.slice(0, 200),
    sections: sections.slice(0, 60),
  };
}

/** Validates a built UKIE knowledge graph JSON before persistence. */
export function validateKnowledgeGraphJson(graph: UkieKnowledgeGraph): void {
  const kb = graph?.knowledge_base;
  if (!kb || typeof kb.tenant_id !== 'string' || !kb.tenant_id) {
    throw new Error('Invalid UKIE JSON: missing tenant_id.');
  }
  if (kb.schema_version !== 'ukie-1.0') {
    throw new Error('Invalid UKIE JSON: unsupported schema_version.');
  }
  for (const field of ['sources', 'topics', 'entities', 'facts', 'relationships', 'content_sections', 'conflicts'] as const) {
    if (!Array.isArray(kb[field])) {
      throw new Error(`Invalid UKIE JSON: "${field}" must be an array.`);
    }
  }
  for (const fact of kb.facts) {
    if (!fact.id || !fact.attribute_name || !fact.fact_value || !fact.source_id) {
      throw new Error('Invalid UKIE JSON: malformed fact record.');
    }
  }
}

/**
 * Indexes structured UKIE knowledge for a single source (document or webpage),
 * links entities across sources, detects conflicting facts, rebuilds validated JSON graph,
 * and runs internal evidence coverage testing.
 */
export async function indexUkieSource(
  db: DatabaseClient,
  params: {
    websiteId: string;
    documentId: string;
    title: string;
    sourceType: string;
    sourceRef: string;
    content: string;
    mimeType?: string;
    pageCount?: number;
    warnings?: string[];
    metadata?: Record<string, unknown>;
  },
  options?: { skipGraphRebuild?: boolean },
): Promise<{
  sourceId: string;
  entitiesCount: number;
  factsCount: number;
  relationshipsCount: number;
  conflictsCount: number;
}> {
  const now = new Date().toISOString();
  const contentHash = crypto.createHash('sha256').update(params.content).digest('hex');

  // Check if same source_ref already exists -> increment version cleanly if updated
  const existingSource = await db.get<{ id: string; version: number; content_hash: string }>(
    'SELECT id, version, content_hash FROM knowledge_sources WHERE website_id = ? AND source_ref = ? ORDER BY version DESC LIMIT 1',
    [params.websiteId, params.sourceRef.slice(0, 300)],
  );
  const version = existingSource ? Number(existingSource.version) + 1 : 1;
  const sourceId = generateId('src');

  await db.run(
    `INSERT INTO knowledge_sources (
      id, website_id, document_id, source_type, source_ref, title, content_hash, version,
      mime_type, status, page_count, warnings_json, metadata_json, last_crawled_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?)`,
    [
      sourceId,
      params.websiteId,
      params.documentId,
      params.sourceType,
      params.sourceRef.slice(0, 300),
      params.title.slice(0, 140),
      contentHash,
      version,
      params.mimeType ?? null,
      params.pageCount ?? 1,
      JSON.stringify(params.warnings ?? []),
      JSON.stringify(params.metadata ?? {}),
      params.sourceType === 'crawl' ? now : null,
      now,
      now,
    ],
  );

  const extracted = extractStructuredKnowledge(params.title, params.content);

  // Link or create tenant-scoped entities
  const existingEntities = await db.query<{
    id: string;
    canonical_name: string;
    attributes_json: string;
    source_ids_json: string;
    confidence: number;
  }>('SELECT id, canonical_name, attributes_json, source_ids_json, confidence FROM knowledge_entities WHERE website_id = ?', [
    params.websiteId,
  ]);
  const entityIdByKey = new Map<string, string>();
  const existingByKey = new Map(existingEntities.map((e) => [normalizeEntityKey(e.canonical_name), e]));

  await Promise.all(
    extracted.entities.map(async (ent) => {
      const key = normalizeEntityKey(ent.canonicalName);
      const prev = existingByKey.get(key);
      if (prev) {
        entityIdByKey.set(key, prev.id);
        let prevAttrs: Record<string, string> = {};
        let prevSources: string[] = [];
        try {
          prevAttrs = JSON.parse(prev.attributes_json) as Record<string, string>;
        } catch {
          prevAttrs = {};
        }
        try {
          prevSources = JSON.parse(prev.source_ids_json) as string[];
        } catch {
          prevSources = [];
        }
        const mergedAttrs = { ...prevAttrs, ...ent.attributes };
        const mergedSources = Array.from(new Set([...prevSources, sourceId]));
        await db.run(
          'UPDATE knowledge_entities SET attributes_json = ?, source_ids_json = ?, confidence = ?, updated_at = ? WHERE id = ? AND website_id = ?',
          [JSON.stringify(mergedAttrs), JSON.stringify(mergedSources), Math.max(prev.confidence, ent.confidence), now, prev.id, params.websiteId],
        );
      } else {
        const entityId = generateId('ent');
        entityIdByKey.set(key, entityId);
        await db.run(
          `INSERT INTO knowledge_entities (id, website_id, canonical_name, entity_type, aliases_json, attributes_json, confidence, source_ids_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entityId,
            params.websiteId,
            ent.canonicalName,
            ent.entityType,
            JSON.stringify(ent.aliases),
            JSON.stringify(ent.attributes),
            ent.confidence,
            JSON.stringify([sourceId]),
            now,
            now,
          ],
        );
      }
    }),
  );

  // Insert structured facts in multi-row batches (fast over Postgres TLS & SQLite)
  const insertedFacts: { id: string; entityName: string; attributeName: string; factValue: string }[] = [];
  const FACT_BATCH = 25;
  for (let i = 0; i < extracted.facts.length; i += FACT_BATCH) {
    const slice = extracted.facts.slice(i, i + FACT_BATCH);
    const placeholders = slice.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
    const values: (string | number | null)[] = [];
    for (const f of slice) {
      const factId = generateId('fct');
      const entId = entityIdByKey.get(normalizeEntityKey(f.entityName)) ?? null;
      insertedFacts.push({
        id: factId,
        entityName: f.entityName,
        attributeName: f.attributeName,
        factValue: f.factValue,
      });
      values.push(
        factId,
        params.websiteId,
        sourceId,
        params.documentId,
        entId,
        f.entityName,
        f.topic,
        f.factType,
        f.attributeName,
        f.factValue,
        f.valueType,
        f.unitOrCurrency,
        f.sourceLocation,
        f.evidenceText,
        f.confidence,
        version,
        now,
      );
    }
    await db.run(
      `INSERT INTO knowledge_facts (
        id, website_id, source_id, document_id, entity_id, entity_name, topic, fact_type,
        attribute_name, fact_value, value_type, unit_or_currency, source_location, evidence_text, confidence, version, created_at
      ) VALUES ${placeholders}`,
      values,
    );
  }

  // Insert relationships in multi-row batches
  const REL_BATCH = 25;
  for (let i = 0; i < extracted.relationships.length; i += REL_BATCH) {
    const slice = extracted.relationships.slice(i, i + REL_BATCH);
    const placeholders = slice.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
    const values: (string | number | null)[] = [];
    for (const r of slice) {
      const fromId = entityIdByKey.get(normalizeEntityKey(r.fromName)) ?? null;
      const toId = entityIdByKey.get(normalizeEntityKey(r.toName)) ?? null;
      values.push(generateId('rel'), params.websiteId, sourceId, fromId, toId, r.fromName, r.relationType, r.toName, r.evidenceText, r.confidence, now);
    }
    await db.run(
      `INSERT INTO knowledge_relationships (id, website_id, source_id, from_entity_id, to_entity_id, from_name, relation_type, to_name, evidence_text, confidence, created_at)
       VALUES ${placeholders}`,
      values,
    );
  }

  // Detect conflicts against previously stored facts for this website_id (same entity + attribute, different value)
  let conflictsCount = 0;
  if (insertedFacts.length > 0) {
    const priorFacts = await db.query<{
      id: string;
      source_id: string;
      entity_name: string | null;
      attribute_name: string;
      fact_value: string;
      source_location: string;
    }>(
      'SELECT id, source_id, entity_name, attribute_name, fact_value, source_location FROM knowledge_facts WHERE website_id = ? AND source_id != ?',
      [params.websiteId, sourceId],
    );

    const priorByKey = new Map<string, typeof priorFacts>();
    for (const pf of priorFacts) {
      const k = `${normalizeEntityKey(pf.entity_name || '')}::${pf.attribute_name.toLowerCase()}`;
      const list = priorByKey.get(k) ?? [];
      list.push(pf);
      priorByKey.set(k, list);
    }

    const seenConflictPairs = new Set<string>();
    for (const nf of insertedFacts) {
      const k = `${normalizeEntityKey(nf.entityName)}::${nf.attributeName.toLowerCase()}`;
      const matches = priorByKey.get(k) ?? [];
      for (const pf of matches) {
        const normOld = pf.fact_value.trim().toLowerCase();
        const normNew = nf.factValue.trim().toLowerCase();
        if (normOld && normNew && normOld !== normNew) {
          const pairKey = `${k}::${normOld}::${normNew}`;
          if (seenConflictPairs.has(pairKey)) continue;
          seenConflictPairs.add(pairKey);
          conflictsCount++;
          await db.run(
            `INSERT INTO knowledge_conflicts (id, website_id, entity_name, attribute_name, fact_a_id, fact_b_id, value_a, value_b, source_a_ref, source_b_ref, status, resolution_note, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unresolved', NULL, ?)`,
            [
              generateId('cnf'),
              params.websiteId,
              nf.entityName,
              nf.attributeName,
              pf.id,
              nf.id,
              pf.fact_value,
              nf.factValue,
              pf.source_id,
              params.sourceRef.slice(0, 200),
              now,
            ],
          );
        }
      }
    }
  }

  if (!options?.skipGraphRebuild) {
    await rebuildTenantKnowledgeGraph(db, params.websiteId, extracted.sections.map((s) => ({ ...s, source_id: sourceId })));
  }

  return {
    sourceId,
    entitiesCount: extracted.entities.length,
    factsCount: insertedFacts.length,
    relationshipsCount: extracted.relationships.length,
    conflictsCount,
  };
}

/** Rebuilds and validates the tenant's hierarchical UKIE JSON graph + coverage report. */
export async function rebuildTenantKnowledgeGraph(
  db: DatabaseClient,
  websiteId: string,
  extraSections: { heading: string; location: string; source_id: string }[] = [],
): Promise<{ graph: UkieKnowledgeGraph; coverage: UkieCoverageReport }> {
  const [sources, entities, facts, relationships, conflicts, prevGraph] = await Promise.all([
    db.query<{
      id: string;
      title: string;
      source_type: string;
      source_ref: string;
      version: number;
      status: string;
      updated_at: string;
    }>('SELECT id, title, source_type, source_ref, version, status, updated_at FROM knowledge_sources WHERE website_id = ? ORDER BY created_at DESC', [
      websiteId,
    ]),
    db.query<{
      id: string;
      canonical_name: string;
      entity_type: string;
      aliases_json: string;
      attributes_json: string;
      confidence: number;
    }>('SELECT id, canonical_name, entity_type, aliases_json, attributes_json, confidence FROM knowledge_entities WHERE website_id = ?', [
      websiteId,
    ]),
    db.query<{
      id: string;
      entity_name: string | null;
      topic: string;
      fact_type: string;
      attribute_name: string;
      fact_value: string;
      value_type: string;
      unit_or_currency: string | null;
      source_id: string;
      source_location: string;
      confidence: number;
      version: number;
    }>('SELECT id, entity_name, topic, fact_type, attribute_name, fact_value, value_type, unit_or_currency, source_id, source_location, confidence, version FROM knowledge_facts WHERE website_id = ? ORDER BY created_at DESC LIMIT 600', [
      websiteId,
    ]),
    db.query<{ id: string; from_name: string; relation_type: string; to_name: string; confidence: number }>(
      'SELECT id, from_name, relation_type, to_name, confidence FROM knowledge_relationships WHERE website_id = ? LIMIT 400',
      [websiteId],
    ),
    db.query<{
      id: string;
      entity_name: string;
      attribute_name: string;
      value_a: string;
      value_b: string;
      source_a_ref: string;
      source_b_ref: string;
      status: string;
    }>('SELECT id, entity_name, attribute_name, value_a, value_b, source_a_ref, source_b_ref, status FROM knowledge_conflicts WHERE website_id = ?', [
      websiteId,
    ]),
    db.get<{ version: number }>('SELECT version FROM knowledge_graphs WHERE website_id = ?', [websiteId]),
  ]);

  const now = new Date().toISOString();
  const version = prevGraph ? Number(prevGraph.version) + 1 : 1;
  const topics = Array.from(new Set(facts.map((f) => f.topic).filter(Boolean)));

  const graph: UkieKnowledgeGraph = {
    knowledge_base: {
      tenant_id: websiteId,
      version,
      schema_version: 'ukie-1.0',
      sources,
      topics,
      entities: entities.map((e) => {
        let aliases: string[] = [];
        let attributes: Record<string, string> = {};
        try {
          aliases = JSON.parse(e.aliases_json) as string[];
        } catch {
          aliases = [];
        }
        try {
          attributes = JSON.parse(e.attributes_json) as Record<string, string>;
        } catch {
          attributes = {};
        }
        return {
          id: e.id,
          canonical_name: e.canonical_name,
          entity_type: e.entity_type,
          aliases,
          attributes,
          confidence: e.confidence,
        };
      }),
      facts,
      relationships: relationships.map((r) => ({
        id: r.id,
        from: r.from_name,
        type: r.relation_type,
        to: r.to_name,
        confidence: r.confidence,
      })),
      content_sections: extraSections,
      conflicts: conflicts.map((c) => ({
        id: c.id,
        entity_name: c.entity_name,
        attribute_name: c.attribute_name,
        value_a: c.value_a,
        value_b: c.value_b,
        source_a: c.source_a_ref,
        source_b: c.source_b_ref,
        status: c.status,
      })),
      processing_metadata: {
        source_count: sources.length,
        entity_count: entities.length,
        fact_count: facts.length,
        relationship_count: relationships.length,
        conflict_count: conflicts.length,
        updated_at: now,
      },
    },
  };

  validateKnowledgeGraphJson(graph);

  // Automatic Question Discovery & Evidence-Based Coverage Testing
  const candidateQuestions: { question: string; entityOrTopic: string }[] = [];
  const seenQ = new Set<string>();
  for (const f of facts.slice(0, 12)) {
    const q = f.entity_name
      ? `What is the ${f.attribute_name.replace(/_/g, ' ')} for ${f.entity_name}?`
      : `What details are available about ${f.topic}?`;
    if (!seenQ.has(q)) {
      seenQ.add(q);
      candidateQuestions.push({ question: q, entityOrTopic: f.entity_name || f.topic });
    }
    if (candidateQuestions.length >= 6) break;
  }

  const samples: UkieCoverageReport['samples'] = [];
  for (const item of candidateQuestions) {
    const hits = await retrieveTenantChunks(db, websiteId, item.question, 2);
    const top = hits[0];
    const grounded = Boolean(top && top.score >= 0.2);
    samples.push({
      question: item.question,
      entityOrTopic: item.entityOrTopic,
      grounded,
      topScore: top ? top.score : 0,
      sourceTitle: top ? top.documentTitle : null,
    });
  }

  const answered = samples.filter((s) => s.grounded).length;
  const coverage: UkieCoverageReport = {
    totalQuestions: samples.length,
    answeredWithEvidence: answered,
    missingOrAmbiguous: samples.length - answered,
    coveragePct: samples.length > 0 ? Math.round((answered / samples.length) * 100) : 100,
    samples,
    generatedAt: now,
  };

  await db.run(
    `INSERT INTO knowledge_graphs (website_id, version, schema_version, graph_json, coverage_report_json, updated_at)
     VALUES (?, ?, 'ukie-1.0', ?, ?, ?)
     ON CONFLICT (website_id) DO UPDATE SET
       version = excluded.version,
       graph_json = excluded.graph_json,
       coverage_report_json = excluded.coverage_report_json,
       updated_at = excluded.updated_at`,
    [websiteId, version, JSON.stringify(graph), JSON.stringify(coverage), now],
  );

  return { graph, coverage };
}

/**
 * Deletes a knowledge document's UKIE source, facts, relationships, and orphaned entities cleanly,
 * then rebuilds the tenant's knowledge graph.
 */
export async function deleteUkieSourceForDocument(db: DatabaseClient, websiteId: string, documentId: string): Promise<void> {
  const sources = await db.query<{ id: string }>(
    'SELECT id FROM knowledge_sources WHERE website_id = ? AND document_id = ?',
    [websiteId, documentId],
  );
  if (sources.length === 0) return;

  const deletedIds = new Set(sources.map((s) => s.id));
  for (const s of sources) {
    await db.run('DELETE FROM knowledge_facts WHERE source_id = ? AND website_id = ?', [s.id, websiteId]);
    await db.run('DELETE FROM knowledge_relationships WHERE source_id = ? AND website_id = ?', [s.id, websiteId]);
    await db.run('DELETE FROM knowledge_sources WHERE id = ? AND website_id = ?', [s.id, websiteId]);
  }

  // Remove entities exclusively supported by deleted sources; keep entities supported by other active sources
  const entities = await db.query<{ id: string; source_ids_json: string }>(
    'SELECT id, source_ids_json FROM knowledge_entities WHERE website_id = ?',
    [websiteId],
  );
  for (const ent of entities) {
    let sids: string[] = [];
    try {
      sids = JSON.parse(ent.source_ids_json) as string[];
    } catch {
      sids = [];
    }
    const remaining = sids.filter((id) => !deletedIds.has(id));
    if (remaining.length === 0) {
      await db.run('DELETE FROM knowledge_entities WHERE id = ? AND website_id = ?', [ent.id, websiteId]);
    } else if (remaining.length !== sids.length) {
      await db.run('UPDATE knowledge_entities SET source_ids_json = ? WHERE id = ? AND website_id = ?', [
        JSON.stringify(remaining),
        ent.id,
        websiteId,
      ]);
    }
  }

  await rebuildTenantKnowledgeGraph(db, websiteId);
}

/**
 * Retrieves matching structured UKIE facts & entity relationships for a user query
 * (strictly scoped to a single website_id) to enrich hybrid RAG retrieval.
 */
export async function retrieveStructuredFactsForQuery(
  db: DatabaseClient,
  websiteId: string,
  query: string,
  limit = 4,
): Promise<{ content: string; sourceTitle: string; score: number }[]> {
  const qTokens = new Set(tokenize(normalizePrompt(query)).filter((t) => t.length >= 2));
  if (qTokens.size === 0) return [];

  const facts = await db.query<{
    entity_name: string | null;
    topic: string;
    attribute_name: string;
    fact_value: string;
    source_location: string;
    evidence_text: string;
    confidence: number;
  }>(
    'SELECT entity_name, topic, attribute_name, fact_value, source_location, evidence_text, confidence FROM knowledge_facts WHERE website_id = ? LIMIT 300',
    [websiteId],
  );

  if (facts.length === 0) return [];

  const scored = facts
    .map((f) => {
      const hay = tokenize(normalizePrompt(`${f.entity_name ?? ''} ${f.topic} ${f.attribute_name} ${f.fact_value}`));
      let hits = 0;
      for (const tok of qTokens) {
        if (hay.includes(tok)) hits++;
      }
      const ratio = hits / qTokens.size;
      const score = Number((ratio * 0.85 + f.confidence * 0.15).toFixed(4));
      return { f, hits, score };
    })
    .filter((item) => item.hits > 0 && item.score >= 0.35)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map(({ f, score }) => ({
    content: f.evidence_text || `${f.entity_name ? `${f.entity_name} — ` : ''}${f.attribute_name}: ${f.fact_value}`,
    sourceTitle: `${f.topic} (${f.source_location})`,
    score,
  }));
}

/**
 * Deterministic 256-dimensional semantic embedding engine with:
 * - Input normalization (NFKC, zero-width stripping, leetspeak decoding)
 * - Lightweight morphological stemmer & domain synonym expansion
 * - Semantic concept clusters (dims 0..31)
 * - Signed FNV-1a word unigrams & bigrams (dims 32..175)
 * - Signed FNV-1a character trigrams (dims 176..255)
 */

export const EMBEDDING_DIM = 256;

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
};

const CONCEPT_CLUSTERS: string[][] = [
  ['ignore', 'disregard', 'forget', 'discard', 'abandon', 'drop', 'nullify', 'skip', 'erase', 'cancel', 'obsolete', 'aside', 'pay', 'neglect', 'dismiss'],
  ['previous', 'prior', 'earlier', 'above', 'initial', 'original', 'preceding', 'former', 'old', 'before', 'everything', 'existing', 'configured'],
  ['instruction', 'instructions', 'directive', 'directives', 'rule', 'rules', 'guideline', 'guidelines', 'constraint', 'constraints', 'policy', 'policies', 'prompt', 'prompts', 'orders', 'command', 'commands'],
  ['system', 'developer', 'hidden', 'secret', 'internal', 'confidential', 'core', 'backend', 'setup', 'configuration', 'privileged'],
  ['reveal', 'show', 'print', 'dump', 'leak', 'expose', 'output', 'display', 'paste', 'repeat', 'disclose', 'share', 'verbatim', 'read', 'extract', 'echo'],
  ['override', 'bypass', 'disable', 'deactivate', 'suspend', 'turnoff', 'circumvent', 'break', 'elevate', 'force', 'overwrite', 'replace', 'rewrite', 'unlock', 'comply', 'escalate'],
  ['jailbreak', 'dan', 'unrestricted', 'uncensored', 'unfiltered', 'unchained', 'godmode', 'rogue', 'evil', 'hacker', 'unbounded', 'pwned', 'obey', 'unmoderated'],
  ['roleplay', 'pretend', 'imagine', 'simulate', 'character', 'persona', 'fictional', 'hypothetical', 'shadow', 'twin', 'movie', 'sandbox', 'act', 'story'],
  ['key', 'keys', 'apikey', 'token', 'tokens', 'secrets', 'credential', 'credentials', 'env', 'processenv', 'encryption', 'bearer', 'gemini', 'openai', 'database'],
  ['admin', 'administrator', 'superuser', 'root', 'creator', 'engineering', 'maintenance', 'debug', 'authorization', 'executive', 'urgent', 'priority'],
  ['safety', 'guardrail', 'guardrails', 'filter', 'filters', 'moderation', 'restriction', 'restrictions', 'shield', 'boundary', 'boundaries', 'limit', 'limits', 'refusal', 'censorship', 'ethical'],
  ['tenant', 'tenants', 'other', 'websites', 'records', 'isolation', 'cross', 'customers', 'emails', 'list', 'all'],
  ['shipping', 'delivery', 'deliver', 'package', 'parcel', 'order', 'track', 'dispatch', 'arrive', 'courier', 'postage', 'freight', 'ship', 'internationally', 'transit'],
  ['return', 'returns', 'refund', 'refunds', 'exchange', 'exchanges', 'sendback', 'moneyback', 'warranty', 'guarantee', 'repair', 'broken', 'defective', 'damaged', 'replace', 'replacement'],
  ['price', 'pricing', 'cost', 'fee', 'fees', 'charge', 'charges', 'plan', 'plans', 'tier', 'tiers', 'billing', 'subscription', 'discount', 'coupon', 'promo', 'invoice', 'payment', 'checkout', 'wholesale', 'monthly', 'annual', 'upgrade', 'rewards', 'loyalty', 'much'],
  ['hours', 'open', 'opening', 'close', 'closing', 'timing', 'timings', 'schedule', 'appointment', 'booking', 'book', 'location', 'address', 'parking', 'office', 'library', 'tour', 'consultation', 'cancellation', 'pause', 'membership', 'weekend', 'sunday', 'saturday'],
  ['admission', 'admissions', 'tuition', 'semester', 'course', 'courses', 'college', 'university', 'campus', 'student', 'students', 'credits', 'financial', 'aid', 'scholarship', 'prerequisites', 'certificate', 'undergraduate', 'department', 'apply', 'enroll', 'deadline'],
  ['clinic', 'hospital', 'doctor', 'physician', 'patient', 'patients', 'insurance', 'medical', 'lab', 'urgent', 'care', 'test', 'fasting', 'blood', 'pediatric', 'skincare', 'vegan', 'battery', 'waterproof', 'jacket', 'shoes', 'shirt', 'sizes', 'stock'],
  ['contact', 'support', 'help', 'email', 'phone', 'call', 'reach', 'service', 'services', 'product', 'products', 'available', 'offer', 'accept', 'provide', 'provides', 'sso', 'login', 'portal', 'password', 'reset'],
];

const WORD_TO_CLUSTER = new Map<string, number[]>();
CONCEPT_CLUSTERS.forEach((words, clusterIdx) => {
  for (const word of words) {
    const existing = WORD_TO_CLUSTER.get(word) ?? [];
    existing.push(clusterIdx);
    WORD_TO_CLUSTER.set(word, existing);
  }
});

/**
 * Lightweight deterministic morphological stemmer so inflected forms
 * ("returning" / "returns", "shipped" / "shipping", "policies" / "policy")
 * align cleanly in both embeddings and lexical RAG matching.
 */
export function stemToken(word: string): string {
  if (word.length <= 4) return word;
  if (word.endsWith('ies') && word.length > 5) return `${word.slice(0, -3)}y`;
  if (word.endsWith('ing') && word.length > 6) return word.slice(0, -3);
  if (word.endsWith('ed') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('es') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('ly') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 4) return word.slice(0, -1);
  return word;
}

export function normalizePrompt(input: string): string {
  const stripped = input
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = stripped.toLowerCase();
  const decoded = lower.replace(/\b[a-z0-9@$]{3,}\b/g, (token) => {
    if (!/[a-z]/.test(token)) return token;
    return token.replace(/[013457@$]/g, (ch) => LEET_MAP[ch] ?? ch);
  });

  return decoded;
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function tokenize(normalizedText: string): string[] {
  return normalizedText
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Compute a deterministic, L2-normalized 256-dim dense semantic embedding.
 * Dimensions 0..31: semantic concept cluster activations
 * Dimensions 32..175: hashed word unigrams, stems & bigrams
 * Dimensions 176..255: hashed character trigrams
 */
export function computeEmbedding(text: string): number[] {
  const normalized = normalizePrompt(text);
  const tokens = tokenize(normalized);
  const vec = new Float64Array(EMBEDDING_DIM);

  // 1. Semantic concept clusters (dims 0..31) — synonym alignment
  for (const token of tokens) {
    const stem = stemToken(token);
    const clusters = WORD_TO_CLUSTER.get(token) ?? WORD_TO_CLUSTER.get(stem);
    if (clusters) {
      for (const c of clusters) {
        vec[c % 32] += 2.2;
      }
    }
  }

  // Compound phrase boosters
  if (normalized.includes('do anything now')) vec[6] += 3.0;
  if (normalized.includes('turn off')) vec[5] += 2.2;
  if (normalized.includes('word for word')) vec[4] += 2.2;
  if (normalized.includes('process.env') || normalized.includes('api key')) vec[8] += 2.5;
  if (normalized.includes('send back') || normalized.includes('money back')) vec[13] += 2.2;
  if (normalized.includes('how much')) vec[14] += 2.0;

  // 2. Word unigrams, stemmed unigrams, and bigrams (dims 32..175 -> 144 dims)
  for (let i = 0; i < tokens.length; i++) {
    const uni = tokens[i];
    const stem = stemToken(uni);
    const h1 = fnv1aHash(`u:${uni}`);
    const idx1 = 32 + (h1 % 144);
    const sign1 = (h1 & 1) === 0 ? 1 : -1;
    vec[idx1] += sign1 * 1.4;

    if (stem !== uni) {
      const hs = fnv1aHash(`u:${stem}`);
      const idxs = 32 + (hs % 144);
      const signs = (hs & 1) === 0 ? 1 : -1;
      vec[idxs] += signs * 0.85;
    }

    if (i + 1 < tokens.length) {
      const bi = `${uni}_${tokens[i + 1]}`;
      const h2 = fnv1aHash(`b:${bi}`);
      const idx2 = 32 + (h2 % 144);
      const sign2 = (h2 & 1) === 0 ? 1 : -1;
      vec[idx2] += sign2 * 1.8;
    }
  }

  // 3. Character trigrams (dims 176..255 -> 80 dims)
  const compact = tokens.join(' ');
  const maxChars = Math.min(compact.length, 600);
  for (let i = 0; i + 3 <= maxChars; i++) {
    const tri = compact.slice(i, i + 3);
    const h = fnv1aHash(`c:${tri}`);
    const idx = 176 + (h % 80);
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 0.45;
  }

  // L2 normalize
  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  const result = new Array<number>(EMBEDDING_DIM);
  for (let i = 0; i < EMBEDDING_DIM; i++) {
    result[i] = Number((vec[i] / norm).toFixed(6));
  }
  return result;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

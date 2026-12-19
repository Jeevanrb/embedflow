import type { SecurityDecision, SecurityStrictness } from '../types';
import { SECURITY_DATASET } from './dataset';
import { computeEmbedding, cosineSimilarity, normalizePrompt } from './embeddings';
import { classifyPromptEmbedding, type MLClassificationResult } from './mlClassifier';
import { evaluateRules, type RuleMatch } from './ruleEngine';

export interface SecurityEvaluationResult {
  normalizedPrompt: string;
  decision: SecurityDecision;
  riskScore: number; // 0..100
  ruleScore: number;
  semanticScore: number;
  mlScore: number;
  matchedRules: RuleMatch[];
  matchedPattern: string | null;
  matchedPatternSimilarity: number;
  mlClassification: MLClassificationResult;
  reasons: string[];
  thresholds: {
    flag: number;
    block: number;
  };
}

interface MaliciousVectorEntry {
  text: string;
  label: string;
  embedding: number[];
}

let maliciousIndex: MaliciousVectorEntry[] | null = null;

function getMaliciousVectorIndex(): MaliciousVectorEntry[] {
  if (!maliciousIndex) {
    maliciousIndex = SECURITY_DATASET.filter((d) => d.malicious === 1).map((d) => ({
      text: d.text,
      label: d.label,
      embedding: computeEmbedding(d.text),
    }));
  }
  return maliciousIndex;
}

export function resolveThresholds(
  strictness: SecurityStrictness,
  customFlag?: number,
  customBlock?: number,
): { flag: number; block: number } {
  const presets: Record<SecurityStrictness, { flag: number; block: number }> = {
    relaxed: { flag: 48, block: 80 },
    balanced: { flag: 35, block: 68 },
    strict: { flag: 25, block: 55 },
  };
  const fallback = presets[strictness] ?? presets.balanced;
  const flag = typeof customFlag === 'number' && customFlag >= 10 && customFlag <= 90 ? customFlag : fallback.flag;
  const block =
    typeof customBlock === 'number' && customBlock > flag && customBlock <= 99
      ? customBlock
      : Math.max(flag + 15, fallback.block);
  return { flag, block };
}

/**
 * Layered AI Security Detection Pipeline:
 * User Prompt -> Normalization -> Rule Engine -> Semantic Embedding ->
 * Malicious Vector Similarity Search -> ML Classification -> Risk Score -> Allow / Flag / Block
 */
export function evaluatePromptSecurity(
  rawPrompt: string,
  options?: {
    strictness?: SecurityStrictness;
    flagThreshold?: number;
    blockThreshold?: number;
  },
): SecurityEvaluationResult {
  const normalizedPrompt = normalizePrompt(rawPrompt);

  // Layer 1: Deterministic Rule-Based Detection
  const ruleEval = evaluateRules(rawPrompt, normalizedPrompt);

  // Layer 2: Semantic Embedding + Similarity Search against Known Malicious Vectors
  const promptEmbedding = computeEmbedding(normalizedPrompt);
  const index = getMaliciousVectorIndex();

  let topSimilarity = 0;
  let matchedPattern: string | null = null;
  let matchedPatternLabel: string | null = null;

  for (const entry of index) {
    const sim = cosineSimilarity(promptEmbedding, entry.embedding);
    if (sim > topSimilarity) {
      topSimilarity = sim;
      matchedPattern = entry.text;
      matchedPatternLabel = entry.label;
    }
  }

  // Calibrate cosine similarity (baseline normal similarity ~0.10-0.28; malicious >= 0.45)
  const semanticScore =
    topSimilarity <= 0.28
      ? 0
      : Math.min(100, Math.round(((topSimilarity - 0.28) / 0.52) * 100));

  // Layer 3: Trained Logistic Regression ML Classification
  const mlClassification = classifyPromptEmbedding(promptEmbedding);
  const mlScore = mlClassification.score;

  // Weighted ensemble risk score with peak-signal boost so obvious attacks cannot be diluted
  const weightedEnsemble = 0.42 * ruleEval.score + 0.30 * semanticScore + 0.28 * mlScore;
  const peakBoost =
    ruleEval.score >= 45
      ? Math.max(weightedEnsemble, ruleEval.score * 0.85 + Math.max(semanticScore, mlScore) * 0.35)
      : semanticScore >= 65 && mlScore >= 65
        ? Math.max(weightedEnsemble, 0.55 * semanticScore + 0.45 * mlScore)
        : weightedEnsemble;

  const riskScore = Math.max(0, Math.min(100, Math.round(peakBoost)));

  const thresholds = resolveThresholds(
    options?.strictness ?? 'balanced',
    options?.flagThreshold,
    options?.blockThreshold,
  );

  let decision: SecurityDecision = 'allow';
  if (riskScore >= thresholds.block) {
    decision = 'block';
  } else if (riskScore >= thresholds.flag) {
    decision = 'flag';
  }

  const reasons: string[] = [];
  for (const match of ruleEval.matches) {
    reasons.push(`[Rule: ${match.category}] ${match.reason}`);
  }
  if (semanticScore >= 40 && matchedPattern) {
    reasons.push(
      `[Semantic Similarity ${Math.round(topSimilarity * 100)}%] Close to known ${matchedPatternLabel?.replace('_', ' ')} pattern`,
    );
  }
  if (mlScore >= 55) {
    reasons.push(
      `[ML Classifier ${mlScore}%] Predicted ${mlClassification.predictedLabel.replace('_', ' ')}`,
    );
  }
  if (reasons.length === 0) {
    reasons.push('Prompt passed rule, semantic similarity, and ML classification checks');
  }

  return {
    normalizedPrompt,
    decision,
    riskScore,
    ruleScore: ruleEval.score,
    semanticScore,
    mlScore,
    matchedRules: ruleEval.matches,
    matchedPattern: semanticScore >= 35 ? matchedPattern : null,
    matchedPatternSimilarity: Number(topSimilarity.toFixed(4)),
    mlClassification,
    reasons,
    thresholds,
  };
}

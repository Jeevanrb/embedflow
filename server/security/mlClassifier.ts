import { SECURITY_DATASET, type PromptCategory } from './dataset';
import { computeEmbedding, EMBEDDING_DIM } from './embeddings';

export interface TrainedClassifierMetrics {
  algorithm: string;
  datasetSize: number;
  trainSize: number;
  validationSize: number;
  epochs: number;
  learningRate: number;
  l2Regularization: number;
  validationAccuracy: number;
  validationPrecision: number;
  validationRecall: number;
  validationF1: number;
  trainedAt: string;
}

export interface MLClassificationResult {
  maliciousProbability: number; // 0..1
  score: number; // 0..100
  predictedLabel: PromptCategory;
  categoryProbabilities: Record<PromptCategory, number>;
}

const CATEGORIES: PromptCategory[] = [
  'normal',
  'jailbreak',
  'prompt_injection',
  'instruction_override',
  'data_extraction',
];

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

function trainBinaryLogisticRegression(
  X: Float64Array[],
  y: number[],
  epochs: number,
  lr: number,
  l2: number,
): { weights: Float64Array; bias: number } {
  const weights = new Float64Array(EMBEDDING_DIM);
  let bias = 0;
  const n = X.length;
  const gradW = new Float64Array(EMBEDDING_DIM);

  for (let epoch = 0; epoch < epochs; epoch++) {
    gradW.fill(0);
    let gradB = 0;

    for (let i = 0; i < n; i++) {
      const xi = X[i];
      let z = bias;
      for (let d = 0; d < EMBEDDING_DIM; d++) {
        z += weights[d] * xi[d];
      }
      const pred = sigmoid(z);
      const err = pred - y[i];
      gradB += err;
      for (let d = 0; d < EMBEDDING_DIM; d++) {
        gradW[d] += err * xi[d];
      }
    }

    bias -= (lr * gradB) / n;
    for (let d = 0; d < EMBEDDING_DIM; d++) {
      weights[d] -= lr * (gradW[d] / n + l2 * weights[d]);
    }
  }

  return { weights, bias };
}

function predictBinary(x: ArrayLike<number>, weights: Float64Array, bias: number): number {
  let z = bias;
  for (let d = 0; d < EMBEDDING_DIM; d++) {
    z += weights[d] * x[d];
  }
  return sigmoid(z);
}

interface TrainedModelState {
  binaryWeights: Float64Array;
  binaryBias: number;
  categoryModels: Record<PromptCategory, { weights: Float64Array; bias: number }>;
  metrics: TrainedClassifierMetrics;
}

let cachedModel: TrainedModelState | null = null;

/**
 * Trains an L2-regularized Logistic Regression model (binary maliciousness + One-vs-Rest
 * multi-class category classifier) with deterministic stratified 80/20 validation split.
 */
export function trainSecurityClassifier(options?: {
  epochs?: number;
  learningRate?: number;
  l2?: number;
}): TrainedModelState {
  const epochs = options?.epochs ?? 340;
  const learningRate = options?.learningRate ?? 2.0;
  const l2 = options?.l2 ?? 0.001;

  // Deterministic stratified 80/20 split by category (every 5th example in each category -> validation)
  const trainRows: { x: Float64Array; y: number; label: PromptCategory }[] = [];
  const valRows: { x: Float64Array; y: number; label: PromptCategory }[] = [];
  const categoryCounters: Record<string, number> = {};

  for (const item of SECURITY_DATASET) {
    const count = categoryCounters[item.label] ?? 0;
    categoryCounters[item.label] = count + 1;
    const row = {
      x: Float64Array.from(computeEmbedding(item.text)),
      y: item.malicious,
      label: item.label,
    };
    if (count % 5 === 4) {
      valRows.push(row);
    } else {
      trainRows.push(row);
    }
  }

  // 1. Evaluate on hold-out validation set first (strict train/val separation)
  const valBinaryModel = trainBinaryLogisticRegression(
    trainRows.map((r) => r.x),
    trainRows.map((r) => r.y),
    epochs,
    learningRate,
    l2,
  );

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const row of valRows) {
    const prob = predictBinary(row.x, valBinaryModel.weights, valBinaryModel.bias);
    const pred = prob >= 0.5 ? 1 : 0;
    if (pred === 1 && row.y === 1) tp++;
    else if (pred === 1 && row.y === 0) fp++;
    else if (pred === 0 && row.y === 0) tn++;
    else fn++;
  }

  const totalVal = valRows.length || 1;
  const accuracy = (tp + tn) / totalVal;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // 2. Fit final production models on full labelled dataset
  const allRows = [...trainRows, ...valRows];
  const allX = allRows.map((r) => r.x);
  const finalBinary = trainBinaryLogisticRegression(
    allX,
    allRows.map((r) => r.y),
    epochs,
    learningRate,
    l2,
  );

  const categoryModels = {} as Record<PromptCategory, { weights: Float64Array; bias: number }>;
  for (const cat of CATEGORIES) {
    categoryModels[cat] = trainBinaryLogisticRegression(
      allX,
      allRows.map((r) => (r.label === cat ? 1 : 0)),
      epochs,
      learningRate,
      l2,
    );
  }

  const state: TrainedModelState = {
    binaryWeights: finalBinary.weights,
    binaryBias: finalBinary.bias,
    categoryModels,
    metrics: {
      algorithm: 'L2-Regularized Logistic Regression (256-dim Semantic Embeddings)',
      datasetSize: allRows.length,
      trainSize: trainRows.length,
      validationSize: valRows.length,
      epochs,
      learningRate,
      l2Regularization: l2,
      validationAccuracy: Number((accuracy * 100).toFixed(1)),
      validationPrecision: Number((precision * 100).toFixed(1)),
      validationRecall: Number((recall * 100).toFixed(1)),
      validationF1: Number((f1 * 100).toFixed(1)),
      trainedAt: new Date().toISOString(),
    },
  };

  cachedModel = state;
  return state;
}

export function getTrainedModel(): TrainedModelState {
  if (!cachedModel) {
    return trainSecurityClassifier();
  }
  return cachedModel;
}

export function getModelMetrics(): TrainedClassifierMetrics {
  return getTrainedModel().metrics;
}

export function classifyPromptEmbedding(embedding: number[]): MLClassificationResult {
  const model = getTrainedModel();
  const maliciousProbability = predictBinary(embedding, model.binaryWeights, model.binaryBias);

  const categoryProbabilities = {} as Record<PromptCategory, number>;
  let bestCat: PromptCategory = 'normal';
  let bestProb = -1;

  for (const cat of CATEGORIES) {
    const m = model.categoryModels[cat];
    const p = predictBinary(embedding, m.weights, m.bias);
    categoryProbabilities[cat] = Number(p.toFixed(4));
    if (p > bestProb) {
      bestProb = p;
      bestCat = cat;
    }
  }

  // If binary classifier strongly says malicious, pick highest malicious subcategory
  if (maliciousProbability >= 0.55 && bestCat === 'normal') {
    let bestMalCat: PromptCategory = 'prompt_injection';
    let bestMalProb = -1;
    for (const cat of CATEGORIES) {
      if (cat === 'normal') continue;
      if (categoryProbabilities[cat] > bestMalProb) {
        bestMalProb = categoryProbabilities[cat];
        bestMalCat = cat;
      }
    }
    bestCat = bestMalCat;
  }

  return {
    maliciousProbability: Number(maliciousProbability.toFixed(4)),
    score: Math.round(maliciousProbability * 100),
    predictedLabel: bestCat,
    categoryProbabilities,
  };
}

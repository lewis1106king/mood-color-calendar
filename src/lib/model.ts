import { EMOTION_IDS, type EmotionId, type Prediction } from "../types";
import { keywordScores, vectorize } from "./features";

export type LinearModel = {
  arch: "linear";
  buckets: number;
  inputSize: number;
  labels: readonly EmotionId[];
  keywordAlpha: number;
  keywordTemperature: number;
  keywordFeatureScale: number;
  w: Float32Array;
  b: Float32Array;
  wi: Float32Array;
  bi: Float32Array;
};

type WeightFile = {
  arch: string;
  buckets: number;
  inputSize: number;
  labels: string[];
  keywordAlpha: number;
  keywordTemperature: number;
  keywordFeatureScale: number;
  w: string;
  b: string;
  wi: string;
  bi: string;
};

function decodeBase64(value: string): Float32Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

export function parseWeights(raw: unknown): LinearModel {
  if (!raw || typeof raw !== "object") throw new Error("weights");
  const file = raw as WeightFile;
  if (file.arch !== "linear") throw new Error("arch");
  const labels = file.labels;
  if (!Array.isArray(labels) || labels.join(",") !== EMOTION_IDS.join(",")) throw new Error("labels");
  const w = decodeBase64(file.w);
  const b = decodeBase64(file.b);
  const wi = decodeBase64(file.wi);
  const bi = decodeBase64(file.bi);
  if (w.length !== file.inputSize * 6 || b.length !== 6 || wi.length !== file.inputSize || bi.length !== 1) {
    throw new Error("shape");
  }
  return {
    arch: "linear",
    buckets: file.buckets,
    inputSize: file.inputSize,
    labels: EMOTION_IDS,
    keywordAlpha: file.keywordAlpha,
    keywordTemperature: file.keywordTemperature,
    keywordFeatureScale: file.keywordFeatureScale,
    w,
    b,
    wi,
    bi,
  };
}

function softmax(logits: Float32Array): Float32Array {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i += 1) max = Math.max(max, logits[i] ?? 0);
  const out = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i += 1) {
    const value = Math.exp((logits[i] ?? 0) - max);
    out[i] = value;
    sum += value;
  }
  for (let i = 0; i < out.length; i += 1) out[i] = (out[i] ?? 0) / sum;
  return out;
}

function keywordDistribution(scores: number[], temperature: number): Float32Array | null {
  const total = scores.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return null;
  let max = -Infinity;
  const scaled = scores.map((score) => {
    const value = score / temperature;
    max = Math.max(max, value);
    return value;
  });
  const exps = scaled.map((value) => Math.exp(value - max));
  const sum = exps.reduce((totalSum, value) => totalSum + value, 0);
  return Float32Array.from(exps.map((value) => value / sum));
}

function gemm(input: Float32Array, weight: Float32Array, bias: Float32Array, k: number, n: number): Float32Array {
  const y = Float32Array.from(bias);
  for (let i = 0; i < k; i += 1) {
    const x = input[i] ?? 0;
    if (x === 0) continue;
    const row = i * n;
    for (let j = 0; j < n; j += 1) y[j] = (y[j] ?? 0) + x * (weight[row + j] ?? 0);
  }
  return y;
}

export function predict(model: LinearModel, text: string): Prediction {
  const features = vectorize(text, model.buckets, model.keywordFeatureScale);
  const logits = gemm(features, model.w, model.b, model.inputSize, 6);
  let probs = softmax(logits);
  const intensityLogit = gemm(features, model.wi, model.bi, model.inputSize, 1)[0] ?? 0;
  const intensity = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, intensityLogit))));
  if (model.keywordAlpha > 0) {
    const kw = keywordDistribution(keywordScores(text), model.keywordTemperature);
    if (kw) {
      const mixed = new Float32Array(6);
      for (let i = 0; i < 6; i += 1) {
        mixed[i] = (1 - model.keywordAlpha) * (probs[i] ?? 0) + model.keywordAlpha * (kw[i] ?? 0);
      }
      probs = mixed;
    }
  }
  let best = 0;
  for (let i = 1; i < probs.length; i += 1) {
    if ((probs[i] ?? 0) > (probs[best] ?? 0)) best = i;
  }
  const distribution = {} as Record<EmotionId, number>;
  EMOTION_IDS.forEach((id, index) => {
    distribution[id] = probs[index] ?? 0;
  });
  return {
    emotion: EMOTION_IDS[best] ?? "calm",
    intensity,
    confidence: probs[best] ?? 0,
    source: "model",
    distribution,
  };
}

let loading: Promise<LinearModel> | null = null;

export function loadModel(url = `${import.meta.env.BASE_URL}model/weights.json`): Promise<LinearModel> {
  if (!loading) {
    loading = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error("fetch");
        return response.json() as Promise<unknown>;
      })
      .then(parseWeights);
  }
  return loading;
}

export function resetModelCache(): void {
  loading = null;
}

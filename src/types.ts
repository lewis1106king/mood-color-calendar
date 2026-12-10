export const EMOTION_IDS = ["joy", "calm", "sad", "angry", "anxious", "flutter"] as const;

export type EmotionId = (typeof EMOTION_IDS)[number];

export type PredictionSource = "model" | "keyword" | "user";

export type Entry = {
  date: string;
  text: string;
  emotion: EmotionId;
  intensity: number;
  confidence: number;
  source: PredictionSource;
  modelEmotion: EmotionId;
  modelConfidence: number;
  createdAt: number;
  updatedAt: number;
  demo: boolean;
};

export type Prediction = {
  emotion: EmotionId;
  intensity: number;
  confidence: number;
  source: "model" | "keyword";
  distribution: Record<EmotionId, number>;
};

export type BackupFile = {
  app: "mood-color-calendar";
  version: 1;
  exportedAt: string;
  entries: Entry[];
};

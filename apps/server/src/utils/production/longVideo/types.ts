export type LongVideoQuality = "quality8" | "turbo4";
export type LongVideoQualityMode = LongVideoQuality;
export type LongVideoTransition = "cut" | "continue";
export type LongVideoGroupMode = "cut" | "continuous" | "window";

export type LongVideoStartInput = {
  episodeId: string;
  sheetId?: string;
  mode: "longVideo";
  providerId: string;
  modelId: string;
  resolution?: string;
  quality?: LongVideoQuality;
  contextFrames?: 5 | 22 | 39 | 56;
  targetDurationSeconds?: number;
  segmentLimit?: number;
  seed?: number;
  audioMode?: "generate" | "none";
};

export type LongVideoMasterReference = {
  assetId: string;
  role: "character" | "location" | "prop" | "style" | "keyframe" | "pose" | "audio";
  name: string;
  slot: number;
};

export type LongVideoSegment = {
  id: string;
  shotId: string;
  index: number;
  number: number;
  title: string;
  transition: LongVideoTransition;
  durationSeconds: number;
  plannedFrames: number;
  groupId: string;
  prompt: string;
  referenceIds: string[];
  firstFrameId?: string;
  contextFrames?: number;
  dialogue?: string;
};

export type LongVideoGroup = {
  id: string;
  mode: LongVideoGroupMode;
  segmentIndexes: number[];
  plannedFrames: number;
  contextFrames?: number;
};

export type LongVideoPlan = {
  version: 1;
  episodeId: string;
  episodeNumber: number;
  title: string;
  aspectRatio: "9:16" | "16:9" | "1:1";
  resolution: string;
  fps: 24;
  quality: LongVideoQuality;
  audioMode: "generate" | "none";
  targetDurationSeconds: number;
  plannedDurationSeconds: number;
  masterPrompt: string;
  masterReferences: LongVideoMasterReference[];
  segments: LongVideoSegment[];
  groups: LongVideoGroup[];
  seed: number;
  planHash: string;
  createdAt: number;
};

export type LongVideoRetryInput = {
  jobId: string;
  segmentIndexes?: number[];
  quality?: LongVideoQuality;
};

export type LongVideoJobProgress = {
  totalSegments: number;
  completedSegments: number;
  currentIndex: number;
};

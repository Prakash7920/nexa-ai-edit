export type ViewMode = 'studio' | 'clipper' | 'prompt';
export type AspectRatio = '16:9' | '9:16';
export type CaptionStyleId = 'pop' | 'neon' | 'minimal' | 'tamil';
export type InspectorTab = 'captions' | 'style' | 'silence';
export type PromptThemeId = 'violet' | 'cyan' | 'sunset' | 'emerald';

export interface CaptionItem {
  id: number;
  start: number;
  end: number;
  text: string;
  cut: boolean;
}

export interface CutRegion {
  start: number;
  end: number;
  source: 'silence' | 'manual';
}

export interface ViralClip {
  id: string;
  start: number;
  end: number;
  duration: number;
  score: number;
  hookScore: number;
  energyScore: number;
  paceScore: number;
  tags: Array<{ cls: 'hook' | 'energy' | 'pace' | ''; label: string }>;
  summary: string;
  suggestedTitle: string;
}

export interface PromptScene {
  id: string;
  role: string;
  text: string;
}

export interface ExportRange {
  start: number;
  end: number;
  label: string;
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: number;
  duration: number;
  aspect: AspectRatio;
  cropX: number;
  style: CaptionStyleId;
  posY: number;
  fontSize: number;
  watermark: boolean;
  wordHighlight: boolean;
  captions: CaptionItem[];
  cuts: CutRegion[];
}

export interface ToastItem {
  id: number;
  msg: string;
  type: 'ok' | 'warn' | 'err';
}

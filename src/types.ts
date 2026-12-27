export type ViewMode = 'studio' | 'clipper' | 'prompt';
export type AspectRatio = '16:9' | '9:16';
export type CaptionStyleId = 'pop' | 'neon' | 'minimal' | 'tamil';
export type InspectorTab = 'captions' | 'style' | 'silence' | 'pro';
export type PromptThemeId = 'violet' | 'cyan' | 'sunset' | 'emerald';
export type LogoCorner = 'tr' | 'tl' | 'br' | 'bl';
export type BrandFontId = 'system' | 'impact' | 'serif' | 'mono';

export interface BrandKit {
  watermarkText: string;
  accentColor: string;
  logoDataUrl: string | null;
  logoCorner: LogoCorner;
  logoScale: number; // percentage 60..160
  fontId: BrandFontId;
}

export interface BgmSettings {
  name: string | null;
  volume: number; // 0..100
  ducking: boolean;
  duckLevel: number; // 0..60 (% of volume while speaking)
  loop: boolean;
}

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
  autoZoom?: boolean;
  zoomStrength?: number;
  brandKit?: BrandKit;
  captions: CaptionItem[];
  cuts: CutRegion[];
}

export interface ToastItem {
  id: number;
  msg: string;
  type: 'ok' | 'warn' | 'err';
}

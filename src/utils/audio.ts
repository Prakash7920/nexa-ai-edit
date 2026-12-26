import type { CaptionItem, CutRegion } from '../types';
import { clamp } from './format';

export const DEMO_DURATION = 42.0;

export const DEFAULT_CAPTIONS: CaptionItem[] = [
  { id: 1, start: 0.3, end: 4.1, text: 'Stop scrolling! Indha secret hack unga YouTube growth-ah change pannum.', cut: false },
  { id: 2, start: 4.8, end: 8.6, text: 'Most creators make one huge mistake when editing Shorts.', cut: false },
  { id: 3, start: 10.1, end: 14.2, text: 'Avanga expensive AI tools-ku every month money waste panranga!', cut: false },
  { id: 4, start: 15.6, end: 19.8, text: 'Wait — zero cost-la browser-laye auto-captions and silence cuts pannalam.', cut: false },
  { id: 5, start: 21.4, end: 25.5, text: 'Step 1: Upload raw video and remove dead air in 2 seconds.', cut: false },
  { id: 6, start: 26.2, end: 30.8, text: 'Step 2: Pick the highest energy hook and reframe 16:9 to 9:16!', cut: false },
  { id: 7, start: 32.1, end: 36.2, text: 'Semma fast result — Tamil, Tanglish, English ellame clean-ah varum.', cut: false },
  { id: 8, start: 36.8, end: 41.2, text: 'Try Nexa AI Edit free right now and subscribe for creator tips!', cut: false },
];

export function buildDemoWaveform(duration: number, captions: CaptionItem[]): Float32Array {
  const bins = Math.ceil(duration * 10);
  const peaks = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const t = i / 10;
    const inCap = captions.find((c) => t >= c.start && t <= c.end);
    if (inCap) {
      const wave = 0.42 + 0.38 * Math.abs(Math.sin(t * 7.3) * Math.cos(t * 2.9));
      const hookBoost = inCap.id === 1 || inCap.id === 4 || inCap.id === 6 ? 0.18 : 0;
      peaks[i] = clamp(wave + hookBoost + Math.sin(i * 1.7) * 0.08, 0.18, 0.98);
    } else {
      peaks[i] = 0.04 + 0.05 * Math.abs(Math.sin(i * 2.3));
    }
  }
  return peaks;
}

export async function decodeWaveformFromFile(
  file: File,
  duration: number,
): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const actx = new AudioCtx();
  try {
    const audio = await actx.decodeAudioData(buf);
    const ch = audio.getChannelData(0);
    const bins = Math.max(10, Math.ceil(duration * 10));
    const block = Math.max(1, Math.floor(ch.length / bins));
    const peaks = new Float32Array(bins);
    let maxP = 0.001;
    for (let i = 0; i < bins; i++) {
      let sum = 0;
      let count = 0;
      const start = i * block;
      const step = Math.max(1, Math.floor(block / 400));
      for (let j = start; j < Math.min(ch.length, start + block); j += step) {
        sum += ch[j] * ch[j];
        count++;
      }
      const rms = Math.sqrt(sum / Math.max(1, count));
      peaks[i] = rms;
      if (rms > maxP) maxP = rms;
    }
    for (let i = 0; i < bins; i++) {
      peaks[i] = clamp(peaks[i] / maxP, 0, 1);
    }
    return peaks;
  } finally {
    await actx.close().catch(() => {});
  }
}

/**
 * Decodes local video/audio file and resamples to 16kHz mono Float32Array
 * required by offline Whisper WASM (@huggingface/transformers).
 */
export async function extract16kMonoAudio(file: File): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const actx = new AudioCtx();
  try {
    const decoded = await actx.decodeAudioData(buf);
    const targetRate = 16000;
    const frameCount = Math.ceil(decoded.duration * targetRate);
    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0).slice();
  } finally {
    await actx.close().catch(() => {});
  }
}

export function detectSilenceRegions(
  peaks: Float32Array,
  thresholdPct: number,
  minDurationSec: number,
  paddingSec: number,
): CutRegion[] {
  const thresh = thresholdPct / 100;
  const cuts: CutRegion[] = [];
  let inSilence = false;
  let startIdx = 0;

  for (let i = 0; i <= peaks.length; i++) {
    const quiet = i < peaks.length && peaks[i] < thresh;
    if (quiet && !inSilence) {
      inSilence = true;
      startIdx = i;
    } else if (!quiet && inSilence) {
      inSilence = false;
      const rawStart = startIdx / 10;
      const rawEnd = i / 10;
      if (rawEnd - rawStart >= minDurationSec) {
        const start = rawStart + paddingSec;
        const end = rawEnd - paddingSec;
        if (end - start >= 0.2) {
          cuts.push({
            start: Number(start.toFixed(2)),
            end: Number(end.toFixed(2)),
            source: 'silence',
          });
        }
      }
    }
  }
  return cuts;
}

export function mergeCutIntervals(
  cuts: CutRegion[],
  captions: CaptionItem[],
): Array<{ start: number; end: number }> {
  const raw: Array<{ start: number; end: number }> = [];
  for (const c of cuts) raw.push({ start: c.start, end: c.end });
  for (const cap of captions) {
    if (cap.cut) raw.push({ start: cap.start, end: cap.end });
  }
  raw.sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const r of raw) {
    if (r.end <= r.start) continue;
    if (!merged.length || r.start > merged[merged.length - 1].end) {
      merged.push({ ...r });
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, r.end);
    }
  }
  return merged;
}

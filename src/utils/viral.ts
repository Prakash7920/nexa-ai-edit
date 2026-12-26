import type { CaptionItem, ViralClip } from '../types';
import { clamp } from './format';

const HOOK_WORDS = [
  'secret', 'mistake', 'stop', 'wait', 'why', 'how', 'best', 'free', 'zero',
  'money', 'huge', 'never', 'truth', 'viral', 'hack', 'step', 'tip', 'top',
  'worst', 'grow', 'fast', 'save', 'important', 'epdi', 'inga', 'semma',
  'idha', 'paakama', 'waste', 'change', 'result', 'try', 'unbelievable',
];

function scoreWindow(caps: CaptionItem[], waveform: Float32Array, idx: number): ViralClip {
  const text = caps.map((c) => c.text).join(' ');
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const start = caps[0].start;
  const end = caps[caps.length - 1].end;
  const duration = Math.max(1, end - start);

  let hookHits = 0;
  for (const hw of HOOK_WORDS) {
    if (lower.includes(hw)) hookHits++;
  }
  const hookScore = clamp(
    hookHits * 16 + (/[!?]/.test(text) ? 14 : 0) + (/\d/.test(text) ? 10 : 0),
    15,
    100,
  );

  const i1 = Math.max(0, Math.floor(start * 10));
  const i2 = Math.min(waveform.length, Math.ceil(end * 10));
  let eSum = 0;
  let eMax = 0;
  for (let i = i1; i < i2; i++) {
    eSum += waveform[i];
    if (waveform[i] > eMax) eMax = waveform[i];
  }
  const avgE = eSum / Math.max(1, i2 - i1);
  const energyScore = clamp(Math.round(avgE * 70 + eMax * 50), 25, 100);

  const wpm = (words.length / duration) * 60;
  const paceScore = clamp(Math.round((wpm / 160) * 90), 25, 100);

  const score = Math.round(hookScore * 0.45 + energyScore * 0.35 + paceScore * 0.2);

  const tags: ViralClip['tags'] = [];
  if (hookScore >= 55) tags.push({ cls: 'hook', label: 'Strong Hook' });
  if (energyScore >= 68) tags.push({ cls: 'energy', label: 'High Energy' });
  if (paceScore >= 65) tags.push({ cls: 'pace', label: 'Fast Pace' });
  if (!tags.length) tags.push({ cls: '', label: 'Clean Segment' });

  const firstSentence = caps[0].text.replace(/[.!?]+$/, '').slice(0, 58);

  return {
    id: `clip-${idx}-${start.toFixed(1)}`,
    start,
    end,
    duration,
    score,
    hookScore,
    energyScore,
    paceScore,
    tags,
    summary: text.length > 150 ? `${text.slice(0, 150)}…` : text,
    suggestedTitle: `${firstSentence} #shorts #youtube`,
  };
}

export function analyzeViralClips(
  captions: CaptionItem[],
  waveform: Float32Array,
  targetLengthSec: number,
): ViralClip[] {
  const active = captions.filter((c) => !c.cut).sort((a, b) => a.start - b.start);
  if (!active.length) return [];

  const candidates: ViralClip[] = [];
  for (let i = 0; i < active.length; i++) {
    const group: CaptionItem[] = [];
    for (let j = i; j < active.length; j++) {
      group.push(active[j]);
      if (active[j].end - active[i].start >= Math.max(8, targetLengthSec * 0.65)) break;
    }
    if (group.length) candidates.push(scoreWindow(group, waveform, i));
  }

  candidates.sort((a, b) => b.score - a.score);

  const picked: ViralClip[] = [];
  for (const cand of candidates) {
    const overlaps = picked.some(
      (p) =>
        Math.min(p.end, cand.end) - Math.max(p.start, cand.start) >
        Math.min(p.duration, cand.duration) * 0.55,
    );
    if (!overlaps) picked.push(cand);
    if (picked.length >= 6) break;
  }
  return picked;
}

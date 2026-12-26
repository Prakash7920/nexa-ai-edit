import type { CaptionItem } from '../types';

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

export function fmtTime(s: number): string {
  const safe = Math.max(0, Number(s) || 0);
  const m = Math.floor(safe / 60);
  const sec = Math.floor(safe % 60);
  const dec = Math.floor((safe % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${dec}`;
}

export function fmtSrtTime(s: number): string {
  const safe = Math.max(0, Number(s) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const sec = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function pickSupportedWebmMime(): string {
  if (typeof window === 'undefined' || !('MediaRecorder' in window)) return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

function parseTimecode(tc: string): number {
  const m = tc.trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export function parseSrtOrVtt(raw: string, startId = 1000): CaptionItem[] {
  const blocks = raw
    .replace(/\r/g, '')
    .replace(/^WEBVTT.*?\n\n/s, '')
    .split(/\n{2,}/);
  const out: CaptionItem[] = [];
  let id = startId;

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const [s, e] = lines[timeIdx].split('-->');
    const start = parseTimecode(s);
    const end = parseTimecode(e);
    const text = lines
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (text) {
      out.push({
        id: id++,
        start,
        end: Math.max(start + 0.4, end),
        text,
        cut: false,
      });
    }
  }
  return out;
}

export function toSrt(captions: CaptionItem[]): string {
  return captions
    .filter((c) => !c.cut)
    .sort((a, b) => a.start - b.start)
    .map(
      (c, i) =>
        `${i + 1}\n${fmtSrtTime(c.start)} --> ${fmtSrtTime(c.end)}\n${c.text}\n`,
    )
    .join('\n');
}

export function toVtt(captions: CaptionItem[]): string {
  return (
    'WEBVTT\n\n' +
    captions
      .filter((c) => !c.cut)
      .sort((a, b) => a.start - b.start)
      .map(
        (c) =>
          `${fmtSrtTime(c.start).replace(',', '.')} --> ${fmtSrtTime(c.end).replace(',', '.')}\n${c.text}\n`,
      )
      .join('\n')
  );
}

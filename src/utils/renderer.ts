import type { CaptionItem, CaptionStyleId, PromptScene, PromptThemeId } from '../types';
import { clamp } from './format';

export const APP_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Tamil", "Latha", Inter, Arial, sans-serif';

export interface RenderOptions {
  mode: 'demo' | 'video';
  videoEl: HTMLVideoElement | null;
  time: number;
  cropX: number;
  style: CaptionStyleId;
  posY: number;
  fontSize: number;
  watermark: boolean;
  wordHighlight: boolean;
  captions: CaptionItem[];
  waveform: Float32Array;
}

export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): { lines: string[][]; words: string[] } {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[][] = [];
  let current: string[] = [];
  for (const word of words) {
    const candidate = [...current, word].join(' ');
    if (ctx.measureText(candidate).width > maxWidth && current.length) {
      lines.push(current);
      current = [word];
    } else {
      current.push(word);
    }
  }
  if (current.length) lines.push(current);
  return { lines, words };
}

function drawSyntheticDemoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  waveform: Float32Array,
  cropX: number,
) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#0f1325');
  g.addColorStop(0.5, '#17122e');
  g.addColorStop(1, '#0b1829');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const orb1x = w * (0.22 + 0.04 * Math.sin(t * 0.8));
  const r1 = ctx.createRadialGradient(orb1x, h * 0.25, 10, orb1x, h * 0.25, w * 0.45);
  r1.addColorStop(0, 'rgba(124,92,255,0.34)');
  r1.addColorStop(1, 'rgba(124,92,255,0)');
  ctx.fillStyle = r1;
  ctx.fillRect(0, 0, w, h);

  const orb2x = w * (0.78 + 0.04 * Math.cos(t * 0.7));
  const r2 = ctx.createRadialGradient(orb2x, h * 0.65, 10, orb2x, h * 0.65, w * 0.42);
  r2.addColorStop(0, 'rgba(0,212,255,0.22)');
  r2.addColorStop(1, 'rgba(0,212,255,0)');
  ctx.fillStyle = r2;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  const centerShift = h > w ? (50 - cropX) * 2.2 : 0;
  const cx = w * 0.5 + centerShift;
  const cy = h * 0.48;
  const scale = Math.min(w, h) / 540;
  const energy = waveform[Math.min(waveform.length - 1, Math.floor(t * 10))] || 0.1;
  const bob = energy * 8 * scale;

  ctx.beginPath();
  ctx.arc(cx, cy - 35 * scale, (78 + energy * 45) * scale, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(0,212,255,${0.12 + energy * 0.35})`;
  ctx.lineWidth = 3 * scale;
  ctx.stroke();

  ctx.fillStyle = '#20263d';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 125 * scale - bob * 0.3, 125 * scale, 105 * scale, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#7c5cff';
  ctx.lineWidth = 3 * scale;
  ctx.beginPath();
  ctx.moveTo(cx - 28 * scale, cy + 32 * scale);
  ctx.lineTo(cx, cy + 66 * scale);
  ctx.lineTo(cx + 28 * scale, cy + 32 * scale);
  ctx.stroke();

  ctx.fillStyle = '#2a3250';
  ctx.beginPath();
  ctx.arc(cx, cy - 28 * scale - bob * 0.4, 56 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#11141d';
  ctx.strokeStyle = energy > 0.25 ? '#00d4ff' : '#4a5578';
  ctx.lineWidth = 2.5 * scale;
  ctx.beginPath();
  ctx.roundRect(cx + 52 * scale, cy + 10 * scale, 22 * scale, 42 * scale, 10 * scale);
  ctx.fill();
  ctx.stroke();

  const barCount = 16;
  const barW = 5 * scale;
  const startX = cx - (barCount * (barW + 4 * scale)) / 2;
  const baseY = h * 0.14;
  for (let i = 0; i < barCount; i++) {
    const barH = (6 + energy * 34 * (0.4 + 0.6 * Math.abs(Math.sin(t * 9 + i * 0.7)))) * scale;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(124,92,255,0.85)' : 'rgba(0,212,255,0.85)';
    ctx.beginPath();
    ctx.roundRect(startX + i * (barW + 4 * scale), baseY - barH / 2, barW, barH, 3);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = `600 ${Math.round(13 * scale)}px ${APP_FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText('DEMO YOUTUBE FOOTAGE · UPLOAD ANY MP4 TO EDIT REAL VIDEO', cx, h * 0.065);
}

function drawCaption(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cap: CaptionItem,
  opts: RenderOptions,
) {
  const isShort = h > w;
  const baseSize = (isShort ? 34 : 30) * (opts.fontSize / 100);
  const maxWidth = w * (isShort ? 0.84 : 0.76);

  ctx.save();
  ctx.font = `${opts.style === 'minimal' ? '650' : '850'} ${Math.round(baseSize)}px ${APP_FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const displayText = opts.style === 'pop' ? cap.text.toUpperCase() : cap.text;
  const { lines, words } = wrapLines(ctx, displayText, maxWidth);
  const lineH = baseSize * 1.32;
  const totalH = lines.length * lineH;
  const centerY = h * (opts.posY / 100);
  let y = centerY - totalH / 2 + lineH / 2;

  const prog = clamp((opts.time - cap.start) / Math.max(0.1, cap.end - cap.start), 0, 0.999);
  const activeIdx = Math.floor(prog * words.length);

  if (opts.style === 'minimal' || opts.style === 'neon') {
    const widest = Math.max(...lines.map((l) => ctx.measureText(l.join(' ')).width));
    if (opts.style === 'minimal') {
      ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
      ctx.beginPath();
      ctx.roundRect(w / 2 - widest / 2 - 20, centerY - totalH / 2 - 12, widest + 40, totalH + 24, 12);
      ctx.fill();
    } else {
      const ng = ctx.createLinearGradient(w / 2 - widest / 2, 0, w / 2 + widest / 2, 0);
      ng.addColorStop(0, 'rgba(124, 92, 255, 0.93)');
      ng.addColorStop(1, 'rgba(0, 180, 230, 0.93)');
      ctx.fillStyle = ng;
      ctx.shadowColor = 'rgba(124, 92, 255, 0.55)';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.roundRect(w / 2 - widest / 2 - 22, centerY - totalH / 2 - 12, widest + 44, totalH + 24, 14);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  let cursor = 0;
  for (const line of lines) {
    const lineW = ctx.measureText(line.join(' ')).width;
    let x = w / 2 - lineW / 2;
    for (const word of line) {
      const isActive = opts.wordHighlight && cursor === activeIdx;
      const ww = ctx.measureText(`${word} `).width;
      if (opts.style === 'pop') {
        ctx.lineWidth = Math.max(5, baseSize * 0.19);
        ctx.strokeStyle = '#000';
        ctx.lineJoin = 'round';
        ctx.strokeText(word, x, y);
        ctx.fillStyle = isActive ? '#ffd60a' : '#ffffff';
        ctx.fillText(word, x, y);
      } else if (opts.style === 'tamil') {
        ctx.lineWidth = Math.max(4, baseSize * 0.16);
        ctx.strokeStyle = 'rgba(5, 8, 14, 0.95)';
        ctx.lineJoin = 'round';
        ctx.strokeText(word, x, y);
        ctx.fillStyle = isActive ? '#5ef2c2' : '#f7fffc';
        ctx.fillText(word, x, y);
      } else {
        ctx.fillStyle = isActive && opts.style === 'minimal' ? '#7ee8ff' : '#ffffff';
        ctx.fillText(word, x, y);
      }
      x += ww;
      cursor++;
    }
    y += lineH;
  }
  ctx.restore();
}

export function renderStudioFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: RenderOptions,
): void {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (opts.mode === 'video' && opts.videoEl && opts.videoEl.readyState >= 2) {
    const vw = opts.videoEl.videoWidth || 16;
    const vh = opts.videoEl.videoHeight || 9;
    const vRatio = vw / vh;
    const cRatio = w / h;
    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;
    if (vRatio > cRatio) {
      sw = vh * cRatio;
      sx = (vw - sw) * (opts.cropX / 100);
    } else {
      sh = vw / cRatio;
      sy = (vh - sh) * 0.5;
    }
    ctx.drawImage(opts.videoEl, sx, sy, sw, sh, 0, 0, w, h);
  } else {
    drawSyntheticDemoFrame(ctx, w, h, opts.time, opts.waveform, opts.cropX);
  }

  const activeCap = opts.captions.find(
    (c) => !c.cut && opts.time >= c.start && opts.time <= c.end,
  );
  if (activeCap) {
    drawCaption(ctx, w, h, activeCap, opts);
  }

  if (opts.watermark) {
    ctx.save();
    const pad = Math.round(w * 0.025);
    ctx.font = `700 ${Math.max(12, Math.round(w * 0.019))}px ${APP_FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 6;
    ctx.fillText('NEXA AI EDIT', w - pad, pad);
    ctx.restore();
  }
  ctx.restore();
}

export const PROMPT_THEMES: Record<PromptThemeId, [string, string, string, string]> = {
  violet: ['#0e0b22', '#2d1b69', '#7c5cff', '#00d4ff'],
  cyan: ['#06131c', '#0b3847', '#00d4ff', '#16d99a'],
  sunset: ['#1d0c18', '#5c1f35', '#ff4d6d', '#fbbf24'],
  emerald: ['#071915', '#0e4234', '#16d99a', '#7ee8ff'],
};

export function renderPromptShortFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  scenes: PromptScene[],
  secPerScene: number,
  theme: PromptThemeId,
  watermark: boolean,
): void {
  const total = Math.max(0.1, secPerScene * scenes.length);
  const idx = Math.min(scenes.length - 1, Math.floor((t % total) / secPerScene));
  const localT = (t % secPerScene) / secPerScene;
  const scene = scenes[idx] ?? { id: '0', role: 'HOOK', text: '' };
  const [c0, c1, c2, c3] = PROMPT_THEMES[theme] ?? PROMPT_THEMES.violet;

  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, c0);
  g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 3; i++) {
    const ox = w * (0.2 + i * 0.3 + 0.08 * Math.sin(t * 0.9 + i * 2.1));
    const oy = h * (0.25 + i * 0.25 + 0.06 * Math.cos(t * 0.7 + i));
    const rg = ctx.createRadialGradient(ox, oy, 10, ox, oy, 220);
    rg.addColorStop(0, i % 2 === 0 ? `${c2}44` : `${c3}33`);
    rg.addColorStop(1, 'transparent');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  const gap = 8;
  const barW = (w - 48 - gap * (scenes.length - 1)) / Math.max(1, scenes.length);
  for (let i = 0; i < scenes.length; i++) {
    const x = 24 + i * (barW + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.roundRect(x, 28, barW, 6, 4);
    ctx.fill();
    const fill = i < idx ? 1 : i === idx ? localT : 0;
    if (fill > 0) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(x, 28, barW * fill, 6, 4);
      ctx.fill();
    }
  }

  const popScale = localT < 0.14 ? 0.85 + (localT / 0.14) * 0.18 : 1;
  ctx.save();
  ctx.translate(w / 2, h * 0.44);
  ctx.scale(popScale, popScale);

  ctx.font = `800 18px ${APP_FONT_STACK}`;
  const roleW = ctx.measureText(scene.role).width + 28;
  ctx.fillStyle = c2;
  ctx.beginPath();
  ctx.roundRect(-roleW / 2, -165, roleW, 34, 99);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(scene.role, 0, -148);

  ctx.font = `850 48px ${APP_FONT_STACK}`;
  const { lines, words } = wrapLines(ctx, scene.text, w * 0.82);
  const activeW = Math.floor(clamp(localT * 1.15, 0, 0.999) * words.length);
  const lh = 62;
  let y = -((lines.length - 1) * lh) / 2;
  let cursor = 0;

  ctx.textAlign = 'left';
  for (const line of lines) {
    const lw = ctx.measureText(line.join(' ')).width;
    let x = -lw / 2;
    for (const word of line) {
      const ww = ctx.measureText(`${word} `).width;
      const isAct = cursor === activeW;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineJoin = 'round';
      ctx.strokeText(word, x, y);
      ctx.fillStyle = isAct ? c3 : '#ffffff';
      ctx.fillText(word, x, y);
      x += ww;
      cursor++;
    }
    y += lh;
  }
  ctx.restore();

  if (watermark) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `700 16px ${APP_FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('NEXA AI EDIT · ZERO-API SHORT', w / 2, h - 46);
  }
}

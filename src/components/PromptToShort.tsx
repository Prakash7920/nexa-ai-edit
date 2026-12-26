import React, { useEffect, useRef, useState } from 'react';
import { Download, Play, Plus, Square, Trash2 } from 'lucide-react';
import type { PromptScene, PromptThemeId } from '../types';
import { renderPromptShortFrame } from '../utils/renderer';
import { downloadBlob, pickSupportedWebmMime } from '../utils/format';

interface PromptToShortProps {
  onToast: (msg: string, type?: 'ok' | 'warn' | 'err') => void;
}

const INITIAL_SCENES: PromptScene[] = [
  { id: 's1', role: 'HOOK', text: '3 Zero-Cost AI Hacks for YouTube Creators' },
  { id: 's2', role: 'POINT 1', text: 'Cut awkward silences right inside your browser' },
  { id: 's3', role: 'POINT 2', text: 'Run offline Whisper captions for ₹0 forever' },
  { id: 's4', role: 'POINT 3', text: 'Export 9:16 Shorts as MP4 with FFmpeg WASM' },
  { id: 's5', role: 'CTA', text: 'Save this & create smarter with Nexa AI Edit!' },
];

const PRESETS = [
  { label: 'YouTube Hacks', prompt: '3 AI hacks for YouTube creators' },
  { label: 'Tanglish Growth', prompt: 'Tamil tech creators grow faster in 2027' },
  { label: '₹0 Stack Hook', prompt: 'Stop wasting money on video editing tools' },
];

export const PromptToShort: React.FC<PromptToShortProps> = ({ onToast }) => {
  const [prompt, setPrompt] = useState('3 Zero-Cost AI Hacks for YouTube Creators');
  const [theme, setTheme] = useState<PromptThemeId>('violet');
  const [secPerScene, setSecPerScene] = useState(3.2);
  const [scenes, setScenes] = useState<PromptScene[]>(INITIAL_SCENES);
  const [useVoice, setUseVoice] = useState(false);
  const [watermark, setWatermark] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState('Ready · 100% browser rendered');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tRef = useRef(0.6);
  const lastSpokenRef = useRef(-1);

  const drawAt = (t: number) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    renderPromptShortFrame(ctx, 540, 960, t, scenes, secPerScene, theme, watermark);
  };

  useEffect(() => {
    drawAt(tRef.current);
  }, [scenes, secPerScene, theme, watermark]);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastNow = performance.now();
    tRef.current = 0;
    lastSpokenRef.current = -1;

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      tRef.current += dt;
      const total = secPerScene * scenes.length;
      const idx = Math.floor(tRef.current / secPerScene);

      if (
        useVoice &&
        idx < scenes.length &&
        idx !== lastSpokenRef.current &&
        'speechSynthesis' in window
      ) {
        lastSpokenRef.current = idx;
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(scenes[idx].text);
        u.rate = 1.05;
        speechSynthesis.speak(u);
      }

      if (tRef.current >= total) {
        setPlaying(false);
        setStatus('Preview finished');
        tRef.current = 0;
        drawAt(0.4);
        return;
      }
      drawAt(tRef.current);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    };
  }, [playing, scenes, secPerScene, useVoice, theme, watermark]);

  const buildScenes = (topicRaw: string) => {
    const topic = topicRaw.trim() || 'YouTube Growth Secrets';
    setScenes([
      { id: `${Date.now()}-1`, role: 'HOOK', text: `Wait! Stop scrolling — ${topic}` },
      { id: `${Date.now()}-2`, role: 'POINT 1', text: `Why most creators miss out on ${topic.split(' ').slice(0, 4).join(' ')}` },
      { id: `${Date.now()}-3`, role: 'POINT 2', text: 'Use 100% browser-side editing — zero APIs, zero monthly fees' },
      { id: `${Date.now()}-4`, role: 'POINT 3', text: 'Auto-crop to 9:16 with bold captions & fast jump cuts' },
      { id: `${Date.now()}-5`, role: 'CTA', text: 'Try Nexa AI Edit free & subscribe for creator tips!' },
    ]);
    tRef.current = 0.2;
    onToast('Generated 5 kinetic Short scenes locally!', 'ok');
  };

  const handleExport = async () => {
    if (!canvasRef.current || !('MediaRecorder' in window)) {
      onToast('MediaRecorder is not supported in this browser.', 'err');
      return;
    }
    setPlaying(false);
    setExporting(true);
    const total = secPerScene * scenes.length;
    const mimeType = pickSupportedWebmMime();
    const stream = canvasRef.current.captureStream(30);
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      downloadBlob(blob, 'nexa-prompt-short.webm');
      setExporting(false);
      setStatus(`Downloaded nexa-prompt-short.webm (${(blob.size / 1024).toFixed(0)} KB)`);
      onToast('Prompt Short downloaded as .webm!', 'ok');
    };
    recorder.start();
    const start = performance.now();
    while (true) {
      const elapsed = (performance.now() - start) / 1000;
      if (elapsed >= total) break;
      drawAt(elapsed);
      setStatus(`Rendering ${Math.round((elapsed / total) * 100)}%...`);
      await new Promise((r) => setTimeout(r, 33));
    }
    recorder.stop();
  };

  return (
    <div className="page-wrap">
      <div className="hero-bar">
        <div>
          <h2>Prompt → Short (Zero-API Motion Generator)</h2>
          <p>
            No expensive video-gen GPUs or APIs. Turn any prompt into a crisp{' '}
            <strong>9:16 kinetic typography Short</strong> with browser voiceover and direct
            download.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {PRESETS.map((p) => (
            <button
              key={p.label}
              className="btn-sm"
              onClick={() => {
                setPrompt(p.prompt);
                buildScenes(p.prompt);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="pts-grid">
        <div className="panel" style={{ padding: 16, gap: 14 }}>
          <div className="field">
            <label>Your Topic / Prompt</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                style={{ flex: 1 }}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Enter a YouTube Shorts topic..."
              />
              <button className="btn-primary" onClick={() => buildScenes(prompt)}>
                Generate Scenes
              </button>
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label>Visual Theme</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as PromptThemeId)}
              >
                <option value="violet">Midnight Violet</option>
                <option value="cyan">Cyber Teal</option>
                <option value="sunset">Sunset Fire</option>
                <option value="emerald">Creator Emerald</option>
              </select>
            </div>
            <div className="field">
              <label>Seconds Per Scene</label>
              <select
                value={secPerScene}
                onChange={(e) => setSecPerScene(Number(e.target.value))}
              >
                <option value={2.5}>2.5s (Fast Viral)</option>
                <option value={3.2}>3.2s (Balanced)</option>
                <option value={4.2}>4.2s (Readable)</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label>Editable Scenes</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {scenes.map((sc, i) => (
                <div className="scene-row" key={sc.id}>
                  <div className="scene-badge">{sc.role}</div>
                  <input
                    type="text"
                    value={sc.text}
                    onChange={(e) => {
                      const next = [...scenes];
                      next[i] = { ...sc, text: e.target.value };
                      setScenes(next);
                    }}
                  />
                  <button
                    className="btn-sm btn-icon"
                    title="Remove scene"
                    onClick={() => {
                      if (scenes.length > 1) setScenes(scenes.filter((s) => s.id !== sc.id));
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
            <button
              className="btn-sm"
              style={{ justifyContent: 'center', borderStyle: 'dashed' }}
              onClick={() =>
                setScenes([
                  ...scenes,
                  { id: `${Date.now()}`, role: `SCENE ${scenes.length + 1}`, text: 'Add punchy line...' },
                ])
              }
            >
              <Plus size={13} /> Add Scene
            </button>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={useVoice} onChange={(e) => setUseVoice(e.target.checked)} />
              Browser voiceover preview
            </label>
            <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={watermark} onChange={(e) => setWatermark(e.target.checked)} />
              Nexa watermark
            </label>
          </div>
        </div>

        <div className="pts-preview-box">
          <canvas ref={canvasRef} width={540} height={960} className="pts-canvas" />
          <div style={{ display: 'flex', gap: 8, width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              className="btn-cyan"
              disabled={exporting}
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? <Square size={13} /> : <Play size={13} />}
              {playing ? 'Stop Preview' : 'Preview Short'}
            </button>
            <button className="btn-primary" disabled={exporting} onClick={handleExport}>
              <Download size={13} /> {exporting ? 'Rendering...' : 'Download .WebM'}
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            {status}
          </div>
        </div>
      </div>
    </div>
  );
};

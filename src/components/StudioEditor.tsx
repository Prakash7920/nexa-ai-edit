import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Cpu,
  FileText,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sliders,
  Video,
  X,
} from 'lucide-react';
import type {
  AspectRatio,
  CaptionItem,
  CaptionStyleId,
  CutRegion,
  InspectorTab,
} from '../types';
import { clamp, fmtTime } from '../utils/format';
import { detectSilenceRegions, mergeCutIntervals } from '../utils/audio';
import { renderStudioFrame } from '../utils/renderer';

interface StudioEditorProps {
  mode: 'demo' | 'video';
  videoName: string;
  uploadedFile: File | null;
  videoElRef: React.RefObject<HTMLVideoElement | null>;
  duration: number;
  currentTime: number;
  playing: boolean;
  speed: number;
  aspect: AspectRatio;
  cropX: number;
  styleId: CaptionStyleId;
  posY: number;
  fontSize: number;
  watermark: boolean;
  wordHighlight: boolean;
  skipCuts: boolean;
  captions: CaptionItem[];
  cuts: CutRegion[];
  waveform: Float32Array;
  cutFlash: boolean;
  whisperBusy: boolean;
  whisperStatus: string;
  whisperProgress: number;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onChangeSpeed: (s: number) => void;
  onChangeAspect: (a: AspectRatio) => void;
  onChangeCropX: (v: number) => void;
  onChangeStyle: (s: CaptionStyleId) => void;
  onChangePosY: (v: number) => void;
  onChangeFontSize: (v: number) => void;
  onChangeWatermark: (v: boolean) => void;
  onChangeWordHighlight: (v: boolean) => void;
  onChangeSkipCuts: (v: boolean) => void;
  onResetDemo: () => void;
  onUpdateCaptions: (next: CaptionItem[]) => void;
  onUpdateCuts: (next: CutRegion[]) => void;
  onImportSrt: () => void;
  onOpenPasteScript: () => void;
  onRunWhisper: (model: string, language: string) => void;
  onToast: (msg: string, type?: 'ok' | 'warn' | 'err') => void;
}

export const StudioEditor: React.FC<StudioEditorProps> = ({
  mode,
  videoName,
  uploadedFile,
  videoElRef,
  duration,
  currentTime,
  playing,
  speed,
  aspect,
  cropX,
  styleId,
  posY,
  fontSize,
  watermark,
  wordHighlight,
  skipCuts,
  captions,
  cuts,
  waveform,
  cutFlash,
  whisperBusy,
  whisperStatus,
  whisperProgress,
  onTogglePlay,
  onSeek,
  onChangeSpeed,
  onChangeAspect,
  onChangeCropX,
  onChangeStyle,
  onChangePosY,
  onChangeFontSize,
  onChangeWatermark,
  onChangeWordHighlight,
  onChangeSkipCuts,
  onResetDemo,
  onUpdateCaptions,
  onUpdateCuts,
  onImportSrt,
  onOpenPasteScript,
  onRunWhisper,
  onToast,
}) => {
  const [inspTab, setInspTab] = useState<InspectorTab>('captions');
  const [threshold, setThreshold] = useState(18);
  const [minSil, setMinSil] = useState(0.6);
  const [padSec, setPadSec] = useState(0.08);
  const [dictateLang, setDictateLang] = useState('en-IN');
  const [dictating, setDictating] = useState(false);
  const [whisperModel, setWhisperModel] = useState('Xenova/whisper-tiny');
  const [whisperLang, setWhisperLang] = useState('auto');

  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const timelineRef = useRef<HTMLCanvasElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const scrubbingRef = useRef(false);

  const mergedCuts = mergeCutIntervals(cuts, captions);
  const cutTotal = mergedCuts.reduce((acc, c) => acc + (c.end - c.start), 0);
  const finalDur = Math.max(0, duration - cutTotal);

  // Render preview canvas whenever state changes
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    canvas.width = aspect === '9:16' ? 540 : 960;
    canvas.height = aspect === '9:16' ? 960 : 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderStudioFrame(ctx, canvas.width, canvas.height, {
      mode,
      videoEl: videoElRef.current,
      time: currentTime,
      cropX,
      style: styleId,
      posY,
      fontSize,
      watermark,
      wordHighlight,
      captions,
      waveform,
    });
  }, [
    mode,
    currentTime,
    aspect,
    cropX,
    styleId,
    posY,
    fontSize,
    watermark,
    wordHighlight,
    captions,
    waveform,
    videoElRef,
  ]);

  // Draw waveform timeline
  const drawTimeline = () => {
    const canvas = timelineRef.current;
    const wrap = canvas?.parentElement;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(300, rect.width);
    const H = Math.max(80, rect.height);
    if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Ruler ticks
    ctx.fillStyle = '#5f6982';
    ctx.font = '10px ui-monospace, monospace';
    const step = duration > 180 ? 30 : duration > 60 ? 10 : 5;
    for (let s = 0; s <= duration; s += step) {
      const x = (s / Math.max(0.1, duration)) * W;
      ctx.fillRect(x, 0, 1, 8);
      ctx.fillText(fmtTime(s).slice(0, 5), x + 4, 15);
    }

    // Caption blocks
    for (const c of captions) {
      const x1 = (c.start / Math.max(0.1, duration)) * W;
      const x2 = (c.end / Math.max(0.1, duration)) * W;
      ctx.fillStyle = c.cut ? 'rgba(255,77,109,0.22)' : 'rgba(124,92,255,0.26)';
      ctx.strokeStyle = c.cut ? 'rgba(255,77,109,0.6)' : 'rgba(124,92,255,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x1, H - 24, Math.max(3, x2 - x1), 16, 4);
      ctx.fill();
      ctx.stroke();
    }

    // Waveform
    const barCount = Math.min(waveform.length, Math.floor(W / 3));
    const waveMidY = 50;
    const maxAmp = 28;
    for (let i = 0; i < barCount; i++) {
      const pIdx = Math.floor((i / Math.max(1, barCount)) * waveform.length);
      const val = waveform[pIdx] ?? 0;
      const amp = val * maxAmp;
      const x = (i / Math.max(1, barCount)) * W;
      ctx.fillStyle =
        val < threshold / 100 ? 'rgba(120,130,160,0.35)' : 'rgba(0,212,255,0.74)';
      ctx.fillRect(x, waveMidY - amp, 2, Math.max(2, amp * 2));
    }

    // Cut overlays
    for (const c of mergedCuts) {
      const x1 = (c.start / Math.max(0.1, duration)) * W;
      const x2 = (c.end / Math.max(0.1, duration)) * W;
      ctx.fillStyle = 'rgba(255,77,109,0.25)';
      ctx.fillRect(x1, 0, Math.max(2, x2 - x1), H);
      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(x1, 0, 1, H);
      ctx.fillRect(x2, 0, 1, H);
    }

    // Playhead
    const px = (currentTime / Math.max(0.1, duration)) * W;
    ctx.fillStyle = '#fff';
    ctx.fillRect(px - 1, 0, 2, H);
    ctx.beginPath();
    ctx.arc(px, 6, 5, 0, Math.PI * 2);
    ctx.fill();
  };

  useEffect(() => {
    drawTimeline();
  }, [currentTime, duration, captions, cuts, waveform, threshold]);

  useEffect(() => {
    const onResize = () => drawTimeline();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  const handleScrub = (clientX: number) => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect) return;
    onSeek(clamp((clientX - rect.left) / rect.width, 0, 1) * duration);
  };

  const runSilenceCut = () => {
    const detected = detectSilenceRegions(waveform, threshold, minSil, padSec);
    onUpdateCuts(detected);
    const saved = detected.reduce((acc, c) => acc + (c.end - c.start), 0);
    onToast(
      detected.length
        ? `Auto-cut ${detected.length} silences (saved ${saved.toFixed(1)}s!)`
        : 'No silences detected at this threshold.',
      detected.length ? 'ok' : 'warn',
    );
  };

  const toggleDictate = () => {
    const SR =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SR) {
      onToast('Web Speech API unavailable in this browser. Use Whisper WASM or Import SRT!', 'err');
      return;
    }
    if (dictating && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    const rec = new SR() as {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (ev: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void;
      onerror: (ev: { error: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = dictateLang;
    rec.continuous = true;
    rec.interimResults = false;
    recognitionRef.current = rec;
    setDictating(true);
    let segStart = currentTime;
    rec.onresult = (ev) => {
      const additions: CaptionItem[] = [];
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) {
          const text = ev.results[i][0].transcript.trim();
          if (text) {
            const end = Math.min(duration, segStart + Math.max(2.2, text.split(/\s+/).length * 0.45));
            additions.push({ id: Date.now() + i, start: segStart, end, text, cut: false });
            segStart = Math.min(duration - 0.4, end + 0.2);
          }
        }
      }
      if (additions.length) onUpdateCaptions([...captions, ...additions].sort((a, b) => a.start - b.start));
    };
    rec.onerror = (ev) => onToast(`Dictation note: ${ev.error}`, 'warn');
    rec.onend = () => setDictating(false);
    try {
      rec.start();
      onToast(`Listening (${dictateLang}) — speak captions live!`, 'ok');
    } catch {
      setDictating(false);
    }
  };

  const sortedCaps = [...captions].sort((a, b) => a.start - b.start);

  return (
    <>
      <div className="studio-grid">
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <Video size={13} /> Live Preview
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="seg-group">
                <button
                  className={`seg-btn ${aspect === '16:9' ? 'active' : ''}`}
                  onClick={() => onChangeAspect('16:9')}
                >
                  16:9 YouTube
                </button>
                <button
                  className={`seg-btn ${aspect === '9:16' ? 'active' : ''}`}
                  onClick={() => onChangeAspect('9:16')}
                >
                  9:16 Short
                </button>
              </div>
              <button className="btn-sm" onClick={onResetDemo}>
                <RotateCcw size={12} /> Demo
              </button>
            </div>
          </div>

          <div className="stage-wrap">
            <div className="source-badge">
              <span className="dot-live" /> {mode === 'video' ? `Local: ${videoName}` : videoName}
            </div>
            <div className={`cut-flash ${cutFlash ? 'show' : ''}`}>Auto-skipping cut</div>
            <canvas ref={previewRef} className="preview-canvas" />
          </div>

          <div className="transport">
            <div className="transport-left">
              <button
                className="btn-primary btn-sm"
                style={{ minWidth: 84, justifyContent: 'center' }}
                onClick={onTogglePlay}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button className="btn-sm" onClick={() => onSeek(currentTime - 5)}>-5s</button>
              <button className="btn-sm" onClick={() => onSeek(currentTime + 5)}>+5s</button>
              <div className="timecode">
                <strong>{fmtTime(currentTime)}</strong> / {fmtTime(duration)}
              </div>
            </div>
            <div className="transport-right">
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={skipCuts}
                  onChange={(e) => onChangeSkipCuts(e.target.checked)}
                />
                Skip cuts live
              </label>
              <select
                value={speed}
                onChange={(e) => onChangeSpeed(Number(e.target.value))}
                style={{ padding: '4px 6px', fontSize: 12 }}
              >
                <option value={0.75}>0.75x</option>
                <option value={1}>1x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2x</option>
              </select>
            </div>
          </div>
        </section>

        <aside className="panel">
          <div className="inspector-tabs">
            <button
              className={`insp-tab ${inspTab === 'captions' ? 'active' : ''}`}
              onClick={() => setInspTab('captions')}
            >
              <FileText size={12} /> Captions
            </button>
            <button
              className={`insp-tab ${inspTab === 'style' ? 'active' : ''}`}
              onClick={() => setInspTab('style')}
            >
              <Sliders size={12} /> Style & Crop
            </button>
            <button
              className={`insp-tab ${inspTab === 'silence' ? 'active' : ''}`}
              onClick={() => setInspTab('silence')}
            >
              <AudioLines size={12} /> Silence Cut
            </button>
          </div>

          {inspTab === 'captions' && (
            <div className="insp-pane">
              {/* Offline Whisper WASM Card */}
              <div className="whisper-box">
                <div className="whisper-title">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Cpu size={13} /> Offline AI Auto-Transcribe (Whisper WASM)
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--accent-2)' }}>NO API</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 94px', gap: 6 }}>
                  <select
                    value={whisperModel}
                    onChange={(e) => setWhisperModel(e.target.value)}
                    disabled={whisperBusy}
                    style={{ fontSize: 11.5, padding: '4px 6px' }}
                  >
                    <option value="Xenova/whisper-tiny">whisper-tiny (Fast ~40MB)</option>
                    <option value="Xenova/whisper-base">whisper-base (Better ~75MB)</option>
                  </select>
                  <select
                    value={whisperLang}
                    onChange={(e) => setWhisperLang(e.target.value)}
                    disabled={whisperBusy}
                    style={{ fontSize: 11.5, padding: '4px 6px' }}
                  >
                    <option value="auto">Auto</option>
                    <option value="english">English</option>
                    <option value="tamil">Tamil</option>
                  </select>
                </div>
                <button
                  className="btn-primary btn-sm"
                  style={{ justifyContent: 'center' }}
                  disabled={whisperBusy}
                  onClick={() => {
                    if (!uploadedFile) {
                      onToast('Upload a real MP4/WebM first to run offline Whisper WASM!', 'warn');
                      return;
                    }
                    onRunWhisper(whisperModel, whisperLang);
                  }}
                >
                  {whisperBusy && <Loader2 size={12} className="spin" />}
                  {whisperBusy ? 'Transcribing locally...' : 'Auto-Transcribe Uploaded Video'}
                </button>
                {whisperStatus && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{whisperStatus}</div>
                    {whisperBusy && (
                      <div className="progress-bar" style={{ height: 5 }}>
                        <div className="progress-fill" style={{ width: `${whisperProgress}%` }} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  className={`btn-sm ${dictating ? 'btn-danger' : 'btn-cyan'}`}
                  onClick={toggleDictate}
                >
                  <Mic size={12} /> {dictating ? 'Stop' : 'Live Dictate'}
                </button>
                <select
                  value={dictateLang}
                  onChange={(e) => setDictateLang(e.target.value)}
                  style={{ padding: '3px 6px', fontSize: 11.5 }}
                >
                  <option value="en-IN">en-IN (Tanglish)</option>
                  <option value="ta-IN">ta-IN (தமிழ்)</option>
                  <option value="en-US">en-US</option>
                </select>
                <button className="btn-sm" onClick={onImportSrt}>Import SRT</button>
                <button className="btn-sm" onClick={onOpenPasteScript}>Paste Script</button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {sortedCaps.map((cap) => {
                  const active = currentTime >= cap.start && currentTime <= cap.end;
                  return (
                    <div
                      key={cap.id}
                      className={`cap-card ${active ? 'active' : ''} ${cap.cut ? 'is-cut' : ''}`}
                    >
                      <div className="cap-meta">
                        <span className="cap-time" onClick={() => onSeek(cap.start)}>
                          {fmtTime(cap.start)} → {fmtTime(cap.end)}
                        </span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            className={`btn-sm ${cap.cut ? 'btn-success' : 'btn-danger'}`}
                            onClick={() =>
                              onUpdateCaptions(
                                captions.map((c) => (c.id === cap.id ? { ...c, cut: !c.cut } : c)),
                              )
                            }
                          >
                            {cap.cut ? 'Restore' : 'Cut'}
                          </button>
                          <button
                            className="btn-sm btn-icon"
                            onClick={() => onUpdateCaptions(captions.filter((c) => c.id !== cap.id))}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                      <textarea
                        value={cap.text}
                        onChange={(e) =>
                          onUpdateCaptions(
                            captions.map((c) => (c.id === cap.id ? { ...c, text: e.target.value } : c)),
                          )
                        }
                      />
                    </div>
                  );
                })}
              </div>

              <button
                className="btn-sm"
                style={{ justifyContent: 'center', borderStyle: 'dashed' }}
                onClick={() =>
                  onUpdateCaptions([
                    ...captions,
                    {
                      id: Date.now(),
                      start: Number(currentTime.toFixed(1)),
                      end: Math.min(duration, Number((currentTime + 3).toFixed(1))),
                      text: 'New caption text...',
                      cut: false,
                    },
                  ])
                }
              >
                <Plus size={12} /> Add Caption at Current Time
              </button>
            </div>
          )}

          {inspTab === 'style' && (
            <div className="insp-pane">
              <div className="field">
                <label>Caption Preset</label>
                <div className="style-grid">
                  {(
                    [
                      { id: 'pop', name: 'Hormozi Pop', sample: <span style={{ color: '#ffd60a', textShadow: '0 2px 0 #000' }}>VIRAL <span style={{ color: '#fff' }}>POP</span></span> },
                      { id: 'neon', name: 'Cyber Pill', sample: <span style={{ background: 'linear-gradient(90deg,#7c5cff,#00d4ff)', padding: '2px 7px', borderRadius: 5, color: '#fff', fontSize: 11 }}>NEON GLOW</span> },
                      { id: 'minimal', name: 'Minimal Dark', sample: <span style={{ background: 'rgba(0,0,0,0.75)', padding: '2px 7px', borderRadius: 4, fontWeight: 600, fontSize: 12 }}>Clean Box</span> },
                      { id: 'tamil', name: 'Tamil Crisp', sample: <span style={{ color: '#7ef9d0', fontSize: 13 }}>தமிழ் Bold</span> },
                    ] as const
                  ).map((st) => (
                    <div
                      key={st.id}
                      className={`style-card ${styleId === st.id ? 'active' : ''}`}
                      onClick={() => onChangeStyle(st.id)}
                    >
                      <div className="style-sample">{st.sample}</div>
                      <div className="style-name">{st.name}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="divider" />

              <div className="field">
                <label>Vertical Position <span>{posY}%</span></label>
                <input type="range" min={18} max={90} value={posY} onChange={(e) => onChangePosY(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Caption Size <span>{fontSize}%</span></label>
                <input type="range" min={65} max={150} value={fontSize} onChange={(e) => onChangeFontSize(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>9:16 Reframe Pan <span>{cropX}%</span></label>
                <input type="range" min={0} max={100} value={cropX} onChange={(e) => onChangeCropX(Number(e.target.value))} />
              </div>

              <div className="divider" />

              <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={watermark} onChange={(e) => onChangeWatermark(e.target.checked)} />
                Show subtle “Nexa AI Edit” watermark
              </label>
              <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" checked={wordHighlight} onChange={(e) => onChangeWordHighlight(e.target.checked)} />
                Active word karaoke highlight
              </label>
            </div>
          )}

          {inspTab === 'silence' && (
            <div className="insp-pane">
              <div className="info-note">
                <strong>Real Local Audio Engine:</strong> Nexa decodes audio using{' '}
                <code>Web Audio API</code> (zero upload, zero API) and cuts quiet pauses automatically.
              </div>
              <div className="field">
                <label>Silence Threshold <span>{threshold}%</span></label>
                <input type="range" min={5} max={45} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Min Silence Duration <span>{minSil.toFixed(1)}s</span></label>
                <input type="range" min={0.2} max={2.5} step={0.1} value={minSil} onChange={(e) => setMinSil(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Keep Padding <span>{padSec.toFixed(2)}s</span></label>
                <input type="range" min={0} max={0.25} step={0.02} value={padSec} onChange={(e) => setPadSec(Number(e.target.value))} />
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={runSilenceCut}>
                  Auto-Cut Silences
                </button>
                <button className="btn-danger" onClick={() => { onUpdateCuts([]); onToast('Cleared cut regions.', 'ok'); }}>
                  Clear
                </button>
              </div>

              <div className="divider" />
              <div className="panel-title">Detected Cut Regions ({cuts.length})</div>
              {cuts.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                  No cut regions yet. Click “Auto-Cut Silences”.
                </div>
              ) : (
                cuts.map((c, idx) => (
                  <div
                    key={`${c.start}-${idx}`}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      background: '#0c0f16', border: '1px solid var(--border)',
                      borderRadius: 7, padding: '6px 9px', fontSize: 12,
                    }}
                  >
                    <span
                      style={{ fontFamily: 'var(--mono)', color: '#ff9eb0', cursor: 'pointer' }}
                      onClick={() => onSeek(Math.max(0, c.start - 0.5))}
                    >
                      {fmtTime(c.start)} → {fmtTime(c.end)} ({(c.end - c.start).toFixed(1)}s)
                    </span>
                    <button
                      className="btn-sm btn-icon"
                      onClick={() => onUpdateCuts(cuts.filter((_, i) => i !== idx))}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Timeline Dock */}
      <section className="timeline-dock">
        <div className="timeline-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="panel-title">
              <AudioLines size={13} /> Audio Waveform & Cut Timeline
            </div>
            <button className="btn-cyan btn-sm" onClick={runSilenceCut}>
              <Scissors size={12} /> Auto-Cut Silences
            </button>
            <button
              className="btn-sm"
              onClick={() => {
                const start = Number(currentTime.toFixed(2));
                const end = Math.min(duration, Number((start + 1.5).toFixed(2)));
                if (end - start < 0.2) return;
                onUpdateCuts([...cuts, { start, end, source: 'manual' }]);
                onToast(`Marked cut ${fmtTime(start)} → ${fmtTime(end)}`, 'ok');
              }}
            >
              Mark Cut Here
            </button>
          </div>
          <div className="timeline-stats">
            <span className="stat-pill">Original: {fmtTime(duration)}</span>
            <span className="stat-pill cuts">Cut: {cutTotal.toFixed(1)}s</span>
            <span className="stat-pill saved">Final Output: {fmtTime(finalDur)}</span>
          </div>
        </div>
        <div className="timeline-canvas-wrap">
          <canvas
            ref={timelineRef}
            onPointerDown={(e) => {
              scrubbingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              handleScrub(e.clientX);
            }}
            onPointerMove={(e) => {
              if (scrubbingRef.current) handleScrub(e.clientX);
            }}
            onPointerUp={() => {
              scrubbingRef.current = false;
            }}
          />
        </div>
      </section>
    </>
  );
};

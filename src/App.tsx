import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type {
  AspectRatio,
  BgmSettings,
  BrandKit,
  CaptionItem,
  CaptionStyleId,
  CutRegion,
  ExportRange,
  SavedProject,
  ToastItem,
  ViewMode,
  ViralClip,
} from './types';
import {
  buildDemoWaveform,
  decodeWaveformFromFile,
  DEFAULT_CAPTIONS,
  DEMO_DURATION,
  extract16kMonoAudio,
  mergeCutIntervals,
} from './utils/audio';
import { parseSrtOrVtt } from './utils/format';
import { DEFAULT_BRAND_KIT } from './utils/renderer';
import { analyzeViralClips } from './utils/viral';
import { deleteProject, loadSavedProjects, saveProject } from './utils/storage';
import { Header } from './components/Header';
import { StudioEditor } from './components/StudioEditor';
import { ViralClipper } from './components/ViralClipper';
import { PromptToShort } from './components/PromptToShort';
import { ExportModal } from './components/ExportModal';
import { ProjectsDrawer } from './components/ProjectsDrawer';
import type { WhisperWorkerRequest, WhisperWorkerResponse } from './workers/whisper.worker';

export function App() {
  const [view, setView] = useState<ViewMode>('studio');
  const [mode, setMode] = useState<'demo' | 'video'>('demo');
  const [videoName, setVideoName] = useState('Demo YouTube Video (Tanglish)');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [projectId, setProjectId] = useState('demo-default');
  const [duration, setDuration] = useState(DEMO_DURATION);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [aspect, setAspect] = useState<AspectRatio>('16:9');
  const [cropX, setCropX] = useState(50);
  const [styleId, setStyleId] = useState<CaptionStyleId>('pop');
  const [posY, setPosY] = useState(82);
  const [fontSize, setFontSize] = useState(100);
  const [watermark, setWatermark] = useState(true);
  const [wordHighlight, setWordHighlight] = useState(true);
  const [skipCuts, setSkipCuts] = useState(true);
  const [autoZoom, setAutoZoom] = useState(true);
  const [zoomStrength, setZoomStrength] = useState(12);
  const [brandKit, setBrandKit] = useState<BrandKit>(DEFAULT_BRAND_KIT);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [bgm, setBgm] = useState<BgmSettings>({
    name: null,
    volume: 45,
    ducking: true,
    duckLevel: 25,
    loop: true,
  });
  const [bgmFile, setBgmFile] = useState<File | null>(null);
  const [captions, setCaptions] = useState<CaptionItem[]>(DEFAULT_CAPTIONS);
  const [cuts, setCuts] = useState<CutRegion[]>([]);
  const [waveform, setWaveform] = useState<Float32Array>(() =>
    buildDemoWaveform(DEMO_DURATION, DEFAULT_CAPTIONS),
  );
  const [cutFlash, setCutFlash] = useState(false);

  // Clipper state
  const [clipTargetLen, setClipTargetLen] = useState(25);
  const [viralClips, setViralClips] = useState<ViralClip[]>([]);

  // Modals / Drawers
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRange, setExportRange] = useState<ExportRange | null>(null);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [scriptText, setScriptText] = useState('');
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() => loadSavedProjects());

  // Offline Whisper WASM state
  const [whisperBusy, setWhisperBusy] = useState(false);
  const [whisperStatus, setWhisperStatus] = useState('');
  const [whisperProgress, setWhisperProgress] = useState(0);
  const whisperWorkerRef = useRef<Worker | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const addToast = useCallback((msg: string, type: ToastItem['type'] = 'ok') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Refs for smooth animation loop
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgmUrlRef = useRef<string | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const timeRef = useRef(0);
  const flashTimerRef = useRef(0);

  timeRef.current = currentTime;

  // Keep HTMLImageElement synced with brandKit.logoDataUrl
  useEffect(() => {
    if (!brandKit.logoDataUrl) {
      setLogoImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLogoImg(img);
    img.src = brandKit.logoDataUrl;
  }, [brandKit.logoDataUrl]);

  // Sync local BGM playback + real-time auto-ducking with speaking energy
  useEffect(() => {
    const el = bgmAudioRef.current;
    if (!el || !bgm.name) return;
    el.loop = bgm.loop;
    el.playbackRate = speed;
    if (playing) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [playing, bgm.name, bgm.loop, speed]);

  useEffect(() => {
    const el = bgmAudioRef.current;
    if (!el || !bgm.name) return;
    const bin = Math.min(waveform.length - 1, Math.max(0, Math.floor(currentTime * 10)));
    const speaking = (waveform[bin] ?? 0) > 0.2;
    const baseVol = Math.max(0, Math.min(1, bgm.volume / 100));
    el.volume = bgm.ducking && speaking ? baseVol * (bgm.duckLevel / 100) : baseVol;
  }, [currentTime, waveform, bgm]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(duration, t));
      timeRef.current = clamped;
      setCurrentTime(clamped);
      if (mode === 'video' && videoElRef.current) {
        videoElRef.current.currentTime = clamped;
      }
      if (bgmAudioRef.current && bgm.name && bgmAudioRef.current.duration) {
        bgmAudioRef.current.currentTime = clamped % bgmAudioRef.current.duration;
      }
    },
    [duration, mode, bgm.name],
  );

  // Playback loop with live silence/cut skipping
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastNow = performance.now();

    if (mode === 'video' && videoElRef.current) {
      videoElRef.current.currentTime = timeRef.current;
      videoElRef.current.playbackRate = speed;
      videoElRef.current.play().catch(() => {});
    }

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      let nextT = timeRef.current;

      if (mode === 'video' && videoElRef.current) {
        nextT = videoElRef.current.currentTime;
        if (videoElRef.current.ended) {
          setPlaying(false);
          seek(0);
          return;
        }
      } else {
        nextT += dt * speed;
        if (nextT >= duration) {
          setPlaying(false);
          seek(0);
          return;
        }
      }

      if (skipCuts) {
        const merged = mergeCutIntervals(cuts, captions);
        const hit = merged.find((c) => nextT >= c.start && nextT < c.end - 0.02);
        if (hit) {
          nextT = Math.min(duration, hit.end + 0.02);
          if (mode === 'video' && videoElRef.current) videoElRef.current.currentTime = nextT;
          setCutFlash(true);
          window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = window.setTimeout(() => setCutFlash(false), 750);
        }
      }

      timeRef.current = nextT;
      setCurrentTime(nextT);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (mode === 'video' && videoElRef.current) videoElRef.current.pause();
    };
  }, [playing, mode, speed, duration, skipCuts, cuts, captions, seek]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (view !== 'studio') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'j') {
        seek(timeRef.current - 5);
      } else if (e.key.toLowerCase() === 'l') {
        seek(timeRef.current + 5);
      } else if (e.key.toLowerCase() === 'm') {
        const start = Number(timeRef.current.toFixed(2));
        const end = Math.min(duration, Number((start + 1.5).toFixed(2)));
        if (end - start >= 0.2) {
          setCuts((prev) => [...prev, { start, end, source: 'manual' }]);
          addToast(`Marked cut at ${start.toFixed(1)}s`, 'ok');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, duration, seek, addToast]);

  // Cleanup blob URL & worker
  useEffect(() => {
    return () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      whisperWorkerRef.current?.terminate();
    };
  }, []);

  // Upload real local video
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPlaying(false);
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setUploadedFile(file);
    setMode('video');
    setVideoName(file.name);
    setProjectId(`vid-${Date.now()}`);
    setCuts([]);
    setExportRange(null);

    if (videoElRef.current) {
      videoElRef.current.src = url;
      videoElRef.current.load();
      videoElRef.current.onloadedmetadata = async () => {
        const dur = videoElRef.current?.duration || 30;
        setDuration(dur);
        seek(0);
        addToast(`Loaded "${file.name}" locally (never uploaded!)`, 'ok');
        try {
          const peaks = await decodeWaveformFromFile(file, dur);
          setWaveform(peaks);
          addToast('Audio waveform ready! Try Auto-Cut or Whisper WASM.', 'ok');
        } catch {
          setWaveform(new Float32Array(Math.ceil(dur * 10)).fill(0.35));
          addToast('Video loaded (audio track could not be decoded).', 'warn');
        }
      };
    }
    e.target.value = '';
  };

  // Import SRT / VTT
  const handleSrtSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const parsed = parseSrtOrVtt(raw);
    if (!parsed.length) {
      addToast('No valid timestamps found in file.', 'err');
    } else {
      setCaptions(parsed);
      addToast(`Imported ${parsed.length} captions from ${file.name}!`, 'ok');
    }
    e.target.value = '';
  };

  // Offline Whisper WASM transcription
  const runWhisper = async (model: string, language: string) => {
    if (!uploadedFile) return;
    setWhisperBusy(true);
    setWhisperProgress(5);
    setWhisperStatus('Extracting 16kHz mono audio locally...');

    try {
      const pcm = await extract16kMonoAudio(uploadedFile);
      if (!whisperWorkerRef.current) {
        whisperWorkerRef.current = new Worker(
          new URL('./workers/whisper.worker.ts', import.meta.url),
          { type: 'module' },
        );
      }
      const worker = whisperWorkerRef.current;

      worker.onmessage = (ev: MessageEvent<WhisperWorkerResponse>) => {
        const msg = ev.data;
        if (msg.type === 'status') {
          setWhisperStatus(msg.message);
          if (typeof msg.progress === 'number') setWhisperProgress(msg.progress);
        } else if (msg.type === 'result') {
          const nextCaps: CaptionItem[] = msg.chunks
            .map((ch, idx) => {
              const s = ch.timestamp?.[0] ?? idx * 3;
              const e = ch.timestamp?.[1] ?? Math.min(duration, s + 3.2);
              return {
                id: Date.now() + idx,
                start: Number(s.toFixed(2)),
                end: Math.max(Number((s + 0.4).toFixed(2)), Number(e.toFixed(2))),
                text: ch.text.trim(),
                cut: false,
              };
            })
            .filter((c) => c.text.length > 0);
          setCaptions(nextCaps);
          setWhisperBusy(false);
          setWhisperProgress(100);
          setWhisperStatus(`Done! Transcribed ${nextCaps.length} captions offline.`);
          addToast(`Whisper generated ${nextCaps.length} captions with ₹0 API cost!`, 'ok');
        } else if (msg.type === 'error') {
          setWhisperBusy(false);
          setWhisperStatus(`Whisper error: ${msg.error}`);
          addToast(`Offline Whisper failed: ${msg.error}`, 'err');
        }
      };

      const req: WhisperWorkerRequest = { type: 'transcribe', audio: pcm, model, language };
      worker.postMessage(req, [pcm.buffer]);
    } catch (err) {
      setWhisperBusy(false);
      setWhisperStatus(err instanceof Error ? err.message : 'Audio extraction failed');
      addToast('Could not extract audio for offline Whisper.', 'err');
    }
  };

  // Scan Viral Clips
  const handleScanClips = useCallback(
    (len = clipTargetLen) => {
      const found = analyzeViralClips(captions, waveform, len);
      setViralClips(found);
      addToast(
        found.length ? `Found ${found.length} viral Shorts locally!` : 'Add captions first.',
        found.length ? 'ok' : 'warn',
      );
    },
    [captions, waveform, clipTargetLen, addToast],
  );

  const handleUploadLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBrandKit((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
        addToast(`Logo "${file.name}" applied!`, 'ok');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearLogo = () => {
    setBrandKit((prev) => ({ ...prev, logoDataUrl: null }));
    addToast('Removed custom logo.', 'ok');
  };

  const handleUploadBgm = (file: File) => {
    if (bgmUrlRef.current) URL.revokeObjectURL(bgmUrlRef.current);
    const url = URL.createObjectURL(file);
    bgmUrlRef.current = url;
    if (bgmAudioRef.current) {
      bgmAudioRef.current.src = url;
      bgmAudioRef.current.load();
    }
    setBgmFile(file);
    setBgm((prev) => ({ ...prev, name: file.name }));
    addToast(`BGM "${file.name}" loaded (auto-ducking ready)!`, 'ok');
  };

  const handleClearBgm = () => {
    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current.removeAttribute('src');
    }
    if (bgmUrlRef.current) {
      URL.revokeObjectURL(bgmUrlRef.current);
      bgmUrlRef.current = null;
    }
    setBgmFile(null);
    setBgm((prev) => ({ ...prev, name: null }));
    addToast('Removed background music.', 'ok');
  };

  const handleSaveProject = () => {
    const project: SavedProject = {
      id: projectId,
      name: videoName,
      updatedAt: Date.now(),
      duration,
      aspect,
      cropX,
      style: styleId,
      posY,
      fontSize,
      watermark,
      wordHighlight,
      autoZoom,
      zoomStrength,
      brandKit,
      captions,
      cuts,
    };
    const next = saveProject(project);
    setSavedProjects(next);
    addToast(`Saved "${videoName}" locally!`, 'ok');
  };

  const handleLoadProject = (p: SavedProject) => {
    setPlaying(false);
    setProjectId(p.id);
    setVideoName(p.name);
    setAspect(p.aspect);
    setCropX(p.cropX);
    setStyleId(p.style);
    setPosY(p.posY);
    setFontSize(p.fontSize);
    setWatermark(p.watermark);
    setWordHighlight(p.wordHighlight);
    if (typeof p.autoZoom === 'boolean') setAutoZoom(p.autoZoom);
    if (typeof p.zoomStrength === 'number') setZoomStrength(p.zoomStrength);
    if (p.brandKit) setBrandKit(p.brandKit);
    setCaptions(p.captions);
    setCuts(p.cuts);
    if (mode === 'demo') {
      setDuration(p.duration);
      setWaveform(buildDemoWaveform(p.duration, p.captions));
    }
    setProjectsOpen(false);
    setView('studio');
    addToast(`Loaded "${p.name}"`, 'ok');
  };

  const resetDemo = () => {
    setPlaying(false);
    setMode('demo');
    setUploadedFile(null);
    setProjectId('demo-default');
    setVideoName('Demo YouTube Video (Tanglish)');
    setDuration(DEMO_DURATION);
    setCaptions(DEFAULT_CAPTIONS);
    setCuts([]);
    setWaveform(buildDemoWaveform(DEMO_DURATION, DEFAULT_CAPTIONS));
    setExportRange(null);
    seek(0);
    addToast('Demo YouTube clip restored!', 'ok');
  };

  return (
    <div className="app">
      <input
        ref={videoInputRef}
        type="file"
        className="hidden-input"
        accept="video/*"
        onChange={handleFileSelected}
      />
      <input
        ref={srtInputRef}
        type="file"
        className="hidden-input"
        accept=".srt,.vtt,.txt"
        onChange={handleSrtSelected}
      />
      <video ref={videoElRef} playsInline style={{ display: 'none' }} />
      <audio ref={bgmAudioRef} style={{ display: 'none' }} />

      <Header
        view={view}
        onChangeView={(v) => {
          setView(v);
          if (v === 'clipper' && viralClips.length === 0) handleScanClips();
        }}
        onUploadVideo={() => videoInputRef.current?.click()}
        onOpenProjects={() => setProjectsOpen(true)}
        onSaveProject={handleSaveProject}
        onOpenExport={() => {
          setExportRange(null);
          setExportOpen(true);
        }}
      />

      {view === 'studio' && (
        <StudioEditor
          mode={mode}
          videoName={videoName}
          uploadedFile={uploadedFile}
          videoElRef={videoElRef}
          duration={duration}
          currentTime={currentTime}
          playing={playing}
          speed={speed}
          aspect={aspect}
          cropX={cropX}
          styleId={styleId}
          posY={posY}
          fontSize={fontSize}
          watermark={watermark}
          wordHighlight={wordHighlight}
          skipCuts={skipCuts}
          autoZoom={autoZoom}
          zoomStrength={zoomStrength}
          brandKit={brandKit}
          logoImg={logoImg}
          bgm={bgm}
          captions={captions}
          cuts={cuts}
          waveform={waveform}
          cutFlash={cutFlash}
          whisperBusy={whisperBusy}
          whisperStatus={whisperStatus}
          whisperProgress={whisperProgress}
          onTogglePlay={() => setPlaying((p) => !p)}
          onSeek={seek}
          onChangeSpeed={setSpeed}
          onChangeAspect={setAspect}
          onChangeCropX={setCropX}
          onChangeStyle={setStyleId}
          onChangePosY={setPosY}
          onChangeFontSize={setFontSize}
          onChangeWatermark={setWatermark}
          onChangeWordHighlight={setWordHighlight}
          onChangeSkipCuts={setSkipCuts}
          onChangeAutoZoom={setAutoZoom}
          onChangeZoomStrength={setZoomStrength}
          onChangeBrandKit={setBrandKit}
          onUploadLogo={handleUploadLogo}
          onClearLogo={handleClearLogo}
          onUploadBgm={handleUploadBgm}
          onChangeBgm={setBgm}
          onClearBgm={handleClearBgm}
          onResetDemo={resetDemo}
          onUpdateCaptions={setCaptions}
          onUpdateCuts={setCuts}
          onImportSrt={() => srtInputRef.current?.click()}
          onOpenPasteScript={() => setScriptOpen(true)}
          onRunWhisper={runWhisper}
          onToast={addToast}
        />
      )}

      {view === 'clipper' && (
        <ViralClipper
          clips={viralClips}
          captions={captions}
          videoName={videoName}
          targetLen={clipTargetLen}
          onChangeTargetLen={setClipTargetLen}
          onScan={() => handleScanClips(clipTargetLen)}
          onPreviewShort={(clip) => {
            setView('studio');
            setAspect('9:16');
            seek(clip.start);
            setPlaying(true);
            addToast('Previewing viral clip in 9:16 Short mode!', 'ok');
          }}
          onExportShort={(clip, idx) => {
            setExportRange({
              start: clip.start,
              end: clip.end,
              label: `Short #${idx + 1} (${clip.start.toFixed(1)}s–${clip.end.toFixed(1)}s)`,
            });
            setExportOpen(true);
          }}
          onToast={addToast}
        />
      )}

      {view === 'prompt' && <PromptToShort onToast={addToast} />}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        exportRange={exportRange}
        aspect={aspect}
        mode={mode}
        videoEl={videoElRef.current}
        duration={duration}
        skipCuts={skipCuts}
        cropX={cropX}
        styleId={styleId}
        posY={posY}
        fontSize={fontSize}
        watermark={watermark}
        wordHighlight={wordHighlight}
        autoZoom={autoZoom}
        zoomStrength={zoomStrength}
        brandKit={brandKit}
        logoImg={logoImg}
        bgm={bgm}
        bgmFile={bgmFile}
        captions={captions}
        cuts={cuts}
        waveform={waveform}
        onBeforeExport={() => setPlaying(false)}
        onToast={addToast}
      />

      <ProjectsDrawer
        open={projectsOpen}
        projects={savedProjects}
        onClose={() => setProjectsOpen(false)}
        onLoad={handleLoadProject}
        onDelete={(id) => {
          setSavedProjects(deleteProject(id));
          addToast('Deleted saved project.', 'ok');
        }}
      />

      {scriptOpen && (
        <div className="modal-backdrop">
          <div className="modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Auto-Sync Script (Zero-API)</h3>
              <button className="btn-sm btn-icon" onClick={() => setScriptOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              Paste Tamil, Tanglish, or English lines (one line per caption). Nexa spreads
              timestamps across your video duration automatically.
            </p>
            <textarea
              rows={7}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder={'Wait — idha paakama YouTube Shorts podaadheenga!\nZero cost-la editing time 80% save pannalam.\nSubscribe for more tips!'}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setScriptOpen(false)}>Cancel</button>
              <button
                className="btn-primary"
                onClick={() => {
                  const lines = scriptText
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  if (!lines.length) {
                    addToast('Paste at least one line of text.', 'warn');
                    return;
                  }
                  const step = duration / lines.length;
                  setCaptions(
                    lines.map((text, i) => ({
                      id: Date.now() + i,
                      start: Number((i * step + 0.15).toFixed(2)),
                      end: Number(((i + 1) * step - 0.15).toFixed(2)),
                      text,
                      cut: false,
                    })),
                  );
                  setScriptOpen(false);
                  addToast(`Synced ${lines.length} captions across timeline!`, 'ok');
                }}
              >
                Sync to Timeline
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;

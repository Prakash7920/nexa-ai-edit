import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type {
  AspectRatio,
  BrandKit,
  CaptionItem,
  CaptionStyleId,
  CutRegion,
  ExportRange,
} from '../types';
import { downloadBlob, pickSupportedWebmMime, toSrt, toVtt } from '../utils/format';
import { mergeCutIntervals } from '../utils/audio';
import { renderStudioFrame } from '../utils/renderer';
import { transcodeWebmToMp4 } from '../utils/ffmpegExport';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  exportRange: ExportRange | null;
  aspect: AspectRatio;
  mode: 'demo' | 'video';
  videoEl: HTMLVideoElement | null;
  duration: number;
  skipCuts: boolean;
  cropX: number;
  styleId: CaptionStyleId;
  posY: number;
  fontSize: number;
  watermark: boolean;
  wordHighlight: boolean;
  autoZoom: boolean;
  zoomStrength: number;
  brandKit: BrandKit;
  logoImg: HTMLImageElement | null;
  captions: CaptionItem[];
  cuts: CutRegion[];
  waveform: Float32Array;
  onBeforeExport: () => void;
  onToast: (msg: string, type?: 'ok' | 'warn' | 'err') => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  exportRange,
  aspect,
  mode,
  videoEl,
  duration,
  skipCuts,
  cropX,
  styleId,
  posY,
  fontSize,
  watermark,
  wordHighlight,
  autoZoom,
  zoomStrength,
  brandKit,
  logoImg,
  captions,
  cuts,
  waveform,
  onBeforeExport,
  onToast,
}) => {
  const [outAspect, setOutAspect] = useState<'current' | AspectRatio>(
    exportRange ? '9:16' : 'current',
  );
  const [format, setFormat] = useState<'mp4' | 'webm'>('mp4');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (open && !busy) {
      setOutAspect(exportRange ? '9:16' : 'current');
      setProgress(0);
      setStatusMsg('');
    }
  }, [open, exportRange, busy]);

  if (!open) return null;

  const handleRender = async () => {
    if (busy) return;
    if (!('MediaRecorder' in window)) {
      onToast('MediaRecorder is not supported in this browser.', 'err');
      return;
    }

    onBeforeExport();
    setBusy(true);
    setProgress(0);
    setStatusMsg('Recording composed frames...');

    try {
      const resolvedAspect = outAspect === 'current' ? aspect : outAspect;
      const off = document.createElement('canvas');
      off.width = resolvedAspect === '9:16' ? 540 : 960;
      off.height = resolvedAspect === '9:16' ? 960 : 540;
      const oCtx = off.getContext('2d');
      if (!oCtx) throw new Error('Canvas 2D context unavailable');

      const stream = off.captureStream(30);
      if (mode === 'video' && videoEl && 'captureStream' in videoEl) {
        try {
          const vStream = (videoEl as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream();
          vStream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch {
          // Audio track attach is optional when restricted
        }
      }

      const mimeType = pickSupportedWebmMime();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size) chunks.push(e.data);
      };

      const rangeStart = exportRange ? exportRange.start : 0;
      const rangeEnd = exportRange ? exportRange.end : duration;
      let segs: Array<{ start: number; end: number }> = [{ start: rangeStart, end: rangeEnd }];
      if (skipCuts && !exportRange) {
        const merged = mergeCutIntervals(cuts, captions);
        for (const c of merged) {
          const next: Array<{ start: number; end: number }> = [];
          for (const s of segs) {
            if (c.end <= s.start || c.start >= s.end) next.push(s);
            else {
              if (c.start > s.start) next.push({ start: s.start, end: c.start });
              if (c.end < s.end) next.push({ start: c.end, end: s.end });
            }
          }
          segs = next;
        }
      }

      const keptTotal = segs.reduce((acc, s) => acc + (s.end - s.start), 0);
      if (keptTotal < 0.2) throw new Error('Nothing left to export after cuts.');

      const stopPromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      });

      recorder.start();
      const speed = mode === 'video' ? 1 : 2.2;
      let rendered = 0;

      for (const seg of segs) {
        if (mode === 'video' && videoEl) {
          videoEl.currentTime = seg.start;
          videoEl.playbackRate = 1;
          await videoEl.play().catch(() => {});
        }
        let cur = seg.start;
        let prevNow = performance.now();
        while (cur < seg.end) {
          const now = performance.now();
          const dt = Math.min(0.08, (now - prevNow) / 1000);
          prevNow = now;
          if (mode === 'video' && videoEl) {
            cur = videoEl.currentTime;
          } else {
            cur += dt * speed;
            rendered += dt * speed;
          }
          renderStudioFrame(oCtx, off.width, off.height, {
            mode,
            videoEl,
            time: Math.min(cur, seg.end),
            cropX,
            style: styleId,
            posY,
            fontSize,
            watermark,
            wordHighlight,
            autoZoom,
            zoomStrength,
            brandKit,
            logoImg,
            captions,
            waveform,
          });
          const rawPct = ((mode === 'video' ? cur - rangeStart : rendered) / keptTotal) * (format === 'mp4' ? 50 : 98);
          setProgress(Math.min(format === 'mp4' ? 50 : 98, Math.round(rawPct)));
          await new Promise((r) => setTimeout(r, 33));
        }
        if (mode === 'video' && videoEl) videoEl.pause();
      }

      recorder.stop();
      const webmBlob = await stopPromise;

      const baseName = exportRange ? 'nexa-viral-short' : 'nexa-ai-edit-export';
      if (format === 'mp4') {
        try {
          const mp4Blob = await transcodeWebmToMp4(webmBlob, (pct, msg) => {
            setProgress(Math.round(50 + pct * 0.5));
            setStatusMsg(msg);
          });
          downloadBlob(mp4Blob, `${baseName}.mp4`);
          onToast(`Exported ${baseName}.mp4 (${(mp4Blob.size / 1024 / 1024).toFixed(2)} MB)!`, 'ok');
        } catch (err) {
          // Graceful fallback to instant WebM download
          downloadBlob(webmBlob, `${baseName}.webm`);
          onToast(
            `MP4 WASM unavailable (${err instanceof Error ? err.message : 'offline'}), saved .webm instead!`,
            'warn',
          );
        }
      } else {
        setProgress(100);
        setStatusMsg('Download complete!');
        downloadBlob(webmBlob, `${baseName}.webm`);
        onToast(`Exported ${baseName}.webm (${(webmBlob.size / 1024 / 1024).toFixed(2)} MB)!`, 'ok');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>Export from Nexa AI Edit</h3>
          <button className="btn-sm btn-icon" disabled={busy} onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
          100% browser export — <strong>MP4 via ffmpeg.wasm</strong> (H.264/AAC) or instant{' '}
          <strong>.WebM</strong>. Zero server uploads, zero API fees.
        </p>

        <div className="field-row">
          <div className="field">
            <label>Aspect Ratio</label>
            <select
              value={outAspect}
              onChange={(e) => setOutAspect(e.target.value as 'current' | AspectRatio)}
              disabled={busy}
            >
              <option value="current">Match Preview ({aspect})</option>
              <option value="9:16">9:16 YouTube Short</option>
              <option value="16:9">16:9 YouTube HD</option>
            </select>
          </div>
          <div className="field">
            <label>Video Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'mp4' | 'webm')}
              disabled={busy}
            >
              <option value="mp4">MP4 (FFmpeg WASM)</option>
              <option value="webm">WebM (Instant)</option>
            </select>
          </div>
        </div>

        <div className="field">
          <label>Range</label>
          <input
            type="text"
            readOnly
            value={exportRange ? exportRange.label : 'Full Timeline (cuts skipped)'}
          />
        </div>

        <button
          className="btn-primary"
          disabled={busy}
          style={{ justifyContent: 'center', padding: 10 }}
          onClick={handleRender}
        >
          {busy && <Loader2 size={14} className="spin" />}
          {busy
            ? 'Rendering...'
            : format === 'mp4'
              ? 'Render & Export MP4 (FFmpeg WASM)'
              : 'Render & Export WebM (Instant)'}
        </button>

        {busy || progress > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>{statusMsg}</span>
              <span>{progress}%</span>
            </div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>
        ) : null}

        <div className="divider" />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          <button
            className="btn-sm"
            style={{ justifyContent: 'center' }}
            onClick={() => {
              downloadBlob(new Blob([toSrt(captions)], { type: 'text/plain;charset=utf-8' }), 'nexa-captions.srt');
              onToast('Downloaded nexa-captions.srt!', 'ok');
            }}
          >
            .SRT Captions
          </button>
          <button
            className="btn-sm"
            style={{ justifyContent: 'center' }}
            onClick={() => {
              downloadBlob(new Blob([toVtt(captions)], { type: 'text/vtt;charset=utf-8' }), 'nexa-captions.vtt');
              onToast('Downloaded nexa-captions.vtt!', 'ok');
            }}
          >
            .VTT Captions
          </button>
          <button
            className="btn-sm"
            style={{ justifyContent: 'center' }}
            onClick={() => {
              const json = JSON.stringify({ app: 'Nexa AI Edit', version: 2, captions, cuts, style: styleId }, null, 2);
              downloadBlob(new Blob([json], { type: 'application/json' }), 'nexa-project.json');
              onToast('Downloaded nexa-project.json!', 'ok');
            }}
          >
            Project .JSON
          </button>
        </div>
      </div>
    </div>
  );
};

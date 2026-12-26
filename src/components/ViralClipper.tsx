import React from 'react';
import { Zap } from 'lucide-react';
import type { ViralClip } from '../types';
import { fmtTime } from '../utils/format';

interface ViralClipperProps {
  clips: ViralClip[];
  targetLen: number;
  onChangeTargetLen: (sec: number) => void;
  onScan: () => void;
  onPreviewShort: (clip: ViralClip) => void;
  onExportShort: (clip: ViralClip, idx: number) => void;
}

export const ViralClipper: React.FC<ViralClipperProps> = ({
  clips,
  targetLen,
  onChangeTargetLen,
  onScan,
  onPreviewShort,
  onExportShort,
}) => {
  return (
    <div className="page-wrap">
      <div className="hero-bar">
        <div>
          <h2>Long-to-Shorts Viral Clipper</h2>
          <p>
            Zero-API local heuristic analyzer — combines <strong>hook keywords</strong>{' '}
            (English + Tanglish), <strong>audio energy peaks</strong>, and{' '}
            <strong>speaking pace</strong> to surface top YouTube Shorts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={targetLen}
            onChange={(e) => onChangeTargetLen(Number(e.target.value))}
          >
            <option value={15}>Short (~10–18s)</option>
            <option value={25}>Standard (~18–30s)</option>
            <option value={45}>Deep (~30–50s)</option>
          </select>
          <button className="btn-primary" onClick={onScan}>
            <Zap size={14} /> Analyze Viral Moments
          </button>
        </div>
      </div>

      {clips.length === 0 ? (
        <div
          className="panel"
          style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}
        >
          Add, dictate, import SRT, or transcribe captions in <strong>Studio Editor</strong>{' '}
          first, then click <strong>Analyze Viral Moments</strong>.
        </div>
      ) : (
        <div className="clips-grid">
          {clips.map((clip, idx) => (
            <div className="clip-card" key={clip.id}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div
                  className="score-ring"
                  style={{
                    background: `conic-gradient(var(--success) ${clip.score}%, #222738 0)`,
                  }}
                >
                  <span>{clip.score}</span>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    Clip #{idx + 1} ·{' '}
                    <span
                      style={{
                        fontFamily: 'var(--mono)',
                        color: 'var(--accent-2)',
                        fontSize: 12,
                      }}
                    >
                      {fmtTime(clip.start)} → {fmtTime(clip.end)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {clip.duration.toFixed(1)}s · Hook {clip.hookScore} · Energy{' '}
                    {clip.energyScore} · Pace {clip.paceScore}
                  </div>
                </div>
              </div>

              <div className="tag-list">
                {clip.tags.map((t, i) => (
                  <span key={i} className={`tag ${t.cls}`}>
                    {t.label}
                  </span>
                ))}
              </div>

              <div
                style={{
                  fontSize: 12.5,
                  background: '#0c0f16',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 9,
                }}
              >
                “{clip.summary}”
              </div>

              <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                <strong>Title idea:</strong> {clip.suggestedTitle}
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                <button
                  className="btn-cyan btn-sm"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => onPreviewShort(clip)}
                >
                  Preview 9:16
                </button>
                <button
                  className="btn-primary btn-sm"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => onExportShort(clip, idx)}
                >
                  Export Short
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

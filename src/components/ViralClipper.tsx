import React, { useMemo, useState } from 'react';
import { Copy, Check, FileText, Zap } from 'lucide-react';
import type { CaptionItem, ViralClip } from '../types';
import { fmtTime } from '../utils/format';
import { generateYouTubeSeoPack } from '../utils/seo';

interface ViralClipperProps {
  clips: ViralClip[];
  captions: CaptionItem[];
  videoName: string;
  targetLen: number;
  onChangeTargetLen: (sec: number) => void;
  onScan: () => void;
  onPreviewShort: (clip: ViralClip) => void;
  onExportShort: (clip: ViralClip, idx: number) => void;
  onToast: (msg: string, type?: 'ok' | 'warn' | 'err') => void;
}

export const ViralClipper: React.FC<ViralClipperProps> = ({
  clips,
  captions,
  videoName,
  targetLen,
  onChangeTargetLen,
  onScan,
  onPreviewShort,
  onExportShort,
  onToast,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const seo = useMemo(
    () => generateYouTubeSeoPack(captions, videoName),
    [captions, videoName],
  );

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(`Copied ${label}!`, 'ok');
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      onToast('Clipboard unavailable in this context.', 'warn');
    }
  };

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

      {/* Local YouTube SEO Pack Generator (Zero-API) */}
      <section className="panel" style={{ padding: 16, gap: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="panel-title" style={{ color: '#d4ccff', fontSize: 12.5 }}>
              <FileText size={14} /> YouTube SEO Pack (Local · No API)
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Auto-built from your transcript — ready-to-paste titles, chaptered description & hashtags.
            </div>
          </div>
          <button
            className="btn-primary btn-sm"
            onClick={() =>
              copyText(
                'full',
                `TITLE:\n${seo.titles[0]}\n\nDESCRIPTION:\n${seo.description}\n\nTAGS:\n${seo.tags.join(', ')}`,
                'full YouTube SEO Pack',
              )
            }
          >
            {copiedKey === 'full' ? <Check size={13} /> : <Copy size={13} />} Copy Full Pack
          </button>
        </div>

        <div className="field-row" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
          <div className="cap-card" style={{ gap: 6 }}>
            <div className="panel-title">Clickable Title Ideas</div>
            {seo.titles.map((title, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  background: '#0c0f16',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  padding: '6px 8px',
                  fontSize: 12,
                }}
              >
                <span style={{ minWidth: 0 }}>{title}</span>
                <button
                  className="btn-sm btn-icon"
                  title="Copy title"
                  onClick={() => copyText(`t-${idx}`, title, 'title')}
                >
                  {copiedKey === `t-${idx}` ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
            ))}
          </div>

          <div className="cap-card" style={{ gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="panel-title">Description & Chapters</div>
              <button
                className="btn-sm"
                onClick={() => copyText('desc', seo.description, 'description')}
              >
                {copiedKey === 'desc' ? <Check size={12} /> : <Copy size={12} />} Copy
              </button>
            </div>
            <textarea
              readOnly
              rows={7}
              value={seo.description}
              style={{ width: '100%', fontSize: 12, resize: 'vertical' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div className="tag-list">
                {seo.hashtags.map((h) => (
                  <span key={h} className="tag energy">
                    {h}
                  </span>
                ))}
              </div>
              <button
                className="btn-sm"
                onClick={() => copyText('tags', seo.tags.join(', '), 'tags')}
              >
                {copiedKey === 'tags' ? <Check size={12} /> : <Copy size={12} />} Tags
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

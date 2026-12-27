import React, { useEffect, useState } from 'react';
import {
  Clapperboard,
  Download,
  FolderOpen,
  MonitorDown,
  Save,
  Scissors,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ViewMode } from '../types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface HeaderProps {
  view: ViewMode;
  onChangeView: (v: ViewMode) => void;
  onUploadVideo: () => void;
  onOpenProjects: () => void;
  onSaveProject: () => void;
  onOpenExport: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  view,
  onChangeView,
  onUploadVideo,
  onOpenProjects,
  onSaveProject,
  onOpenExport,
}) => {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    setInstallEvent(null);
  };

  return (
    <header>
      <div className="brand">
        <div className="logo-box" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M7 4.5L19 12L7 19.5V4.5Z" fill="#fff" opacity="0.95" />
            <path
              d="M18.5 3L19.4 5.6L22 6.5L19.4 7.4L18.5 10L17.6 7.4L15 6.5L17.6 5.6L18.5 3Z"
              fill="#00f2ff"
            />
          </svg>
        </div>
        <div>
          <div className="brand-name">
            Nexa AI Edit <span className="ai-pill">No API</span>
          </div>
          <div className="brand-sub">
            <span className="dot-live" /> Offline PWA · Whisper + FFmpeg WASM · ₹0
          </div>
        </div>
      </div>

      <div className="nav-tabs" role="tablist">
        <button
          className={`nav-tab ${view === 'studio' ? 'active' : ''}`}
          onClick={() => onChangeView('studio')}
        >
          <Clapperboard size={14} /> Studio Editor
        </button>
        <button
          className={`nav-tab ${view === 'clipper' ? 'active' : ''}`}
          onClick={() => onChangeView('clipper')}
        >
          <Scissors size={14} /> Viral Clipper
        </button>
        <button
          className={`nav-tab ${view === 'prompt' ? 'active' : ''}`}
          onClick={() => onChangeView('prompt')}
        >
          <Sparkles size={14} /> Prompt → Short
        </button>
      </div>

      <div className="header-actions">
        {installEvent && (
          <button
            className="btn-cyan"
            onClick={handleInstall}
            title="Install Nexa AI Edit as an offline desktop/mobile app"
          >
            <MonitorDown size={14} /> Install App
          </button>
        )}
        <button onClick={onUploadVideo} title="Load any local MP4/WebM (never uploaded)">
          <Upload size={14} /> Upload
        </button>
        <button onClick={onOpenProjects} title="Saved browser projects">
          <FolderOpen size={14} /> Projects
        </button>
        <button onClick={onSaveProject} title="Save current project locally">
          <Save size={14} /> Save
        </button>
        <button className="btn-primary" onClick={onOpenExport}>
          <Download size={14} /> Export
        </button>
      </div>
    </header>
  );
};

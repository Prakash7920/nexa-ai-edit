import React from 'react';
import { Trash2, X } from 'lucide-react';
import type { SavedProject } from '../types';
import { fmtTime } from '../utils/format';

interface ProjectsDrawerProps {
  open: boolean;
  projects: SavedProject[];
  onClose: () => void;
  onLoad: (project: SavedProject) => void;
  onDelete: (id: string) => void;
}

export const ProjectsDrawer: React.FC<ProjectsDrawerProps> = ({
  open,
  projects,
  onClose,
  onLoad,
  onDelete,
}) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Saved Local Projects</h3>
          <button className="btn-sm btn-icon" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Stored privately in your browser’s <code>localStorage</code>. Zero cloud cost.
        </p>

        {projects.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--text-dim)', marginTop: 12 }}>
            No saved projects yet. Click <strong>Save</strong> in the top bar anytime.
          </div>
        ) : (
          projects.map((p) => (
            <div className="project-card" key={p.id}>
              <div style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
                {fmtTime(p.duration)} · {p.captions.length} caps · {p.cuts.length} cuts · {p.aspect}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                Updated {new Date(p.updatedAt).toLocaleString()}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button className="btn-cyan btn-sm" style={{ flex: 1, justifyContent: 'center' }} onClick={() => onLoad(p)}>
                  Load
                </button>
                <button className="btn-danger btn-sm btn-icon" onClick={() => onDelete(p.id)}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

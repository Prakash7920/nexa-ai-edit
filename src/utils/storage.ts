import type { SavedProject } from '../types';

const KEY = 'nexa_ai_edit_projects_v2';

export function loadSavedProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProject(project: SavedProject): SavedProject[] {
  const all = loadSavedProjects();
  const idx = all.findIndex((p) => p.id === project.id);
  if (idx >= 0) all[idx] = project;
  else all.unshift(project);
  const trimmed = all.slice(0, 20);
  localStorage.setItem(KEY, JSON.stringify(trimmed));
  return trimmed;
}

export function deleteProject(id: string): SavedProject[] {
  const next = loadSavedProjects().filter((p) => p.id !== id);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

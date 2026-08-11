export type ThemeId =
  | 'dark-luxury'
  | 'modern-ocean'
  | 'minimal-clean'
  | 'emerald-pro'
  | 'vibrant-purple'
  | 'sunset-crimson';

export interface Theme {
  id: ThemeId;
  name: string;
  bg: string;
  accent: string;
  text: string;
  subtext: string;
}

export const THEMES: Theme[] = [
  { id: 'dark-luxury',    name: 'Dark Luxury',    bg: '#1e293b', accent: '#d4af37', text: '#ffffff', subtext: '#94a3b8' },
  { id: 'modern-ocean',   name: 'Modern Ocean',   bg: '#0f2044', accent: '#00d4ff', text: '#ffffff', subtext: '#93c5fd' },
  { id: 'minimal-clean',  name: 'Minimal Clean',  bg: '#f8fafc', accent: '#374151', text: '#111827', subtext: '#6b7280' },
  { id: 'emerald-pro',    name: 'Emerald Pro',    bg: '#14532d', accent: '#d4af37', text: '#ffffff', subtext: '#86efac' },
  { id: 'vibrant-purple', name: 'Vibrant Purple', bg: '#1a0533', accent: '#d946ef', text: '#ffffff', subtext: '#c084fc' },
  { id: 'sunset-crimson', name: 'Sunset Crimson', bg: '#1c1c1e', accent: '#dc2626', text: '#ffffff', subtext: '#9ca3af' },
];

export const DEFAULT_THEME_ID: ThemeId = 'dark-luxury';

export function getTheme(id: string): Theme {
  return THEMES.find(t => t.id === id) ?? THEMES[0];
}

export type ThemeId = 'dark-luxury' | 'modern-ocean' | 'minimal-clean' | 'emerald-pro' | 'vibrant-purple' | 'sunset-crimson';

export interface Theme {
  id: ThemeId;
  name: string;
  colors: {
    bg: string;
    accent: string;
    text: string;
  };
}

export const themes: Theme[] = [
  { id: 'dark-luxury', name: 'Dark Luxury', colors: { bg: '#1e293b', accent: '#d4af37', text: '#ffffff' } },
  { id: 'modern-ocean', name: 'Modern Ocean', colors: { bg: '#0f2044', accent: '#00d4ff', text: '#ffffff' } },
  { id: 'minimal-clean', name: 'Minimal Clean', colors: { bg: '#ffffff', accent: '#374151', text: '#111827' } },
  { id: 'emerald-pro', name: 'Emerald Pro', colors: { bg: '#14532d', accent: '#d4af37', text: '#ffffff' } },
  { id: 'vibrant-purple', name: 'Vibrant Purple', colors: { bg: '#1a0533', accent: '#d946ef', text: '#ffffff' } },
  { id: 'sunset-crimson', name: 'Sunset Crimson', colors: { bg: '#1c1c1e', accent: '#dc2626', text: '#ffffff' } },
];

export function applyTheme(themeId: ThemeId) {
  document.documentElement.setAttribute('data-theme', themeId);
}
import contract from './app-build-contract.json';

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

export const THEMES: Theme[] = contract.themes.map(({ id, name, colors, subtext }) => ({
  id: id as ThemeId,
  name,
  bg: colors.bg,
  accent: colors.accent,
  text: colors.text,
  subtext,
}));

export const DEFAULT_THEME_ID: ThemeId = contract.themes[0].id as ThemeId;

export function getTheme(id: string): Theme {
  return THEMES.find(t => t.id === id) ?? THEMES[0];
}

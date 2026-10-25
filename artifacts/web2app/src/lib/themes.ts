import contract from '../../../mobile/constants/app-build-contract.json';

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

export const themes = contract.themes.map(({ id, name, colors }) => ({
  id: id as ThemeId,
  name,
  colors,
})) satisfies Theme[];

export function getBuildColor(themeId: ThemeId): string {
  const theme = contract.themes.find((item) => item.id === themeId);
  if (!theme) throw new Error(`Unsupported app theme: ${themeId}`);
  return theme.buildColor;
}

export function applyTheme(themeId: ThemeId) {
  document.documentElement.setAttribute('data-theme', themeId);
}
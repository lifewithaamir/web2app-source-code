import { describe, expect, it } from 'vitest';
import buildContract from '../../mobile/constants/app-build-contract.json';
import { LANGUAGES, DEFAULT_LANGUAGE } from '../../mobile/constants/languages';
import { DEFAULT_THEME_ID, THEMES } from '../../mobile/constants/themes';
import { getBuildColor, themes } from '../src/lib/themes';
import { getContainedImageBounds } from '../src/lib/logo-fit';

describe('shared app build contract', () => {
  it('keeps the web form and Expo language catalog, default, and directions aligned', () => {
    expect(LANGUAGES).toEqual(buildContract.languages);
    expect(DEFAULT_LANGUAGE).toBe(buildContract.defaultLanguage);
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(new Set(LANGUAGES.filter(({ dir }) => dir === 'rtl').map(({ code }) => code)))
      .toEqual(new Set(['ar', 'ur']));
  });

  it('keeps every preview theme mapped to the Expo theme and accent', () => {
    expect(themes).toHaveLength(buildContract.themes.length);
    expect(THEMES).toHaveLength(buildContract.themes.length);
    expect(DEFAULT_THEME_ID).toBe(buildContract.themes[0].id);
    for (const contractTheme of buildContract.themes) {
      const webTheme = themes.find(({ id }) => id === contractTheme.id);
      const mobileTheme = THEMES.find(({ id }) => id === contractTheme.id);
      expect(webTheme?.colors).toEqual(contractTheme.colors);
      expect(mobileTheme?.accent).toBe(webTheme?.colors.accent);
      expect(getBuildColor(contractTheme.id as (typeof themes)[number]['id']))
        .toBe(contractTheme.buildColor);
    }
  });

  it('fits logo artwork inside the chosen ratio without cropping', () => {
    for (const [sourceWidth, sourceHeight, targetWidth, targetHeight] of [
      [1200, 800, 768, 576],
      [1600, 900, 768, 432],
      [900, 1600, 432, 768],
      [1000, 1000, 768, 768],
    ]) {
      const bounds = getContainedImageBounds(
        sourceWidth,
        sourceHeight,
        targetWidth,
        targetHeight,
      );
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(targetWidth);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(targetHeight);
      expect(bounds.width / bounds.height).toBeCloseTo(sourceWidth / sourceHeight);
    }
  });
});

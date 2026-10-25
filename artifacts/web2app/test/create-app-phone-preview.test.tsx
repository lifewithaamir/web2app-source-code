import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CreateAppPhonePreview from '../src/components/create-app-phone-preview';
import { themes } from '../src/lib/themes';

afterEach(cleanup);

const previewProps = {
  appName: 'First app',
  websiteUrl: 'https://example.com',
  themeId: 'dark-luxury' as const,
  logoPreviewUrl: null,
  logoRatio: '1:1',
  selectedLanguages: ['English'],
  defaultLanguage: 'en',
  defaultLanguageName: 'English',
};

function normalizedColor(color: string) {
  const element = document.createElement('div');
  element.style.color = color;
  return element.style.color;
}

describe('CreateAppPhonePreview', () => {
  it.each(themes)('matches the $name wrapper palette in the screen and splash mockups', (theme) => {
    render(<CreateAppPhonePreview {...previewProps} themeId={theme.id} />);

    const screenShell = screen.getByTestId('preview-phone-screen-shell') as HTMLDivElement;
    expect(screenShell.style.backgroundColor).toBe(normalizedColor(theme.colors.bg));
    expect(screenShell.style.color).toBe(normalizedColor(theme.colors.text));
    expect((screen.getByTestId('preview-phone-frame') as HTMLDivElement).style.borderColor).toBe(
      normalizedColor(theme.colors.accent),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Splash screen' }));
    const splash = screen.getByTestId('preview-panel-splash') as HTMLDivElement;
    expect(splash.style.backgroundColor).toBe(normalizedColor(theme.colors.bg));
    expect(splash.style.color).toBe(normalizedColor(theme.colors.text));
    expect((screen.getByTestId('preview-splash-logo') as HTMLDivElement).style.color).toBe(
      normalizedColor(theme.colors.accent),
    );
  });

  it.each([
    { code: 'ar', name: 'العربية', direction: 'RTL', dir: 'rtl' },
    { code: 'ur', name: 'اردو', direction: 'RTL', dir: 'rtl' },
    { code: 'en', name: 'English', direction: 'LTR', dir: 'ltr' },
  ])('shows $direction for the $code default-language choice', ({ code, name, direction, dir }) => {
    render(
      <CreateAppPhonePreview
        {...previewProps}
        selectedLanguages={[name]}
        defaultLanguage={code}
        defaultLanguageName={name}
      />,
    );

    expect(screen.getByTestId('text-preview-language-direction').textContent).toBe(direction);
    expect(screen.getByTestId('text-preview-default-language').getAttribute('dir')).toBe(dir);
    expect(screen.getByTestId('text-preview-wrapper-difference').textContent).toContain(
      'your website keeps its own layout direction',
    );
  });

  it('switches between app, launcher, and splash mockups and reflects updated branding', () => {
    const { rerender } = render(<CreateAppPhonePreview {...previewProps} />);

    expect(screen.getByTestId('preview-panel-screen')).toBeTruthy();
    expect(screen.getByTestId('text-preview-embed-note').textContent).toContain('not a built APK');

    fireEvent.click(screen.getByRole('tab', { name: 'Launcher icon' }));
    expect(screen.getByTestId('preview-panel-launcher')).toBeTruthy();
    expect(screen.getByTestId('text-preview-launcher-ratio').textContent).toContain('Dark Luxury');

    rerender(
      <CreateAppPhonePreview
        {...previewProps}
        appName="Northside Bakery"
        themeId="modern-ocean"
        logoPreviewUrl="data:image/png;base64,AA=="
        logoRatio="16:9"
      />,
    );

    expect(screen.getByTestId('preview-launcher-icon').getAttribute('data-logo-ratio')).toBe('16:9');
    expect(screen.getByTestId('img-preview-launcher-icon').getAttribute('alt')).toBe('Northside Bakery launcher icon');
    expect(screen.getByTestId('text-preview-launcher-ratio').textContent).toContain('Modern Ocean');
    expect(screen.getByTestId('text-preview-launcher-ratio').textContent).toContain('16:9');

    fireEvent.click(screen.getByRole('tab', { name: 'Splash screen' }));
    expect(screen.getByTestId('preview-panel-splash')).toBeTruthy();
    expect(screen.getByTestId('text-preview-splash-app-name').textContent).toBe('Northside Bakery');
    expect(screen.getByTestId('preview-splash-logo').getAttribute('data-logo-ratio')).toBe('16:9');
    expect(screen.getByTestId('img-preview-splash-logo').getAttribute('src')).toBe('data:image/png;base64,AA==');
  });

  it('shows the uploaded logo in a separate branding preview at the selected ratio', () => {
    render(
      <CreateAppPhonePreview
        {...previewProps}
        logoPreviewUrl="data:image/png;base64,AA=="
        logoRatio="16:9"
      />,
    );

    expect(screen.getByTestId('preview-selected-app-logo-shape').getAttribute('data-logo-ratio')).toBe('16:9');
    expect(screen.getByTestId('img-preview-selected-app-logo').getAttribute('src')).toBe(
      'data:image/png;base64,AA==',
    );
    expect(screen.getByTestId('preview-selected-app-logo').textContent).toContain('16:9 ratio');
  });

  it('supports arrow-key navigation through preview tabs', () => {
    render(<CreateAppPhonePreview {...previewProps} />);
    const screenTab = screen.getByRole('tab', { name: 'App screen' });

    fireEvent.keyDown(screenTab, { key: 'ArrowRight' });

    const launcherTab = screen.getByRole('tab', { name: 'Launcher icon' });
    expect(launcherTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(launcherTab);
    expect(screen.getByTestId('preview-panel-launcher')).toBeTruthy();

    fireEvent.keyDown(launcherTab, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Splash screen' }).getAttribute('aria-selected')).toBe('true');
  });
});
